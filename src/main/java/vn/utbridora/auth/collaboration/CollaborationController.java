package vn.utbridora.auth.collaboration;

import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.collaboration.CollaborationInputs.*;

@RestController @RequestMapping("/api/v1")
@ConditionalOnProperty(name="app.collaboration.enabled",havingValue="true")
public class CollaborationController {
    private final CollaborationService service;
    public CollaborationController(CollaborationService service){this.service=service;}
    @GetMapping("/collaboration/groups") public Object groups(Authentication auth,@RequestParam(required=false) String cursor,@RequestParam(defaultValue="25") int limit){return service.groups(auth,cursor,limit);}
    @GetMapping("/collaboration/conversations") public Object conversation(Authentication auth,@RequestParam String ownerType,@RequestParam UUID ownerId){
        var snapshot=service.conversation(auth,ownerType,ownerId);
        return org.springframework.http.ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
            .header("X-Group-Peer-Read-Through",Long.toString(snapshot.peerReadThrough())).body(snapshot.conversation());
    }
    @GetMapping("/collaboration/conversations/{id}/members") public Object members(Authentication auth,@PathVariable UUID id,@RequestParam(required=false) String cursor,@RequestParam(defaultValue="25") int limit){return service.members(auth,id,cursor,limit);}
    @GetMapping("/collaboration/conversations/{id}/messages") public Object messages(Authentication auth,@PathVariable UUID id,
        @RequestParam(required=false,name="cursor") String before,@RequestParam(defaultValue="25") int limit){return service.messages(auth,id,before,limit);}
    @PostMapping("/collaboration/conversations/{id}/messages") @ResponseStatus(HttpStatus.CREATED)
    public Object send(Authentication auth,@PathVariable UUID id,@RequestHeader("Idempotency-Key") String key,@RequestBody String body){return service.send(auth,id,key,input(body,MessageInput.class));}
    @PutMapping("/collaboration/conversations/{id}/read-cursor") public Object read(Authentication auth,@PathVariable UUID id,@RequestBody String body){return service.read(auth,id,input(body,ReadInput.class));}
    @GetMapping("/collaboration/conversations/{id}/recalls")
    public Object recalls(Authentication auth,@PathVariable UUID id,@RequestParam long after,@RequestParam long through){
        return org.springframework.http.ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
            .body(service.recalls(auth,id,after,through));
    }
    @PutMapping("/collaboration/conversations/{id}/messages/{messageId}/pin") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pin(Authentication auth,@PathVariable UUID id,@PathVariable UUID messageId,@RequestParam(required=false) UUID expectedPin){service.changePin(auth,id,messageId,true,expectedPin);}
    @DeleteMapping("/collaboration/conversations/{id}/messages/{messageId}/pin") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unpin(Authentication auth,@PathVariable UUID id,@PathVariable UUID messageId){service.changePin(auth,id,messageId,false,null);}
    @PutMapping("/collaboration/conversations/{id}/messages/{messageId}/recall") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void recall(Authentication auth,@PathVariable UUID id,@PathVariable UUID messageId){service.recall(auth,id,messageId);}
    @GetMapping("/collaboration/conversations/{id}/messages/{messageId}/readers")
    public Object messageReaders(Authentication auth,@PathVariable UUID id,@PathVariable UUID messageId){
        return org.springframework.http.ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
            .body(service.messageReaders(auth,id,messageId));
    }
    @GetMapping("/notifications") public Object inbox(Authentication auth,@RequestParam(required=false) String cursor,@RequestParam(defaultValue="25") int limit,@RequestParam(defaultValue="false") boolean unreadOnly){var inbox=service.notifications(auth,cursor,limit,unreadOnly);return org.springframework.http.ResponseEntity.ok().header("X-Unread-Count",Long.toString(inbox.unreadCount())).body(inbox.page());}
    @PostMapping("/notifications/{id}/read") public Object readNotification(Authentication auth,@PathVariable UUID id,@RequestBody String body){return service.notificationRead(auth,id,input(body,VersionInput.class));}
    @GetMapping("/notifications/preferences") public Object preferences(Authentication auth){return service.preferences(auth);}
    @PutMapping("/notifications/preferences") public Object preferences(Authentication auth,@RequestBody String body){return service.preferences(auth,input(body,PreferenceInput.class));}
    static <T> T input(String body,Class<T> type){
        try{
            if(body==null||body.length()>40_000)throw failure(400,"SCHEMA_VALIDATION");var root=JSON.readTree(body);
            if(root==null||!root.isObject())throw failure(400,"SCHEMA_VALIDATION");
            for(var field:type.getRecordComponents()){
                String name=field.getName();var value=root.get(name);
                boolean nullable=type==MessageInput.class&&Set.of("text","replyToMessageId","resourceRef").contains(name);
                if(value==null&&!(type==MessageInput.class&&name.equals("resourceRef"))||value!=null&&value.isNull()&&!nullable)throw failure(400,"SCHEMA_VALIDATION");
                if(value!=null&&!value.isNull()&&field.getType()==String.class&&!value.isString())throw failure(400,"SCHEMA_VALIDATION");
                if(value!=null&&!value.isNull()&&(field.getType()==Long.class||field.getType()==Integer.class)&&!value.isIntegralNumber())throw failure(400,"SCHEMA_VALIDATION");
                if(value!=null&&!value.isNull()&&field.getType()==Boolean.class&&!value.isBoolean())throw failure(400,"SCHEMA_VALIDATION");
                if(value!=null&&!value.isNull()&&field.getType()==UUID.class){if(!value.isString())throw failure(400,"SCHEMA_VALIDATION");uuid(value.asString());}
                if(type==MessageInput.class&&Set.of("fileIds","mentionUserIds").contains(name)){
                    if(!value.isArray())throw failure(400,"SCHEMA_VALIDATION");for(var item:value){if(!item.isString())throw failure(400,"SCHEMA_VALIDATION");uuid(item.asString());}
                }
            }
            if(type==MessageInput.class&&root.get("resourceRef")!=null&&!root.get("resourceRef").isNull()){
                var link=root.get("resourceRef");if(!link.isObject()||link.get("resourceType")==null||!link.get("resourceType").isString()||link.get("resourceId")==null||!link.get("resourceId").isString())throw failure(400,"SCHEMA_VALIDATION");uuid(link.get("resourceId").asString());
            }
            return JSON.readValue(body,type);
        }catch(tools.jackson.core.JacksonException|IllegalArgumentException invalid){throw failure(400,"SCHEMA_VALIDATION");}
    }
}
