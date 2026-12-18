package vn.utbridora.auth.meetings;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.meetings.MeetingScheduleController.input;
@RestController @RequestMapping("/api/v1/meetings")
@ConditionalOnProperty(name="app.meetings.media-enabled",havingValue="true")
public class MeetingMediaController {
    private final MeetingMediaService service;private final MeetingMediaWorker worker;
    public MeetingMediaController(MeetingMediaService service,MeetingMediaWorker worker){this.service=service;this.worker=worker;}
    @PostMapping("/{id}/open") public Object open(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){var op=service.prepareOpen(a,id.toString(),key,input(body,MeetingMediaInputs.Open.class));worker.process(op.id());return service.opened(a,id.toString());}
    @PostMapping("/{id}/admissions") @ResponseStatus(HttpStatus.CREATED) public Object request(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.request(a,id.toString(),key,input(body,MeetingMediaInputs.Request.class));}
    @GetMapping("/{id}/admissions") public Object queue(Authentication a,@PathVariable UUID id){return service.queue(a,id.toString());}
    @GetMapping("/{id}/admissions/{aid}") public Object own(Authentication a,@PathVariable UUID id,@PathVariable UUID aid){return service.ownAdmission(a,id.toString(),aid.toString());}
    @PostMapping("/{id}/admissions/{aid}/decision") public Object decide(Authentication a,@PathVariable UUID id,@PathVariable UUID aid,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.decide(a,id.toString(),aid.toString(),key,input(body,MeetingMediaInputs.Decision.class));}
    @PostMapping("/{id}/join") public ResponseEntity<MeetingMediaService.Credential> join(Authentication a,HttpServletRequest request,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Pragma","no-cache").body(service.join(a,request.getSession(false).getId(),id.toString(),key,input(body,MeetingMediaInputs.Join.class)));}
    @GetMapping("/{id}/media-participants")
    public ResponseEntity<Map<String, String>> participantNames(Authentication auth, HttpServletRequest request, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.participantNames(auth, request.getSession(false).getId(), id.toString()));
    }
    @PutMapping("/{id}/presentation-pin/{identity}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pinParticipant(Authentication auth, HttpServletRequest request, @PathVariable UUID id, @PathVariable String identity) {
        service.pinParticipant(auth, request.getSession(false).getId(), id.toString(), identity);
    }
    @DeleteMapping("/{id}/presentation-pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearPinnedParticipant(Authentication auth, HttpServletRequest request, @PathVariable UUID id) {
        service.pinParticipant(auth, request.getSession(false).getId(), id.toString(), null);
    }
    @PostMapping("/{id}/participants/{user}/remove") @ResponseStatus(HttpStatus.ACCEPTED) public Object remove(Authentication a,@PathVariable UUID id,@PathVariable UUID user,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.remove(a,id.toString(),user.toString(),key,input(body,MeetingInputs.Cancel.class));}
    @PostMapping("/{id}/end") @ResponseStatus(HttpStatus.ACCEPTED) public Object end(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return service.end(a,id.toString(),key,input(body,MeetingInputs.Cancel.class));}
    @PostMapping("/{id}/leave") @ResponseStatus(HttpStatus.ACCEPTED) public Object leave(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){if(!body.trim().equals("{}"))throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");return service.leave(a,id.toString(),key);}
    @GetMapping("/{id}/media-operations/{op}") public Object operation(Authentication a,@PathVariable UUID id,@PathVariable UUID op){return service.operation(a,id.toString(),op.toString());}
}
