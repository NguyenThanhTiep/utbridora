package vn.utbridora.auth.modules.cooperation.api;

import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.cooperation.ai.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import static vn.utbridora.auth.modules.cooperation.ai.DemandDraftModels.*;

@RestController
@RequestMapping("/api/v1/enterprise/demands/ai-draft")
public class DemandAiController {
    private final DemandDraftService drafts;
    private final DemandDraftAccess access;
    public DemandAiController(DemandDraftService drafts,DemandDraftAccess access) {this.drafts=drafts;this.access=access;}
    @PostMapping public Response preview(Authentication actor,@RequestHeader("X-Organization-Id") String org,@RequestBody String body) {
        return drafts.preview(actor,org,read(body,Request.class));
    }
    @PostMapping("/validate-context") public Map<String,Boolean> validateContext(Authentication actor,@RequestHeader("X-Organization-Id") String org,@RequestBody String body) {
        access.check(actor,org,read(body,ContextCheck.class)); return Map.of("valid",true);
    }
    // Reuse the strict owner mapper. Its DemandInput null allowlist deliberately does not
    // apply to this preview DTO, whose demandId/expectedVersion are null for a new demand.
    private static <T> T read(String body,Class<T> type) {
        try {return DemandJson.read(body,type);}
        catch(RuntimeException invalid) {throw new DemandFailure(400,"SCHEMA_VALIDATION","Kiểm tra cấu trúc và kiểu dữ liệu của yêu cầu xem trước.");}
    }
}
