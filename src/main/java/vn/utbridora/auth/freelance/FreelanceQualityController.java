package vn.utbridora.auth.freelance;
import java.util.UUID;import org.springframework.web.bind.annotation.*;import org.springframework.security.core.Authentication;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import static vn.utbridora.auth.freelance.FreelanceInputs.parse;
@RestController @RequestMapping("/api/v1/freelance") @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceQualityController {
 final FreelanceSelection selection;final FreelanceQuality quality;
 public FreelanceQualityController(FreelanceSelection s,FreelanceQuality q){selection=s;quality=q;}
 @GetMapping("/applications/{id}/selection") public Object get(Authentication u,@PathVariable UUID id){return selection.get(u,id.toString());}
 @PostMapping("/applications/{id}/selection/start") public Object start(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return selection.start(u,id.toString(),k,parse(b,FreelanceQualityInputs.Start.class));}
 @PostMapping("/applications/{id}/selection/submit") public Object submit(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return selection.submit(u,id.toString(),k,parse(b,FreelanceQualityInputs.Submit.class));}
 @PostMapping("/applications/{id}/selection/evaluate") public Object evaluate(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return selection.evaluate(u,id.toString(),k,parse(b,FreelanceQualityInputs.Evaluate.class));}
 @PostMapping("/agreements/{id}/complete") public Object complete(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return quality.complete(u,id.toString(),k,parse(b,FreelanceQualityInputs.Complete.class));}
 @GetMapping("/agreements/{id}/quality") public Object quality(Authentication u,@PathVariable UUID id){return quality.get(u,id.toString());}
 @PostMapping("/agreements/{id}/quality") @ResponseStatus(org.springframework.http.HttpStatus.CREATED) public Object feedback(Authentication u,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return quality.feedback(u,id.toString(),k,parse(b,FreelanceQualityInputs.Feedback.class));}
 @GetMapping("/me/evidence") public Object evidence(Authentication u,@RequestParam(required=false)String cursor){return quality.evidence(u,cursor);}
 @GetMapping("/school/progress") public Object school(Authentication u,@RequestParam(required=false)String cursor){return quality.school(u,cursor);}
}
