package vn.utbridora.auth.freelance;
import java.util.UUID;import org.springframework.web.bind.annotation.*;import org.springframework.security.core.Authentication;import org.springframework.http.HttpStatus;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import static vn.utbridora.auth.freelance.FreelanceInputs.parse;
@RestController @RequestMapping("/api/v1/freelance") @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceDeliveryController {
 final FreelanceDeliveries d;final FreelanceCancellations c;
 public FreelanceDeliveryController(FreelanceDeliveries d,FreelanceCancellations c){this.d=d;this.c=c;}
 @PostMapping("/agreements/{id}/deliveries") @ResponseStatus(HttpStatus.CREATED) public Object deliver(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return d.submit(u,id.toString(),key,parse(body,FreelanceDeliveryInputs.Deliver.class));}
 @GetMapping("/agreements/{id}/deliveries") public Object deliveries(Authentication u,@PathVariable UUID id,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return d.list(u,id.toString(),cursor,limit);}
 @GetMapping("/agreements/{id}/delivery-reviews") public Object reviews(Authentication u,@PathVariable UUID id){return d.reviews(u,id.toString());}
 @GetMapping("/deliveries/{id}") public Object delivery(Authentication u,@PathVariable UUID id){return d.one(u,id.toString());}
 @PostMapping("/agreements/{id}/delivery-review") public Object review(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return d.review(u,id.toString(),key,parse(body,FreelanceDeliveryInputs.Review.class));}
 @PostMapping("/agreements/{id}/resume") public Object resume(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return d.resume(u,id.toString(),key,parse(body,FreelanceDeliveryInputs.Resume.class));}
 @PostMapping("/agreements/{id}/close") public Object close(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return d.close(u,id.toString(),key,parse(body,FreelanceInputs.Reason.class));}
 @PostMapping("/agreements/{id}/cancellations") @ResponseStatus(HttpStatus.CREATED) public Object cancel(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return c.request(u,id.toString(),key,parse(body,FreelanceDeliveryInputs.Cancel.class));}
 @GetMapping("/agreements/{id}/cancellations") public Object cancellations(Authentication u,@PathVariable UUID id){return c.list(u,id.toString());}
 @PostMapping("/cancellations/{id}/decision") public Object decision(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return c.decide(u,id.toString(),key,parse(body,FreelanceDeliveryInputs.Decide.class));}
 @PostMapping("/cancellations/{id}/escalate") public Object escalate(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String key,@RequestBody String body){return c.escalate(u,id.toString(),key,parse(body,FreelanceInputs.Reason.class));}
 @GetMapping("/cancellation-queue") public Object queue(Authentication u,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return c.queue(u,cursor,limit);}
}
