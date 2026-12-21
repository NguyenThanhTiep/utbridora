package vn.utbridora.auth.modules.cooperation.api;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.cooperation.ai.CooperationNextSteps;

@RestController @RequestMapping("/api/v1")
public class CooperationNextStepsController {
    private final CooperationNextSteps steps;
    public CooperationNextStepsController(CooperationNextSteps steps) {this.steps=steps;}
    @GetMapping("/enterprise/demands/{id}/next-steps")
    public CooperationNextSteps.Advice demand(Authentication actor,@RequestHeader("X-Organization-Id") String org,@PathVariable String id,@RequestParam long version) {
        return steps.demand(actor,org,id,version);
    }
    @GetMapping("/{side:school|enterprise}/cooperations/{id}/next-steps")
    public CooperationNextSteps.Advice cooperation(Authentication actor,@RequestHeader("X-Organization-Id") String org,@PathVariable String side,@PathVariable String id,@RequestParam long version) {
        return steps.cooperation(actor,org,id,"school".equals(side),version);
    }
}
