package vn.utbridora.auth.permissions;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** A private projection of existing authority sources. Commands stay with their domain owners. */
@RestController
@RequestMapping("/api/v1/permission-management")
public class PermissionManagementController {
    private final PermissionManagement service;
    public PermissionManagementController(PermissionManagement service) { this.service=service; }
    @ModelAttribute void query(jakarta.servlet.http.HttpServletRequest request) {
        java.util.Set<String> allowed=switch(request.getRequestURI().substring(request.getRequestURI().lastIndexOf('/')+1)) {
            case "grants"->java.util.Set.of("view","kind","search","state","organizationId","page","size");
            case "history"->java.util.Set.of("kind","id","page","size");
            case "help"->java.util.Set.of("area");default->java.util.Set.of();
        };
        request.getParameterMap().forEach((key,values)->{if(!allowed.contains(key)||values.length!=1)throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");});
    }
    private ResponseEntity<Object> result(Object body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).header("Vary","Cookie").body(body);
    }
    @GetMapping("/overview") public Object overview(Authentication actor) { return result(service.overview(actor)); }
    @GetMapping("/grants") public Object grants(Authentication actor,@RequestParam(defaultValue="received") String view,
        @RequestParam(required=false) String kind,@RequestParam(required=false) String search,
        @RequestParam(required=false) String state,@RequestParam(required=false) String organizationId,
        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {
        return result(service.grants(actor,view,kind,search,state,organizationId,page,size));
    }
    @GetMapping("/history") public Object history(Authentication actor,@RequestParam String kind,@RequestParam String id,
        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {
        return result(service.history(actor,kind,id,page,size));
    }
    @GetMapping("/help") public Object help(Authentication actor,@RequestParam(defaultValue="general") String area) {
        return result(service.help(actor,area));
    }
}
