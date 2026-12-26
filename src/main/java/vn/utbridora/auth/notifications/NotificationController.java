package vn.utbridora.auth.notifications;

import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/notification-center")
@ConditionalOnProperty(name="app.notification-center.enabled",havingValue="true")
public class NotificationController {
    final NotificationService service;
    final NotificationPolicies policies;
    public NotificationController(NotificationService s,NotificationPolicies policies){service=s;this.policies=policies;}
    public record Version(Long expectedVersion){}
    @GetMapping public Object list(Authentication auth,@RequestParam(defaultValue="all") String state,@RequestParam(defaultValue="") String category,
        @RequestParam(required=false) String organizationId,@RequestParam(required=false) String termId,@RequestParam(defaultValue="") String search,
        @RequestParam(required=false) Long cursor,@RequestParam(defaultValue="25") int limit){return service.list(auth,state,category,organizationId,termId,search,cursor,limit);}
    @GetMapping("/count") public Object count(Authentication auth){return service.count(auth);}
    @GetMapping("/scopes") public Object scopes(Authentication auth){return service.scopes(auth);}
    @GetMapping("/task-assignments/{id}") public Object task(Authentication auth,@PathVariable String id){return service.taskTarget(auth,id);}
    @GetMapping("/policies/{kind}/{id}") public Object policy(Authentication auth,@PathVariable String kind,@PathVariable String id){return policies.read(auth,kind,id);}
    @PostMapping("/policies/{kind}/{id}") public Object policy(Authentication auth,@PathVariable String kind,@PathVariable String id,@RequestBody NotificationPolicies.Change in){return policies.change(auth,kind,id,in);}
    @PostMapping("/{id}/read") public Object read(Authentication auth,@PathVariable String id,@RequestBody Version in){return service.read(auth,id,in.expectedVersion());}
    @PostMapping("/read-all") public Object readAll(Authentication auth){return service.readAll(auth);}
    @PostMapping("/{id}/open") public Object open(Authentication auth,@PathVariable String id){return service.open(auth,id);}
}
