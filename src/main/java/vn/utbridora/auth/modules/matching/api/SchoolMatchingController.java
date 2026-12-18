package vn.utbridora.auth.modules.matching.api;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.matching.application.*;
import vn.utbridora.auth.modules.matching.domain.AcademicMatching;
import static vn.utbridora.auth.operations.WorkflowValues.body;

@RestController
@RequestMapping("/api/v1/school/matching")
public class SchoolMatchingController {
    public record Evaluate(String demandId,Long expectedDemandVersion,Long expectedCriteriaVersion,AcademicMatching.Criteria academicCriteria) {}
    private final MatchingService matching;private final SchoolMatchingCandidates candidates;
    public SchoolMatchingController(MatchingService matching,SchoolMatchingCandidates candidates) {this.matching=matching;this.candidates=candidates;}
    @PostMapping("/evaluate") public MatchingService.Evaluated evaluate(Authentication auth,@RequestHeader("X-Organization-Id") String school,@RequestHeader("Idempotency-Key") String key,@RequestBody String data) {
        try {
            var tree=vn.utbridora.auth.operations.WorkflowValues.JSON.readTree(data);
            if(!(tree instanceof tools.jackson.databind.node.ObjectNode object)) throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");
            var academic=object.remove("academicCriteria");
            if(academic==null || !academic.isObject()) throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");
            var input=body(object.toString(),MatchingService.Evaluate.class);
            return matching.evaluateAcademic(auth,school,key,input,vn.utbridora.auth.operations.WorkflowValues.JSON.readValue(academic.toString(),AcademicMatching.Criteria.class));
        } catch(tools.jackson.core.JacksonException invalid) {throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");}
    }
    @GetMapping("/runs/{id}/candidates") public SchoolMatchingCandidates.Candidates candidates(Authentication auth,@RequestHeader("X-Organization-Id") String school,@PathVariable String id,
        @RequestParam String overallStatus,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size,
        @RequestParam(defaultValue="") String q,@RequestParam(defaultValue="ALL") String reviewed,@RequestParam(defaultValue="REVIEWED_FIRST") String sort) {
        return candidates.browse(auth,school,id,overallStatus,page,size,q,reviewed,sort);
    }
}
