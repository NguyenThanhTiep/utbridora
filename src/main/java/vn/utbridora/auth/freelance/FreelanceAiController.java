package vn.utbridora.auth.freelance;
import java.util.*;import org.springframework.security.core.Authentication;import org.springframework.web.bind.annotation.*;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import static vn.utbridora.auth.freelance.FreelanceAiModels.*;
@RestController @RequestMapping("/api/v1/freelance") @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceAiController {
 final FreelanceAiDrafts drafts;final FreelanceNextActions actions;
 public FreelanceAiController(FreelanceAiDrafts d,FreelanceNextActions a){drafts=d;actions=a;}
 @PostMapping("/ai/draft") public Draft draft(Authentication u,@RequestBody String body){return drafts.draft(u,FreelanceInputs.parse(body,Request.class));}
 @PostMapping("/ai/validate-context") public Object validate(Authentication u,@RequestBody String body){return drafts.validate(u,FreelanceInputs.parse(body,Validate.class));}
 @GetMapping("/next-actions") public Object advice(Authentication u,@RequestParam String kind,@RequestParam UUID id){return actions.advise(u,kind,id.toString());}
 @GetMapping("/next-actions/resolve") public Object resolve(Authentication u,@RequestParam String kind,@RequestParam UUID id,@RequestParam String key,@RequestParam String version){return actions.resolve(u,kind,id.toString(),key,version);}
}
