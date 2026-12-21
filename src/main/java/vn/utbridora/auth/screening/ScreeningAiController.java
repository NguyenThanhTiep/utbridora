package vn.utbridora.auth.screening;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import static vn.utbridora.auth.screening.ScreeningAiModels.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@RestController @RequestMapping("/api/v1/screening") @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningAiController {
    final ScreeningAiDrafts drafts;final ScreeningAiSave save;
    public ScreeningAiController(ScreeningAiDrafts drafts,ScreeningAiSave save){this.drafts=drafts;this.save=save;}
    @PostMapping("/ai/plan-draft") public Object plan(Authentication auth,@RequestBody String body){return drafts.plan(auth,read(body,Request.class));}
    @PostMapping("/ai/content-draft") public Object content(Authentication auth,@RequestBody String body){return drafts.content(auth,read(body,ContentRequest.class));}
    @PostMapping("/ai/validate-context") public Object check(Authentication auth,@RequestBody String body){drafts.check(auth,read(body,Check.class));return java.util.Map.of("valid",true);}
    @PostMapping("/plans/draft-bundle") @ResponseStatus(HttpStatus.CREATED) public Object save(Authentication auth,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return save.save(auth,key,read(body,Save.class));}
    static <T>T read(String raw,Class<T> type){try{if(raw==null||raw.length()>50000)throw failure(400,"SCHEMA_VALIDATION");var root=JSON.readTree(raw);if(root==null||!root.isObject())throw failure(400,"SCHEMA_VALIDATION");return DemandJson.read(raw,type);}catch(tools.jackson.core.JacksonException|IllegalArgumentException invalid){throw failure(400,"SCHEMA_VALIDATION");}}
}
