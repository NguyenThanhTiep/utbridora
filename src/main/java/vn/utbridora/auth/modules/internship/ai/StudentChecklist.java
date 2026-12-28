package vn.utbridora.auth.modules.internship.ai;

import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.ai.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Temporary study aid. Closed actions and verbatim evidence cannot add domain requirements. */
@Service
public class StudentChecklist {
    public record Request(Long taskVersion,Long assignmentVersion) {}
    public record Draft(UUID caseId,UUID taskId,long taskVersion,long assignmentVersion,String mode,String status,List<String> steps,String notice) {}
    private static final Map<String,String> ACTIONS=Map.of(
        "READ","Đọc và xác định yêu cầu được giao", "DO","Thực hiện phần việc",
        "CHECK","Tự kiểm tra theo yêu cầu", "EVIDENCE","Chuẩn bị minh chứng phù hợp để tự nộp", "REVIEW","Rà soát trước khi nộp qua chức năng chuẩn");
    private final StudentAssistAccess access;private final AiConnection connection;
    public StudentChecklist(StudentAssistAccess access,AiConnection connection){this.access=access;this.connection=connection;}
    public Draft draft(Authentication auth,UUID caseId,UUID taskId,Request request) {
        var ctx=access.task(auth,caseId,taskId);
        if(request==null||!Objects.equals(request.taskVersion(),ctx.task().version())||!Objects.equals(request.assignmentVersion(),ctx.assignment().version()))throw failure(409,"VERSION_CONFLICT");
        String title=TaskPlanAnonymizer.redactGenericPii(ctx.task().title()).text();
        // Arbitrary task text may contain a name that a generic PII regex cannot recognize.
        // The external model receives only fixed public vocabulary actually present in the task.
        String source=modelContext(title+"\n"+TaskPlanAnonymizer.redactGenericPii(ctx.task().description()).text());
        final String evidence=source;
        Runnable guard=()->{if(!ctx.equals(access.task(auth,caseId,taskId)))throw failure(409,"VERSION_CONFLICT");};
        String prompt="Tách nhiệm vụ sau thành checklist cá nhân, không thêm yêu cầu nghiệp vụ, không đáp án hay quyết định trạng thái. Chỉ JSON {\"steps\":[{\"action\":\"READ|DO|CHECK|EVIDENCE|REVIEW\",\"evidence\":\"đoạn nguyên văn từ nhiệm vụ\"}]}, 3–8 bước, evidence tối đa 250 ký tự. Không định danh, không đường dẫn. Nhiệm vụ:\n"+source;
        var result=source.isBlank()?new AiConnection.Result(null,"java",null,"NO_SAFE_CONTEXT"):
            connection.generate(AiConnection.Feature.TASK_CHECKLIST,actor(auth),caseId+":"+taskId+":"+ctx.task().version()+":"+ctx.assignment().version(),prompt,guard,node->valid(node,evidence));
        guard.run(); // Also required for disabled/quota/Java fallback.
        List<String> steps=new ArrayList<>();
        if(result.generated())for(var step:result.content().path("steps"))steps.add(ACTIONS.get(step.path("action").asString())+" — "+step.path("evidence").asString());
        else steps.addAll(List.of("Đọc yêu cầu: "+title,"Thực hiện theo yêu cầu được giao: "+title,"Tự kiểm tra kết quả theo yêu cầu nhiệm vụ","Chuẩn bị minh chứng phù hợp; hệ thống chưa đọc tệp","Rà soát rồi dùng chức năng nộp bài khi sẵn sàng"));
        return new Draft(caseId,taskId,ctx.task().version(),ctx.assignment().version(),result.generated()?result.provider():"local-fallback",result.status(),List.copyOf(steps),"Checklist chỉ giữ trong phiên. Tích hết không hoàn thành hoặc nộp nhiệm vụ.");
    }
    static boolean valid(JsonNode node,String source) {
        if(!AiJsonContract.only(node,Set.of("steps"))||!node.path("steps").isArray()||node.path("steps").size()<3||node.path("steps").size()>8)return false;
        Set<String> seen=new HashSet<>();
        for(var step:node.path("steps")) {
            if(!AiJsonContract.only(step,Set.of("action","evidence"))||!AiJsonContract.text(step,"action",16)||!AiJsonContract.text(step,"evidence",250))return false;
            String action=step.path("action").asString(),quote=step.path("evidence").asString();
            if(!ACTIONS.containsKey(action)||quote.isBlank()||!source.contains(quote)||!seen.add(action+":"+quote))return false;
        }return true;
    }
    static String modelContext(String text) {
        String folded=text.toLowerCase(Locale.ROOT);
        if(folded.contains("không ")||folded.contains("đừng "))return ""; // Do not lose negation when extracting operations.
        return List.of("API sản phẩm","Thêm sửa xóa","kiểm thử API","API","REST","CRUD","Java","SQL","Spring Boot","MySQL","Docker",
            "kiểm thử","tổng hợp","số liệu","quan trắc","báo cáo","tài liệu","biểu đồ","slide","giao diện","phân tích","thiết kế","sản phẩm","thêm","sửa","xóa","tìm kiếm")
            .stream().filter(term->folded.contains(term.toLowerCase(Locale.ROOT))).collect(java.util.stream.Collectors.joining("\n"));
    }
}
