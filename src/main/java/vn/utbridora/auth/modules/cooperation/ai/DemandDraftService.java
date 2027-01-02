package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.ai.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import static vn.utbridora.auth.modules.cooperation.ai.DemandDraftModels.*;

/** Advisory only: no dependency on repositories, command ledger, notification or mail writers. */
@Service
public class DemandDraftService {
    private static final org.slf4j.Logger log=org.slf4j.LoggerFactory.getLogger(DemandDraftService.class);
    private static final Set<String> MODEL_FIELDS=Set.of("title","description","position","candidateRequirements","workContent","phrasing");
    private final DemandDraftAccess access;
    private final AiConnection connection;
    public DemandDraftService(DemandDraftAccess access,AiConnection connection) {this.access=access;this.connection=connection;}
    public Response preview(Authentication actor,String enterprise,Request request) {
        if(request==null) throw DemandFailure.invalid("description","Thiếu mô tả.");
        var snapshot=access.load(actor,enterprise,request.scope());
        String text=request.description()==null?"":request.description().strip();
        if(text.isBlank() || text.length()>6000) throw DemandFailure.invalid("description","Mô tả phải có từ 1 đến 6.000 ký tự.");
        var facts=DemandDraftFacts.extract(text,snapshot);
        var sourceParts=DemandDraftText.split(text);
        // Only the necessary job narrative; never server records, scope IDs or contact fields.
        // Evidence spans let the model organize prose without inventing business facts.
        String safe=DemandDraftFacts.modelExcerpt(sourceParts.clean());
        var evidence=new DemandDraftEvidence(safe,facts.fields(),snapshot.contextVersion());
        Runnable recheck=()->{var now=access.load(actor,enterprise,request.scope());
            if(!now.equals(snapshot)) throw DemandDraftAccess.stale("CATALOG_CHANGED");};
        var result=evidence.hasTitle()||!connection.enabled()
            ? connection.generate(AiConnection.Feature.DEMAND_DRAFT,snapshot.actor(),snapshot.contextVersion(),
                evidence.prompt(safe),recheck,evidence.schema(facts.fields()),
                node->validateSelection(evidence,node,safe,facts.fields()))
            : new AiConnection.Result(null,"local","rule-based-local","NO_EVIDENCE");
        recheck.run(); // applies to success, local fallback, quota, timeout and duplicate alike
        Map<String,String> fields=new LinkedHashMap<>(facts.fields());
        if(result.generated()) {
            log.info("AI feature=DEMAND_DRAFT provider={} grounding=PASS phrasing=PASS contextRecheck=PASS",result.provider());
            var selected=evidence.resolve(result.content()).content();
            fields.put("title",selected.path("title").asString());
            StringBuilder organized=new StringBuilder();
            var labels=new LinkedHashMap<String,String>();labels.put("position","Vị trí");labels.put("description","Mô tả nhu cầu");
            labels.put("candidateRequirements","Yêu cầu ứng viên");labels.put("workContent","Nội dung công việc");
            labels.forEach((field,label)->{
                if(selected.path(field).isString()) {
                    String section=label+": "+selected.path(field).asString()+"\n\n";
                    if(organized.length()+section.length()+text.length()+32<=10000) organized.append(section);
                }
            });
            if(!sourceParts.structured()&&!organized.isEmpty()) {
                String narrative=sourceParts.clean();
                for(var entry:labels.entrySet())if(selected.path(entry.getKey()).isString()){
                    String excerpt=selected.path(entry.getKey()).asString();
                    if(organized.length()+text.length()+32<=10000)narrative=narrative.replaceFirst(java.util.regex.Pattern.quote(excerpt),java.util.regex.Matcher.quoteReplacement(entry.getValue()+": "+excerpt));
                }
                fields.put("description",narrative);
            }
            DemandDraftPhrasing.apply(selected,sourceParts.clean(),fields);
        }
        var notices=new ArrayList<>(facts.notices());
        notices.add("Java đối chiếu số liệu và danh mục; AI chọn mẫu diễn đạt tiếng Việt hoặc trích đoạn có căn cứ. Không viết lại tự do dữ kiện; mô tả gốc luôn được giữ để đối chiếu.");
        if(!result.generated()) notices.add(switch(result.status()){
            case "NO_EVIDENCE" -> "Chưa nhận diện được đoạn tiêu đề trong mô tả. Có thể bổ sung vị trí hoặc dùng các thông tin đã được nhận diện.";
            case "DISABLED" -> "Kênh tạo nội dung chưa được bật hoặc chưa đủ cấu hình. Bộ xử lý nội bộ vẫn nhận diện dữ kiện; bạn có thể bổ sung thủ công.";
            case "QUOTA" -> "Đã chạm giới hạn sử dụng hoặc chưa có ngân sách cấu hình. Bộ xử lý nội bộ vẫn giữ thông tin đã nhận diện.";
            case "TIMEOUT","DEADLINE" -> "Dịch vụ tạo nội dung phản hồi quá lâu. Bộ xử lý nội bộ vẫn giữ thông tin đã nhận diện.";
            case "INVALID_RESPONSE" -> "Phản hồi tạo nội dung chưa qua kiểm chứng cấu trúc hoặc dữ kiện. Đang sử dụng các thông tin đã được bộ xử lý nội bộ nhận diện.";
            case "DUPLICATE","BUSY" -> "Yêu cầu vừa được xử lý hoặc hệ thống đang bận. Bạn có thể tiếp tục với dữ kiện đã nhận diện.";
            default -> "Dịch vụ tạo nội dung hiện chưa khả dụng. Bộ xử lý nội bộ giữ các dữ kiện đã nhận diện; bạn có thể tiếp tục nhập tay.";
        });
        return new Response(result.generated()?result.provider():"local-java",result.status(),snapshot.contextVersion(),Map.copyOf(fields),
            facts.required(),facts.preferred(),facts.majorCodes(),facts.durationWeeks(),facts.supportVndPerMonth(),facts.missing(),facts.conflicts(),List.copyOf(notices),facts.suggestions());
    }
    private static boolean validateSelection(DemandDraftEvidence evidence,JsonNode node,String safe,Map<String,String> facts) {
        var selection=evidence.resolve(node);
        if(selection.issue()!=null) {
            log.info("AI feature=DEMAND_DRAFT validationReason=REFERENCE_INVALID field={} referenceIssue={}",selection.field(),selection.issue());
            return false;
        }
        var content=selection.content();
        String reason=validationFailure(content,safe,facts);
        if("SCHEMA_INVALID".equals(reason)) {
            log.info("AI feature=DEMAND_DRAFT validationReason=SCHEMA_INVALID schemaIssue={}",schemaIssue(content));
        } else if("GROUNDING_FAILED".equals(reason)) {
            var issue=groundingIssue(content,safe);
            log.info("AI feature=DEMAND_DRAFT validationReason=GROUNDING_FAILED field={} groundingIssue={}",issue.field(),issue.reason());
        } else if("PHRASING_INVALID".equals(reason)) {
            log.info("AI feature=DEMAND_DRAFT validationReason=PHRASING_INVALID phrasingIssue={}",DemandDraftPhrasing.issue(content,facts));
        }
        return reason==null;
    }

    static String schemaIssue(JsonNode node) {
        if(!node.isObject())return "ROOT_NOT_OBJECT";
        if(!AiJsonContract.only(node,MODEL_FIELDS))return "UNEXPECTED_FIELD";
        if(!node.has("title"))return "MISSING_TITLE";
        if(!node.path("title").isString())return "TITLE_NOT_STRING";
        if(!AiJsonContract.text(node,"title",200))return "TITLE_BLANK_OR_TOO_LONG";
        for(String field:MODEL_FIELDS)if(!field.equals("phrasing")&&node.has(field)&&!node.path(field).isNull()&&!AiJsonContract.text(node,field,field.equals("title")?200:6000))return "INVALID_TEXT_FIELD";
        return null;
    }
    static String validationFailure(JsonNode node,String safe,Map<String,String> facts){
        if(schemaIssue(node)!=null)return "SCHEMA_INVALID";
        if(!groundedTextContract(node,safe))return "GROUNDING_FAILED";
        return DemandDraftPhrasing.valid(node,facts)?null:"PHRASING_INVALID";
    }
    record GroundingIssue(String field,String reason) {}

    static boolean groundedTextContract(JsonNode node,String safe) {
        return groundingIssue(node,safe)==null;
    }

    static GroundingIssue groundingIssue(JsonNode node,String safe) {
        if(!AiJsonContract.only(node,MODEL_FIELDS))return new GroundingIssue("root","INVALID_OBJECT");
        if(!AiJsonContract.text(node,"title",200))return new GroundingIssue("title","INVALID_TEXT_FIELD");
        for(String field:DemandDraftEvidence.TEXT_FIELDS) if(node.has(field)&&!node.path(field).isNull()) {
            if(!AiJsonContract.text(node,field,field.equals("title")?200:6000))return new GroundingIssue(field,"INVALID_TEXT_FIELD");
            String value=node.path(field).asString();
            if(value.contains(DemandDraftEvidence.REDACTED))return new GroundingIssue(field,"REDACTED_EXCERPT");
            if(!safe.contains(value))return new GroundingIssue(field,"EXCERPT_NOT_IN_SOURCE");
        }
        return null;
    }
}
