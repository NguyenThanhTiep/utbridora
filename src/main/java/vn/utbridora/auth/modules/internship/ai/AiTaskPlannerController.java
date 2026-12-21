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

    @PostMapping("/groups/{groupId}/ai-task-plan/commit")
    @ResponseStatus(HttpStatus.CREATED)
    public AiTaskPlannerService.CommitResponse commit(
            Authentication auth,
            @PathVariable UUID groupId,
            @RequestHeader("Idempotency-Key") String key,
            @RequestBody AiTaskPlannerService.CommitRequest request) {
        return service.commit(auth, groupId, key, request);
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
