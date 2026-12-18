package vn.utbridora.auth.modules.internship.api;

import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.infrastructure.PlacementCandidateService;

@RestController
@RequestMapping("/api/v1/t3/cohorts/{cohortId}/placement-candidates")
public class PlacementCandidateController {
    private final PlacementCandidateService candidates;
    public PlacementCandidateController(PlacementCandidateService candidates) {this.candidates=candidates;}
    @GetMapping public PlacementCandidateService.Page list(Authentication actor,@PathVariable UUID cohortId,
        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {
        return candidates.list(actor,cohortId,page,size);
    }
}
