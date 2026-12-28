package vn.utbridora.auth.partner;

import org.springframework.stereotype.Component;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import vn.utbridora.auth.operations.OperationFailure;
import java.util.*;
import java.util.function.BooleanSupplier;

// Internal sandbox only; neither public routes nor real T1 entitlement are added.
// Authorization owner must replace the fixture provider before real deployment.
@Component
@ConditionalOnProperty(name="app.ai.assistant.v02.enabled",havingValue="true")
final class AssistantV02SandboxBridge {
    private static final Set<AssistantV02Adapter.Grant> SYNTHETIC=Set.of(
        new AssistantV02Adapter.Grant("TRIAL-PDF","1"),
        new AssistantV02Adapter.Grant("TRIAL-DOCX","2"),
        new AssistantV02Adapter.Grant("TRIAL-TXT","1"));
    private final String user, org;
    private final long securityVersion;
    private final Set<AssistantV02Adapter.Grant> grants;
    private final AssistantV02Adapter.Transport transport;

    AssistantV02SandboxBridge(Environment env,
        @Value("${app.ai.assistant.v02.port:0}") int port,
        @Value("${app.ai.assistant.v02.token:}") String token,
        @Value("${app.ai.assistant.v02.timeout-seconds:20}") int timeoutSeconds,
        @Value("${app.ai.assistant.v02.fixture.user:}") String user,
        @Value("${app.ai.assistant.v02.fixture.organization:}") String org,
        @Value("${app.ai.assistant.v02.fixture.security-version:-1}") long securityVersion,
        @Value("${app.ai.assistant.v02.fixture.grants:}") String raw) {
        if(!env.acceptsProfiles(Profiles.of("local-ai-sandbox")) ||
            env.getProperty("app.ai.assistant.fixture.enabled",Boolean.class,false) ||
            env.getProperty("app.ai.external-llm-enabled",Boolean.class,true))
            throw new IllegalStateException("v0.2 requires local-ai-sandbox, fixture v0.1 and external model disabled");
        if(user.isBlank() || org.isBlank() || securityVersion<0)throw new IllegalStateException("fixture scope required");
        UUID.fromString(org); // reject invalid configuration
        this.user=user;this.org=org;this.securityVersion=securityVersion;
        var selected=new LinkedHashSet<AssistantV02Adapter.Grant>();
        if(!raw.isBlank())for(String pair:raw.split(",",-1)){
            String[] parts=pair.split("@",-1);
            if(parts.length!=2)throw new IllegalStateException("invalid fixture grant");
            var grant=new AssistantV02Adapter.Grant(parts[0],parts[1]);
            if(!SYNTHETIC.contains(grant)||!selected.add(grant))throw new IllegalStateException("non-synthetic/duplicate grant");
        }
        grants=Set.copyOf(selected);
        transport=AssistantV02Adapter.loopback(port,token,java.time.Duration.ofSeconds(timeoutSeconds));
    }
    AssistantController.Answer answer(AssistantV02Adapter.Scope scope,String message,String screen,BooleanSupplier membershipStillCurrent){
        var adapter=new AssistantV02Adapter(s -> scope.equals(s) && user.equals(s.userId()) &&
            org.equals(s.organizationId()) && securityVersion==s.securityVersion() && membershipStillCurrent.getAsBoolean()
                ? grants : Set.of(),transport);
        try {
            var result=adapter.ask(scope,message,screen);
            // Keep all validated aligned chunks in the adapter; deduplicate only displayed locators, in rank order.
            var metadata=result.sources().stream().map(s->new AssistantController.V02Source(s.documentId(),s.version(),s.page(),s.section())).distinct().toList();
            String reply="ok".equals(result.status())
                ? "MODEL MOCK — đã tìm thấy "+metadata.size()+" nguồn phù hợp; chưa sinh câu trả lời bằng model thật."
                : result.reply();
            return new AssistantController.Answer(reply,"mock","document_qa",0,List.of(),List.of(),List.of(),null,
                new AssistantController.V02Preview("0.2","MOCK",result.status(),metadata,true));
        }catch(AssistantV02Adapter.Denied failure){
            throw new OperationFailure(failure.http,failure.code,
               failure.http==403?"Không có quyền truy xuất nguồn đã chọn.":failure.http==409?
               "Ngữ cảnh hoặc phiên bản nguồn đã thay đổi.":failure.http==504?
               "Trợ lý thử nghiệm phản hồi quá lâu. Bạn có thể thử lại câu hỏi.":failure.http==503?
               "Trợ lý thử nghiệm chưa sẵn sàng hoặc đang bận. Bạn có thể thử lại câu hỏi.":
               "Trợ lý thử nghiệm v0.2 chưa thể trả kết quả an toàn.",null);
        }
    }
}
