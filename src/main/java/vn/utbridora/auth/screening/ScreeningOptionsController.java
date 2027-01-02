package vn.utbridora.auth.screening;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/screening") @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningOptionsController {
    private final ScreeningOptions s;public ScreeningOptionsController(ScreeningOptions s){this.s=s;}
    @GetMapping("/manage-scopes/{id}") public Object scope(Authentication a,@PathVariable UUID id){return s.scopeOption(a,id.toString());}
    @GetMapping("/manage-scopes") public Object scopes(Authentication a,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.scopes(a,cursor,limit);}
    @GetMapping("/plans") public Object plans(Authentication a,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.plans(a,cursor,limit);}
    @GetMapping("/plans/{id}/options") public Object planOption(Authentication a,@PathVariable UUID id){return s.planOption(a,id.toString());}
    @GetMapping("/plans/{id}/template-options") public Object planTemplates(Authentication a,@PathVariable UUID id,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.planTemplates(a,id.toString(),true,cursor,limit);}
    @GetMapping("/manage-scopes/{id}/template-options") public Object createTemplates(Authentication a,@PathVariable UUID id,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.planTemplates(a,id.toString(),false,cursor,limit);}
    @GetMapping("/case-cards") public Object cards(Authentication a,@RequestParam(required=false)UUID planId,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.cards(a,planId==null?null:planId.toString(),cursor,limit);}
    @GetMapping("/templates") public Object templates(Authentication a,@RequestParam UUID enterpriseOrgId,@RequestParam UUID schoolOrgId,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.templates(a,enterpriseOrgId.toString(),schoolOrgId.toString(),cursor,limit);}
    @GetMapping("/plans/{id}/proposals") public Object proposals(Authentication a,@PathVariable UUID id,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return s.proposals(a,id.toString(),cursor,limit);}
    @GetMapping("/plans/{id}/delegation-context") public Object delegation(Authentication a,@PathVariable UUID id,@RequestParam(required=false)String memberCursor,@RequestParam(required=false)String assignmentCursor,@RequestParam(defaultValue="25")int limit){return s.delegation(a,id.toString(),memberCursor,assignmentCursor,limit);}
    @GetMapping("/cases/{id}/meeting-options") public Object meeting(Authentication a,@PathVariable UUID id){return s.meeting(a,id.toString());}
}
