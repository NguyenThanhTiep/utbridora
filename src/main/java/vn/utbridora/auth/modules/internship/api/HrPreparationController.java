package vn.utbridora.auth.modules.internship.api;

import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.infrastructure.HrPreparationService;
import vn.utbridora.auth.modules.internship.infrastructure.HrPreparationService.*;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.DeserializationFeature;

@RestController @RequestMapping("/api/v1/t3/cohorts/{id}/preparation")
public class HrPreparationController {
    private final HrPreparationService service;
    private final JsonMapper json=JsonMapper.builder().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT).disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS).build();
    public HrPreparationController(HrPreparationService service){this.service=service;}
    @ModelAttribute void privateResponse(jakarta.servlet.http.HttpServletResponse response){response.setHeader("Cache-Control","private, no-store");}
    @GetMapping public Context context(Authentication actor,@PathVariable UUID id,@RequestParam(required=false) UUID planId){return service.read(actor,id,planId);}
    @PostMapping("/check") public Draft check(Authentication actor,@PathVariable UUID id,@RequestBody String body){return service.check(actor,id,read(body));}
    @PostMapping("/validate") public Object validate(Authentication actor,@PathVariable UUID id,@RequestBody String body){service.validate(actor,id,read(body));return java.util.Map.of("valid",true);}
    @GetMapping("/resolve") public Action resolve(Authentication actor,@PathVariable UUID id,@RequestParam(required=false) UUID planId,@RequestParam String key,@RequestParam String version){return service.resolve(actor,id,planId,key,version);}
    private Selection read(String body){if(body==null||body.length()>100000)throw new IllegalArgumentException("Request too large");try{var root=json.readTree(body);if(root==null||!root.isObject()||root.get("caseIds")==null||!root.get("caseIds").isArray())throw new IllegalArgumentException("Invalid selection");for(var id:root.get("caseIds"))if(!id.isString()||!id.asString().matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))throw new IllegalArgumentException("Invalid identifier");return json.treeToValue(root,Selection.class);}catch(tools.jackson.core.JacksonException e){throw new IllegalArgumentException("Invalid selection");}}
}
