package vn.utbridora.auth.freelance;
import java.util.*;import org.springframework.security.core.Authentication;import org.springframework.web.bind.annotation.*;import org.springframework.http.*;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import static vn.utbridora.auth.freelance.FreelanceInputs.*;
@RestController @RequestMapping("/api/v1/freelance") @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceController {
 final FreelanceProjects p;final FreelanceApplications a;final FreelanceReads r;
 public FreelanceController(FreelanceProjects p,FreelanceApplications a,FreelanceReads r){this.p=p;this.a=a;this.r=r;}
 @GetMapping("/scopes") public Object scopes(Authentication u){return r.scopes(u);}
 @GetMapping("/projects") public Object projects(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.projects(u,"PUBLIC",cursor,limit);}
 @GetMapping("/me/projects") public Object mine(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.projects(u,"MINE",cursor,limit);}
 @GetMapping("/review-queue") public Object queue(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.projects(u,"REVIEW",cursor,limit);}
 @PostMapping("/projects") @ResponseStatus(HttpStatus.CREATED) public Object create(Authentication u,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.create(u,k,parse(b,Project.class));}
 @GetMapping("/projects/{id}") public Object project(Authentication u,@PathVariable UUID id){return p.publicProject(u,id.toString());}
 @GetMapping("/projects/{id}/application-options") public Object applicationOptions(Authentication u,@PathVariable UUID id){return r.applicationOptions(u,id.toString());}
 @GetMapping("/projects/{id}/draft") public Object draft(Authentication u,@PathVariable UUID id){return p.draft(u,id.toString());}
 @PutMapping("/projects/{id}/draft") public Object update(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.update(u,id.toString(),k,parse(b,Revision.class),false);}
 @PostMapping("/projects/{id}/revisions") @ResponseStatus(HttpStatus.CREATED) public Object revision(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.update(u,id.toString(),k,parse(b,Revision.class),true);}
 @GetMapping("/projects/{id}/revisions") public Object history(Authentication u,@PathVariable UUID id){return r.revisions(u,id.toString());}
 @PostMapping("/projects/{id}/submit") public Object submit(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.transition(u,id.toString(),k,parse(b,Reason.class),"SUBMIT");}
 @PostMapping("/projects/{id}/publish") public Object publish(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.transition(u,id.toString(),k,parse(b,Reason.class),"PUBLISH");}
 @PostMapping("/projects/{id}/close-recruitment") public Object close(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.transition(u,id.toString(),k,parse(b,Reason.class),"CLOSE");}
 @PostMapping("/projects/{id}/cancel") public Object cancel(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.transition(u,id.toString(),k,parse(b,Reason.class),"CANCEL");}
 @PostMapping("/projects/{id}/review") public Object review(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.review(u,id.toString(),k,parse(b,Review.class));}
 @GetMapping("/projects/{id}/assignments") public Object assignments(Authentication u,@PathVariable UUID id,@RequestParam(required=false)String memberSearch,@RequestParam(defaultValue="0")int memberPage){return r.assignments(u,id.toString(),memberSearch,memberPage);}
 @PostMapping("/projects/{id}/assignments") @ResponseStatus(HttpStatus.CREATED) public Object assign(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.assign(u,id.toString(),k,parse(b,Assignment.class));}
 @PostMapping("/assignments/{id}/revoke") public Object revokeAssignment(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.revoke(u,id.toString(),k,parse(b,Reason.class));}
 @PutMapping("/assignments/{id}") public Object amendAssignment(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return p.amendAssignment(u,id.toString(),k,parse(b,AssignmentUpdate.class));}
 @PostMapping("/projects/{id}/application-drafts") @ResponseStatus(HttpStatus.CREATED) public Object fileDraft(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.draft(u,id.toString(),k,parse(b,Draft.class));}
 @PostMapping("/projects/{id}/applications") @ResponseStatus(HttpStatus.CREATED) public Object apply(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.apply(u,id.toString(),k,parse(b,Apply.class));}
 @GetMapping("/projects/{id}/applications") public Object applications(Authentication u,@PathVariable UUID id,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.applications(u,id.toString(),cursor,limit);}
 @GetMapping("/me/applications") public Object myApplications(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.applications(u,null,cursor,limit);}
 @GetMapping("/applications/{id}/profile") public Object profile(Authentication u,@PathVariable UUID id){return a.profile(u,id.toString());}
 @GetMapping("/applications/{id}/offer") public Object latestOffer(Authentication u,@PathVariable UUID id){return a.latestOffer(u,id.toString());}
 @PostMapping("/applications/{id}/withdraw") public Object withdraw(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.end(u,id.toString(),k,parse(b,Reason.class),false);}
 @PostMapping("/applications/{id}/reject") public Object reject(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.end(u,id.toString(),k,parse(b,Reason.class),true);}
 @PostMapping("/applications/{id}/offer") @ResponseStatus(HttpStatus.CREATED) public Object offer(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.offer(u,id.toString(),k,parse(b,Offer.class));}
 @GetMapping("/offers/{id}") public Object getOffer(Authentication u,@PathVariable UUID id){return a.getOffer(u,id.toString());}
 @PostMapping("/offers/{id}/replace") @ResponseStatus(HttpStatus.CREATED) public Object replace(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.replace(u,id.toString(),k,parse(b,Replace.class));}
 @PostMapping("/offers/{id}/revoke") public Object revoke(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return a.revoke(u,id.toString(),k,parse(b,Revoke.class));}
 @PostMapping("/offers/{id}/decision") public ResponseEntity<?> decide(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){var in=parse(b,Decision.class);return ResponseEntity.status(in.decision().equals("ACCEPT")?201:200).body(a.decision(u,id.toString(),k,in));}
 @GetMapping("/agreements/{id}") public Object agreement(Authentication u,@PathVariable UUID id){return a.agreement(u,id.toString());}
 @GetMapping("/me/agreements") public Object agreements(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.agreements(u,cursor,limit);}
 @GetMapping("/notifications") public Object notices(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return r.notices(u,cursor,limit);}
 @PostMapping("/notifications/{id}/read") public Object markRead(Authentication u,@PathVariable UUID id){return r.markRead(u,id.toString());}
}
