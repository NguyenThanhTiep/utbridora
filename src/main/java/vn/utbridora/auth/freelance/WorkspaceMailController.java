package vn.utbridora.auth.freelance;
import java.util.UUID;import org.springframework.security.core.Authentication;import org.springframework.web.bind.annotation.*;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
@RestController @RequestMapping("/api/v1/freelance/mail-deliveries") @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class WorkspaceMailController {
 final WorkspaceMailQueue q;public WorkspaceMailController(WorkspaceMailQueue q){this.q=q;}
 @GetMapping public Object list(Authentication a){return q.list(a);}
 @PostMapping("/{id}/retry")public Object retry(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return q.retry(a,id.toString(),k,FreelanceInputs.parse(b,FreelanceInputs.Reason.class));}
}
