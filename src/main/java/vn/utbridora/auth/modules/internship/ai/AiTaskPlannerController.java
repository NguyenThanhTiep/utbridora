package vn.utbridora.auth.modules.internship.ai;

import java.util.*;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.operations.WorkflowValues.actor;

@RestController
@RequestMapping("/api/v1/t3")
public class AiTaskPlannerController {
    private static final int MAX_PLAN_REQUESTS_PER_MINUTE = 15;
    private final AiTaskPlannerService service;
    private final AiWorkflowAssistService assist;
    private final tools.jackson.databind.json.JsonMapper json=tools.jackson.databind.json.JsonMapper.builder()
        .enable(tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
        .disable(tools.jackson.databind.DeserializationFeature.ACCEPT_FLOAT_AS_INT)
        .disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS).build();
    private final Map<String, ArrayDeque<Long>> rateWindows = new HashMap<>();

    public AiTaskPlannerController(AiTaskPlannerService service, AiWorkflowAssistService assist) {
        this.service = service;
        this.assist = assist;
    }

    @PostMapping("/groups/{groupId}/ai-task-plan")
    public ResponseEntity<AiTaskPlannerService.PlanResponse> plan(
            Authentication auth,
            @PathVariable UUID groupId,
            @RequestBody AiTaskPlannerService.PlanRequest request) {
        enforceRateLimit(actor(auth));
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(service.plan(auth, groupId, request));
    }

    @GetMapping("/groups/{groupId}/ai-roadmap-context")
    public ResponseEntity<TaskRoadmap.Context> roadmapContext(Authentication auth,@PathVariable UUID groupId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.roadmapContext(auth,groupId));
    }

    @GetMapping("/groups/{groupId}/mentor-next-actions")
    public ResponseEntity<AiTaskPlannerService.NextActions> nextActions(Authentication auth,@PathVariable UUID groupId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.nextActions(auth,groupId));
    }

    @GetMapping("/groups/{groupId}/mentor-next-actions/resolve")
    public ResponseEntity<AiTaskPlannerService.NextAction> resolveNext(Authentication auth,@PathVariable UUID groupId,@RequestParam String key,@RequestParam String version) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.resolveNext(auth,groupId,key,version));
    }

    @PostMapping("/groups/{groupId}/ai-roadmap-draft")
    public ResponseEntity<TaskRoadmap.Response> roadmap(Authentication auth,@PathVariable UUID groupId,@RequestBody String body) {
        enforceRateLimit(actor(auth));
        TaskRoadmap.Request request;
        try {
            if(body==null||body.length()>20000)throw new IllegalArgumentException("Invalid roadmap request");
            var root=json.readTree(body);
            if(root==null||!root.isObject())throw new IllegalArgumentException("Invalid roadmap request");
            if(root.has("caseIds")) {
                if(!root.path("caseIds").isArray())throw new IllegalArgumentException("Invalid recipients");
                for(var id:root.path("caseIds"))if(!id.isString()||!id.asString().matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))throw new IllegalArgumentException("Invalid recipient");
            }
            request=json.treeToValue(root,TaskRoadmap.Request.class);
        }catch(tools.jackson.core.JacksonException invalid){throw new IllegalArgumentException("Invalid roadmap request");}
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.roadmap(auth,groupId,request));
    }

    @PostMapping("/groups/{groupId}/ai-task-plan/commit")
    @ResponseStatus(HttpStatus.CREATED)
    public AiTaskPlannerService.CommitResponse commit(
            Authentication auth,
            @PathVariable UUID groupId,
            @RequestHeader("Idempotency-Key") String key,
            @RequestBody AiTaskPlannerService.CommitRequest request) {
        return service.commit(auth, groupId, key, request);
    }

    @PostMapping("/groups/{groupId}/ai-task-plan/validate")
    public ResponseEntity<Map<String,UUID>> validatePlanning(Authentication auth,@PathVariable UUID groupId,@RequestBody AiTaskPlannerService.PlanRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.validatePlanning(auth,groupId,request));
    }

    @GetMapping("/groups/{groupId}/ai-progress")
    public ResponseEntity<AiTaskPlannerService.GroupProgressResponse> progress(
            Authentication auth,
            @PathVariable UUID groupId) {
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(service.progress(auth, groupId));
    }

    @GetMapping("/cases/{caseId}/ai-weekly-draft")
    public ResponseEntity<AiWorkflowAssistService.WeeklyDraftResponse> weeklyDraft(
            Authentication auth,
            @PathVariable UUID caseId,
            @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate weekStart) {
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(assist.weeklyReportDraft(auth, caseId, weekStart));
    }

    @PostMapping("/submissions/{submissionId}/ai-review-draft")
    public ResponseEntity<AiWorkflowAssistService.ReviewDraftResponse> submissionReviewDraft(
            Authentication auth,
            @PathVariable UUID submissionId,
            @RequestBody(required = false) AiWorkflowAssistService.SubmissionReviewRequest request) {
        enforceRateLimit(actor(auth));
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(assist.submissionReviewDraft(auth, submissionId, request));
    }

    @PostMapping("/reports/{reportId}/ai-review-draft")
    public ResponseEntity<AiWorkflowAssistService.ReviewDraftResponse> reportReviewDraft(
            Authentication auth,
            @PathVariable UUID reportId,
            @RequestParam(required = false) Integer revisionNo) {
        enforceRateLimit(actor(auth));
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(assist.weeklyReportReviewDraft(auth, reportId, revisionNo));
    }

    private synchronized void enforceRateLimit(String userId) {
        long now = System.currentTimeMillis();
        long cutoff = now - 60_000L;
        var window = rateWindows.computeIfAbsent(userId, k -> new ArrayDeque<>());
        while (!window.isEmpty() && window.peekFirst() < cutoff) {
            window.pollFirst();
        }
        if (window.size() >= MAX_PLAN_REQUESTS_PER_MINUTE) {
            throw new OperationFailure(429, "RATE_LIMITED", "Bạn đang yêu cầu AI phân tích quá nhanh. Vui lòng thử lại sau ít giây.", null);
        }
        window.addLast(now);
    }
}
