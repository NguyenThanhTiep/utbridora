package vn.utbridora.auth.screening;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/screening/next-actions") @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningNextActionsController {
    private final ScreeningNextActions s;
    public ScreeningNextActionsController(ScreeningNextActions service){s=service;}
    @GetMapping public Object advice(Authentication a,@RequestParam UUID cooperationId,@RequestParam(required=false) UUID planId,@RequestParam(required=false) UUID caseId){return s.advise(a,cooperationId.toString(),text(planId),text(caseId));}
    @GetMapping("/resolve") public Object resolve(Authentication a,@RequestParam UUID cooperationId,@RequestParam(required=false) UUID planId,@RequestParam(required=false) UUID caseId,@RequestParam String key,@RequestParam String version){return s.resolve(a,cooperationId.toString(),text(planId),text(caseId),key,version);}
    private static String text(UUID id){return id==null?null:id.toString();}
}
