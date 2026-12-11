package vn.utbridora.auth.screening;
import java.util.*;
import java.time.Instant;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.screening.ScreeningInputs.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@RestController @RequestMapping("/api/v1/screening") @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningController {
    private final ScreeningPlans plans;private final ScreeningCases cases;private final ScreeningTemplates templates;private final ScreeningAssessments assessments;private final ScreeningResults results;
    public ScreeningController(ScreeningPlans plans,ScreeningCases cases,ScreeningTemplates templates,ScreeningAssessments assessments,ScreeningResults results){this.plans=plans;this.cases=cases;this.templates=templates;this.assessments=assessments;this.results=results;}
    @PostMapping("/plans") @ResponseStatus(HttpStatus.CREATED) public Object createPlan(Authentication a,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.create(a,k,input(b,Plan.class));}
    @PutMapping("/plans/{id}") public Object updatePlan(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.update(a,id.toString(),k,input(b,PlanUpdate.class));}
    @GetMapping("/plans/{id}") public Object plan(Authentication a,@PathVariable UUID id){return plans.get(a,id.toString());}
    @PostMapping("/plans/{id}/publish") public Object publishPlan(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.publish(a,id.toString(),k,input(b,Reason.class));}
    @PostMapping("/plans/{id}/close") public Object closePlan(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.close(a,id.toString(),k,input(b,Reason.class));}
    @PostMapping("/plans/{id}/assignments") @ResponseStatus(HttpStatus.CREATED) public Object assign(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.assign(a,id.toString(),k,input(b,Assignment.class));}
    @PostMapping("/assignments/{id}/revoke") public Object revoke(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.revoke(a,id.toString(),k,input(b,Reason.class));}
    @PutMapping("/assignments/{id}") public Object amendAssignment(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return plans.amendAssignment(a,id.toString(),k,input(b,AssignmentUpdate.class));}
    @PostMapping("/plans/{id}/cases") @ResponseStatus(HttpStatus.CREATED) public Object invite(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return cases.invite(a,id.toString(),k,input(b,Invite.class));}
    @GetMapping("/cases") public Object cases(Authentication a,@RequestParam(required=false)UUID planId,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return cases.list(a,planId==null?null:planId.toString(),cursor,limit);}
    @GetMapping("/cases/{id}") public Object screenCase(Authentication a,@PathVariable UUID id){return cases.get(a,id.toString());}
    @PostMapping("/cases/{id}/respond") public Object respond(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return cases.respond(a,id.toString(),k,input(b,Response.class));}
    @PostMapping("/cases/{id}/withdraw") public Object withdraw(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return cases.withdraw(a,id.toString(),k,input(b,Reason.class),false);}
    @PostMapping("/cases/{id}/cancel") public Object cancel(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return cases.withdraw(a,id.toString(),k,input(b,Reason.class),true);}
    @PostMapping("/cases/{id}/interview-completion") public Object attendance(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return cases.attendance(a,id.toString(),k,input(b,Attendance.class));}
    @PostMapping("/templates") @ResponseStatus(HttpStatus.CREATED) public Object createTemplate(Authentication a,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return templates.create(a,k,input(b,Template.class));}
    @PutMapping("/templates/{id}") public Object updateTemplate(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return templates.update(a,id.toString(),k,input(b,TemplateUpdate.class));}
    @PostMapping("/templates/{id}/publish") public Object publishTemplate(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return templates.publish(a,id.toString(),k,input(b,Reason.class));}
    @GetMapping("/templates/{id}") public Object template(Authentication a,@PathVariable UUID id,@RequestParam(required=false)UUID caseId){return templates.get(a,id.toString(),caseId==null?null:caseId.toString());}
    @GetMapping("/cases/{id}/assessment-info") public Object assessmentInfo(Authentication a,@PathVariable UUID id){return templates.info(a,id.toString());}
    @PostMapping("/cases/{id}/attempts:start") public Object start(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return assessments.start(a,id.toString(),k,input(b,Version.class));}
    @GetMapping("/cases/{id}/attempt") public Object attemptByCase(Authentication a,@PathVariable UUID id){return assessments.byCase(a,id.toString());}
    @GetMapping("/attempts/{id}") public Object attempt(Authentication a,@PathVariable UUID id){return assessments.get(a,id.toString());}
    @PutMapping("/attempts/{id}/draft") public Object draft(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return assessments.save(a,id.toString(),k,input(b,AnswerInput.class),false);}
    @PostMapping("/attempts/{id}/submit") public Object submit(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return assessments.save(a,id.toString(),k,input(b,AnswerInput.class),true);}
    @PostMapping("/attempts/{id}/supplements") public Object supplement(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return assessments.supplement(a,id.toString(),k,input(b,Supplement.class));}
    @PostMapping("/attempts/{id}/supplements:resume") public Object resume(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return assessments.resume(a,id.toString(),k,input(b,Resume.class));}
    @GetMapping("/attempts/{id}/supplement-info") public Object supplementInfo(Authentication a,@PathVariable UUID id){return assessments.supplementInfo(a,id.toString());}
    @GetMapping("/attempts/{id}/submissions") public Object submissions(Authentication a,@PathVariable UUID id,@RequestParam(required=false)String cursor,@RequestParam(defaultValue="25")int limit){return assessments.submissions(a,id.toString(),cursor,limit);}
    @PutMapping("/cases/{id}/result-draft") public Object grade(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return results.grade(a,id.toString(),k,input(b,Grade.class));}
    @GetMapping("/cases/{id}/result-draft") public Object grade(Authentication a,@PathVariable UUID id){return results.get(a,id.toString(),true);}
    @PostMapping("/cases/{id}/result:publish") public Object publishResult(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return results.publish(a,id.toString(),k,input(b,Publish.class));}
    @GetMapping("/cases/{id}/result") public Object result(Authentication a,@PathVariable UUID id){return results.get(a,id.toString(),false);}
    @PostMapping("/cases/{id}/result-corrections") @ResponseStatus(HttpStatus.CREATED) public Object correction(Authentication a,@PathVariable UUID id,@RequestHeader("Idempotency-Key")String k,@RequestBody String b){return results.correction(a,id.toString(),k,input(b,Correction.class));}
    static <T>T input(String raw,Class<T> type){try{if(raw==null||raw.length()>150000)throw failure(400,"SCHEMA_VALIDATION");var root=JSON.readTree(raw);if(root==null||!root.isObject())throw failure(400,"SCHEMA_VALIDATION");for(var f:type.getRecordComponents()){var v=root.get(f.getName());boolean nullable=Set.of("templateId","durationMinutes","internalNote").contains(f.getName());if(v==null||v.isNull()&&!nullable)throw failure(400,"SCHEMA_VALIDATION");if(v.isNull())continue;if((f.getType()==Long.class||f.getType()==Integer.class)&&!v.isIntegralNumber()||Set.of(String.class,Instant.class,UUID.class).contains(f.getType())&&!v.isString())throw failure(400,"SCHEMA_VALIDATION");if(f.getType()==UUID.class)uuid(v.asString());}return JSON.readValue(raw,type);}catch(tools.jackson.core.JacksonException|IllegalArgumentException e){throw failure(400,"SCHEMA_VALIDATION");}}
}
