package vn.utbridora.auth.modules.student.api;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.student.application.StudentEligibilityService;
import static vn.utbridora.auth.operations.WorkflowValues.body;
@RestController
public class StudentEligibilityController {
    public record Decision(String studentUserId,String termId,Long expectedVersion,Boolean schoolApproved,String reasonCode,String decisionRef) {}
    private final StudentEligibilityService service;
    public StudentEligibilityController(StudentEligibilityService service) {this.service=service;}
    @GetMapping("/api/v1/school/student-eligibilities/{studentId}")
    public StudentEligibilityService.AcademicRecord academicRecord(Authentication auth,@RequestHeader("X-Organization-Id") String school,@PathVariable String studentId,@RequestParam String termId) {return service.academicRecord(auth,school,studentId,termId);}
    @PostMapping("/api/v1/school/student-eligibilities/decisions")
    public StudentEligibilityService.StudentTermEligibility decide(Authentication auth,@RequestHeader("Idempotency-Key") String key,@RequestBody String data) {
        try {
            var tree=vn.utbridora.auth.operations.WorkflowValues.JSON.readTree(data);
            if(!(tree instanceof tools.jackson.databind.node.ObjectNode object)) throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");
            var academic=object.remove("academicProgress");
            var input=body(object.toString(),Decision.class);
            if(academic!=null && !academic.isObject()) throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");
            var progress=academic==null?null:vn.utbridora.auth.operations.WorkflowValues.JSON.readValue(academic.toString(),StudentEligibilityService.AcademicProgressInput.class);
            return service.decide(auth,key,new StudentEligibilityService.EligibilityDecision(input.studentUserId(),input.termId(),input.expectedVersion(),input.schoolApproved(),input.reasonCode(),input.decisionRef(),progress));
        } catch(tools.jackson.core.JacksonException invalid) {throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");}
    }
}
