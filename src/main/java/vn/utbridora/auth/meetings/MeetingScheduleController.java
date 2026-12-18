package vn.utbridora.auth.meetings;

import java.time.Instant;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@RestController @RequestMapping("/api/v1/meetings")
@ConditionalOnProperty(name="app.meetings.enabled",havingValue="true")
public class MeetingScheduleController {
    private final MeetingScheduleService service;
    public MeetingScheduleController(MeetingScheduleService service){this.service=service;}
    @GetMapping public ResponseEntity<MeetingScheduleService.Page> list(Authentication auth,@RequestParam String ownerType,@RequestParam UUID ownerId,@RequestParam Instant from,@RequestParam Instant until,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){var result=service.list(auth,ownerType,ownerId,from,until,cursor,limit);return ResponseEntity.ok().header("X-Meeting-Organize",Boolean.toString(result.canOrganize())).cacheControl(CacheControl.noStore()).body(result.page());}
    @GetMapping("/{id}") public Object get(Authentication auth,@PathVariable UUID id){return service.get(auth,id);}
    /** Supplemental calendar read: current invitations only; notes visible to self/organizer. */
    @GetMapping("/{id}/participants") public Object participants(Authentication auth,@PathVariable UUID id){return service.invitations(auth,id);}
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Object create(Authentication auth,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.create(auth,key,input(body,MeetingInputs.Create.class));}
    @PutMapping("/{id}/schedule") public Object schedule(Authentication auth,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.schedule(auth,id,key,input(body,MeetingInputs.Schedule.class));}
    @PostMapping("/{id}/cancel") public Object cancel(Authentication auth,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.cancel(auth,id,key,input(body,MeetingInputs.Cancel.class));}
    @PostMapping("/{id}/rsvp") public Object rsvp(Authentication auth,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.rsvp(auth,id,key,input(body,MeetingInputs.Rsvp.class));}
    static <T>T input(String body,Class<T> type){
        try{if(body==null||body.length()>24000)throw failure(400,"SCHEMA_VALIDATION");var node=JSON.readTree(body);if(node==null||!node.isObject())throw failure(400,"SCHEMA_VALIDATION");
            for(var f:type.getRecordComponents()){
                var value=node.get(f.getName());boolean nullable=type==MeetingInputs.Rsvp.class&&Set.of("note","suggestedStartsAt").contains(f.getName());
                if(value==null||value.isNull()&&!nullable)throw failure(400,"SCHEMA_VALIDATION");if(value.isNull())continue;
                if(f.getType()==Long.class&&!value.isIntegralNumber()||Set.of(String.class,Instant.class).contains(f.getType())&&!value.isString())throw failure(400,"SCHEMA_VALIDATION");
                if(f.getName().equals("participants")){if(!value.isArray())throw failure(400,"SCHEMA_VALIDATION");for(var p:value){if(!p.isObject()||p.get("userId")==null||!p.get("userId").isString()||p.get("role")==null||!p.get("role").isString())throw failure(400,"SCHEMA_VALIDATION");uuid(p.get("userId").asString());}}
                if(f.getName().equals("owner")){if(!value.isObject()||value.get("ownerType")==null||!value.get("ownerType").isString()||value.get("ownerId")==null||!value.get("ownerId").isString())throw failure(400,"SCHEMA_VALIDATION");uuid(value.get("ownerId").asString());}
            }
            return JSON.readValue(body,type);
        }catch(tools.jackson.core.JacksonException|IllegalArgumentException invalid){throw failure(400,"SCHEMA_VALIDATION");}
    }
}
