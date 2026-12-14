package vn.utbridora.auth.modules.internship.api;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.application.MentorTemplateService;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.Page;
import static vn.utbridora.auth.modules.internship.api.MentorTemplateDtos.*;
import static vn.utbridora.auth.modules.internship.api.Week3RequestValues.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@RestController
@RequestMapping("/api/v1/t3/mentor-evaluation-templates")
public class MentorTemplateController {
    private final MentorTemplateService service;
    public MentorTemplateController(MentorTemplateService service){this.service=service;}
    @GetMapping public Page<Choice> list(Authentication auth,@RequestParam MultiValueMap<String,String> query) {
        actor(auth);var q=unique(query);
        if(!Set.of("caseId","page","size").containsAll(q.keySet())) throw failure(400,"SCHEMA_VALIDATION");
        return service.list(auth,identifier(q.get("caseId")),integer(q,"page",0),integer(q,"size",25));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public Choice create(Authentication auth,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {
        actor(auth);return service.create(auth,key(key).toString(),EvaluationJson.template(body));
    }
    @PostMapping("/{id}/versions") @ResponseStatus(HttpStatus.CREATED)
    public Choice version(Authentication auth,@PathVariable String id,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {
        actor(auth);return service.version(auth,identifier(id),key(key).toString(),EvaluationJson.templateVersion(body));
    }
}
