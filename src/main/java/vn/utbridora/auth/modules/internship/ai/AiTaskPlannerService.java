package vn.utbridora.auth.modules.internship.ai;

import static vn.utbridora.auth.operations.WorkflowValues.actor;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;

/**
 * Orchestrates Zero-PII AI task planning, preview validation, batch commit through the
 * canonical T3 task-creation boundary, and local DB progress summarization for @chatbot.
 */
@Service
public class AiTaskPlannerService {
    public record PlanRequest(String rawText, String strategy, Instant defaultDueAt) {}

    public record PlannedAssignee(UUID caseId, String displayLabel) {}

    public record DraftTask(
        String draftId,
        String title,
        String description,
        TaskPriority priority,
        Instant dueAt,
        List<PlannedAssignee> assignees,
        String reason,
        List<String> warnings
    ) {}

    public record GroupMemberOption(UUID caseId, String displayLabel, int activeTasks, int revisionTasks, int overdueTasks, int weightedLoad) {}

    public record PlanResponse(
        UUID groupId,
        String mode,
        String modelUsed,
        boolean canCommit,
        String privacySummary,
        String notice,
        LocalDate termEndDate,
        List<GroupMemberOption> members,
        List<DraftTask> tasks
    ) {}

    public record CommitItem(String title, String description, Instant dueAt, TaskPriority priority,
                             List<UUID> caseIds, Boolean lateAllowed) {}

    public record CommitRequest(List<CommitItem> tasks) {}

    public record CommitResponse(UUID groupId, int createdCount, List<TaskDto> tasks) {}

    public record StudentProgress(UUID caseId, String displayLabel, int openCount, int submittedCount,
                                  int revisionCount, int completedCount, int overdueCount) {}

    public record TaskAlert(UUID taskId, String title, Instant dueAt, String assigneeLabel, String state, boolean overdue) {}

    public record PendingReview(UUID taskId, String title, Instant dueAt, String assigneeLabel) {}

    public record GroupProgressResponse(
        UUID groupId,
        int totalAssignments,
        int newCount,
        int inProgressCount,
        int submittedCount,
        int revisionCount,
        int completedCount,
        int overdueCount,
        String summaryText,
        String reminderDraft,
        List<StudentProgress> students,
        List<TaskAlert> dueAlerts,
        List<PendingReview> pendingReviews
    ) {}

    private final JdbcTemplate jdbc;
    private final WorkspaceRuntime runtime;
    private final WorkspaceAuthority authority;
    private final AuthorizationPolicy core;
    private final TermReferencePort terms;
    private final AiTaskPlannerClient client;
    private final TransactionTemplate tx;

    public AiTaskPlannerService(JdbcTemplate jdbc, WorkspaceRuntime runtime, WorkspaceAuthority authority,
                                AuthorizationPolicy core, TermReferencePort terms, AiTaskPlannerClient client,
                                TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.runtime = runtime;
        this.authority = authority;
        this.core = core;
        this.terms = terms;
        this.client = client;
        this.tx = tx;
    }

    private record PlanContext(
        ScopeInfo scopeInfo,
        List<TaskPlanAnonymizer.Candidate> candidates,
        List<GroupMemberOption> memberOptions,
        LocalDate termEnd,
        boolean canCommit
    ) {}

    public PlanResponse plan(Authentication auth, UUID groupId, PlanRequest request) {
        if (request == null || request.rawText() == null || request.rawText().trim().length() < 5) {
            throw new OperationFailure(400, "INVALID_INPUT", "Vui lòng nhập danh sách hoặc mô tả công việc (tối thiểu 5 ký tự).", null);
        }
        if (request.rawText().length() > 6000) {
            throw new OperationFailure(400, "INPUT_TOO_LONG", "Nội dung mô tả tối đa 6.000 ký tự mỗi lần phân tích.", null);
        }

        PlanContext ctx = tx.execute(status -> {
            var scopeInfo = authorizeGroupAccess(auth, groupId);
            var roster = runtime.groupRoster(auth, groupId);
            if (roster.members().isEmpty()) {
                throw new OperationFailure(422, "GROUP_EMPTY", "Nhóm hiện chưa có sinh viên nào để phân công nhiệm vụ.", null);
            }
            Map<UUID, int[]> loads = loadCaseWorkloads(groupId);
            List<TaskPlanAnonymizer.Candidate> candidates = new ArrayList<>();
            List<GroupMemberOption> memberOptions = new ArrayList<>();
            int idx = 1;
            for (var m : roster.members()) {
                String display = m.studentName() != null && !m.studentName().isBlank()
                    ? m.studentName().trim()
                    : (m.studentCode() != null && !m.studentCode().isBlank() ? m.studentCode().trim() : "Sinh viên " + idx);
                int[] w = loads.getOrDefault(m.caseId(), new int[7]);
                int active = w[0] + w[1] + w[3];
                int weighted = w[6];
                candidates.add(new TaskPlanAnonymizer.Candidate(m.caseId(), display, m.studentName(), m.studentCode(), active, w[3], w[5], weighted));
                memberOptions.add(new GroupMemberOption(m.caseId(), display, active, w[3], w[5], weighted));
                idx++;
            }
            LocalDate termEnd = terms.findById(scopeInfo.termId().toString()).map(TermReferencePort.TermReference::endDate).orElse(null);
            boolean canCommit = "MENTOR".equals(scopeInfo.assignmentKind())
                && core.hasOrganization(auth, scopeInfo.enterpriseOrgId().toString(), Role.ENTERPRISE, "internship:enterprise:task_write");
            return new PlanContext(scopeInfo, candidates, memberOptions, termEnd, canCommit);
        });
        if (ctx == null) {
            throw new OperationFailure(500, "INTERNAL_ERROR", "Không tải được ngữ cảnh nhóm.", null);
        }

        LocalDate today = AiTaskPlannerClient.todayVietnam();
        LocalDate termEnd = ctx.termEnd();
        LocalDate defaultDue = request.defaultDueAt() != null
            ? request.defaultDueAt().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate()
            : today.plusDays(7);
        if (termEnd != null && defaultDue.isAfter(termEnd) && !termEnd.isBefore(today)) {
            defaultDue = termEnd;
        }

        var sanitized = TaskPlanAnonymizer.sanitize(request.rawText(), ctx.candidates());
        String strategy = request.strategy() == null || request.strategy().isBlank() ? "BALANCED" : request.strategy().trim();
        Runnable reauthorize = () -> tx.execute(status -> {
            if (!ctx.scopeInfo().equals(authorizeGroupAccess(auth, groupId))) throw new WorkspaceRuleException(DENIED);
            var current = runtime.groupRoster(auth, groupId).members().stream().map(m -> m.caseId()).collect(java.util.stream.Collectors.toSet());
            var original = ctx.candidates().stream().map(TaskPlanAnonymizer.Candidate::caseId).collect(java.util.stream.Collectors.toSet());
            if (!current.equals(original)) throw new OperationFailure(409, "AI_CONTEXT_CHANGED", "Nhóm đã thay đổi. Vui lòng tạo gợi ý mới.", null);
            return null;
        });
        var generated = client.generate(actor(auth), groupId.toString(), sanitized, strategy, today, termEnd, defaultDue, reauthorize);
        reauthorize.run(); // A late response must not outlive membership or authority changes.

        List<DraftTask> drafts = new ArrayList<>();
        Map<UUID, Integer> batchAssignedCount = new HashMap<>();
        int seq = 1;
        for (var raw : generated.tasks()) {
            List<String> warnings = new ArrayList<>();
            LocalDate dueLocal = normalizeYearIfStale(parseIsoDate(raw.dueDate(), defaultDue), today);
            if (dueLocal.isBefore(today)) {
                warnings.add("Hạn nộp đang nằm ở quá khứ, bạn nên điều chỉnh lại.");
            }
            if (termEnd != null && dueLocal.isAfter(termEnd)) {
                warnings.add("Hạn nộp vượt quá ngày kết thúc kỳ thực tập (" + termEnd + ").");
            }
            Instant dueAt = AiTaskPlannerClient.endOfDayVietnam(dueLocal);

            List<PlannedAssignee> assignees = new ArrayList<>();
            Set<UUID> seenCases = new LinkedHashSet<>();
            for (String token : raw.assigneeTokens()) {
                var slot = sanitized.byToken().get(token);
                if (slot != null && seenCases.add(slot.caseId())) {
                    assignees.add(new PlannedAssignee(slot.caseId(), slot.displayLabel()));
                }
            }
            if (assignees.isEmpty() && !sanitized.slots().isEmpty()) {
                var fallbackSlot = sanitized.slots().get((seq - 1) % sanitized.slots().size());
                assignees.add(new PlannedAssignee(fallbackSlot.caseId(), fallbackSlot.displayLabel()));
            }
            if (assignees.size() == 1) {
                UUID only = assignees.getFirst().caseId();
                int count = batchAssignedCount.merge(only, 1, Integer::sum);
                if (count >= 3 && sanitized.slots().size() > 1) {
                    warnings.add(assignees.getFirst().displayLabel() + " đang được gợi ý " + count + " việc trong đợt này — cân nhắc san bớt nếu cần.");
                }
            }

            TaskPriority priority = switch (raw.priority()) {
                case "HIGH" -> TaskPriority.HIGH;
                case "LOW" -> TaskPriority.LOW;
                default -> TaskPriority.NORMAL;
            };
            String cleanTitle = TaskPlanAnonymizer.detokenizeText(raw.title(), sanitized.byToken());
            String cleanDesc = TaskPlanAnonymizer.detokenizeText(raw.description(), sanitized.byToken());
            String cleanReason = TaskPlanAnonymizer.detokenizeText(raw.reason(), sanitized.byToken());
            drafts.add(new DraftTask("draft-" + (seq++), cleanTitle, cleanDesc, priority, dueAt, assignees, cleanReason, warnings));
        }

        return new PlanResponse(groupId, generated.mode(), generated.modelUsed(), ctx.canCommit(),
            sanitized.privacySummary(), generated.note(), termEnd, ctx.memberOptions(), drafts);
    }

    @Transactional
    public CommitResponse commit(Authentication auth, UUID groupId, String idempotencyKey, CommitRequest request) {
        if (idempotencyKey == null || idempotencyKey.trim().length() < 8) {
            throw new OperationFailure(400, "INVALID_IDEMPOTENCY_KEY", "Thiếu mã chống trùng lặp Idempotency-Key.", null);
        }
        if (request == null || request.tasks() == null || request.tasks().isEmpty() || request.tasks().size() > 30) {
            throw new OperationFailure(400, "INVALID_BATCH", "Danh sách xác nhận cần từ 1 đến 30 nhiệm vụ.", null);
        }
        List<CreateTask> inputs = new ArrayList<>();
        for (int i = 0; i < request.tasks().size(); i++) {
            var item = request.tasks().get(i);
            CreateTask input = new CreateTask(
                groupId,
                item.title(),
                item.description(),
                item.dueAt(),
                item.priority() == null ? TaskPriority.NORMAL : item.priority(),
                item.caseIds(),
                item.lateAllowed() == null ? true : item.lateAllowed()
            );
            inputs.add(input);
        }
        var created=runtime.createTaskBatch(auth,idempotencyKey.trim(),groupId,List.copyOf(inputs)).tasks();
        return new CommitResponse(groupId, created.size(), created);
    }

    @Transactional
    public GroupProgressResponse progress(Authentication auth, UUID groupId) {
        authorizeGroupAccess(auth, groupId);
        var roster = runtime.groupRoster(auth, groupId);
        Map<UUID, int[]> loads = loadCaseWorkloads(groupId);
        Map<UUID, String> labelByCase = new HashMap<>();
        int total = 0, n = 0, ip = 0, sub = 0, rev = 0, comp = 0, overdue = 0;
        List<StudentProgress> students = new ArrayList<>();
        int idx = 1;
        for (var m : roster.members()) {
            String display = m.studentName() != null && !m.studentName().isBlank()
                ? m.studentName().trim()
                : (m.studentCode() != null && !m.studentCode().isBlank() ? m.studentCode().trim() : "Sinh viên " + idx);
            labelByCase.put(m.caseId(), display);
            int[] w = loads.getOrDefault(m.caseId(), new int[6]);
            n += w[0]; ip += w[1]; sub += w[2]; rev += w[3]; comp += w[4]; overdue += w[5];
            total += w[0] + w[1] + w[2] + w[3] + w[4];
            students.add(new StudentProgress(m.caseId(), display, w[0] + w[1], w[2], w[3], w[4], w[5]));
            idx++;
        }

        List<TaskAlert> dueAlerts = new ArrayList<>();
        List<PendingReview> pendingReviews = new ArrayList<>();
        Instant now = Instant.now();
        Instant soonCutoff = now.plus(Duration.ofHours(48));
        var taskRows = jdbc.queryForList("""
            SELECT t.id AS task_id, t.title, t.due_at, a.case_id, a.state
            FROM internship_task_assignments a
            JOIN internship_tasks t ON t.id = a.task_id
            WHERE t.group_id = ?
            ORDER BY t.due_at ASC, t.id ASC
            """, groupId.toString());
        for (var r : taskRows) {
            UUID taskId = UUID.fromString(r.get("task_id").toString());
            UUID caseId = UUID.fromString(r.get("case_id").toString());
            String title = r.get("title").toString();
            String state = r.get("state").toString();
            Object dueObj = r.get("due_at");
            Instant dueAt = dueObj instanceof LocalDateTime ldt ? ldt.toInstant(ZoneOffset.UTC)
                : dueObj instanceof java.sql.Timestamp ts ? ts.toInstant() : now;
            String assignee = labelByCase.getOrDefault(caseId, "Sinh viên");
            if ("SUBMITTED".equals(state)) {
                pendingReviews.add(new PendingReview(taskId, title, dueAt, assignee));
            } else if (!"COMPLETED".equals(state) && !dueAt.isAfter(soonCutoff)) {
                dueAlerts.add(new TaskAlert(taskId, title, dueAt, assignee, state, dueAt.isBefore(now)));
            }
        }

        StringBuilder summary = new StringBuilder();
        summary.append("Tổng quan tiến độ nhóm (").append(roster.members().size()).append(" sinh viên, ")
            .append(total).append(" lượt giao việc): ")
            .append(comp).append(" hoàn thành, ")
            .append(sub).append(" chờ Mentor nhận xét, ")
            .append(ip).append(" đang làm, ")
            .append(n).append(" chưa bắt đầu, ")
            .append(rev).append(" cần sửa");
        if (overdue > 0) {
            summary.append(" — lưu ý có ").append(overdue).append(" lượt đang quá hạn.");
        } else {
            summary.append(" — chưa có nhiệm vụ quá hạn.");
        }

        String reminderDraft;
        if (dueAlerts.isEmpty()) {
            reminderDraft = "Cập nhật tiến độ nhóm: hiện chưa có nhiệm vụ nào quá hạn hoặc sắp đến hạn trong 48 giờ tới. Các bạn tiếp tục giữ nhịp độ tốt nhé!";
        } else {
            StringBuilder rem = new StringBuilder("Nhắc hạn nhiệm vụ nhóm (cần hoàn thiện và nộp bài đúng tiến độ):\n");
            var fmt = java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
            int limit = Math.min(dueAlerts.size(), 10);
            for (int i = 0; i < limit; i++) {
                var a = dueAlerts.get(i);
                rem.append(i + 1).append(". ").append(a.title())
                    .append(" — ").append(a.assigneeLabel())
                    .append(" (").append(a.overdue() ? "Quá hạn: " : "Sắp hạn: ").append(fmt.format(a.dueAt())).append(")\n");
            }
            if (dueAlerts.size() > limit) {
                rem.append("… và ").append(dueAlerts.size() - limit).append(" lượt khác trên Bảng công việc.");
            }
            reminderDraft = rem.toString().trim();
        }

        return new GroupProgressResponse(groupId, total, n, ip, sub, rev, comp, overdue,
            summary.toString(), reminderDraft, students, dueAlerts, pendingReviews);
    }

    private record ScopeInfo(String assignmentKind, UUID enterpriseOrgId, UUID schoolOrgId, UUID termId) {}

    private ScopeInfo authorizeGroupAccess(Authentication auth, UUID groupId) {
        var selected = authority.selected(auth);
        var rows = jdbc.queryForList("""
            SELECT c.enterprise_org_id, c.school_org_id, c.term_id
            FROM internship_groups g
            JOIN internship_cohorts c ON c.id = g.cohort_id
            WHERE g.id = ?
            """, groupId.toString());
        if (rows.isEmpty()) throw new WorkspaceRuleException(NOT_FOUND);
        var row = rows.getFirst();
        UUID enterpriseId = UUID.fromString(row.get("enterprise_org_id").toString());
        UUID schoolId = UUID.fromString(row.get("school_org_id").toString());
        UUID termId = UUID.fromString(row.get("term_id").toString());
        WorkspaceScope scope = new WorkspaceScope(enterpriseId, schoolId, termId);
        if (!authority.canReadScope(auth, scope, groupId)) {
            throw new WorkspaceRuleException(DENIED);
        }
        return new ScopeInfo(selected.kind(), enterpriseId, schoolId, termId);
    }

    /** Returns map caseId -> [NEW, IN_PROGRESS, SUBMITTED, REVISION_REQUIRED, COMPLETED, OVERDUE, WEIGHTED_OPEN_LOAD]. */
    private Map<UUID, int[]> loadCaseWorkloads(UUID groupId) {
        Map<UUID, int[]> map = new HashMap<>();
        var rows = jdbc.queryForList("""
            SELECT a.case_id, a.state, t.due_at, t.priority
            FROM internship_task_assignments a
            JOIN internship_tasks t ON t.id = a.task_id
            WHERE t.group_id = ?
            """, groupId.toString());
        Instant now = Instant.now();
        for (var r : rows) {
            UUID caseId = UUID.fromString(r.get("case_id").toString());
            int[] w = map.computeIfAbsent(caseId, k -> new int[7]);
            String state = r.get("state").toString();
            String priority = r.get("priority") == null ? "NORMAL" : r.get("priority").toString();
            switch (state) {
                case "NEW" -> w[0]++;
                case "IN_PROGRESS" -> w[1]++;
                case "SUBMITTED" -> w[2]++;
                case "REVISION_REQUIRED" -> w[3]++;
                case "COMPLETED" -> w[4]++;
            }
            boolean open = Set.of("NEW", "IN_PROGRESS", "REVISION_REQUIRED").contains(state);
            if (open) {
                w[6] += AiTaskPlannerClient.priorityWeight(priority);
                if ("REVISION_REQUIRED".equals(state)) {
                    w[6] += 1;
                }
            }
            Object dueObj = r.get("due_at");
            Instant dueAt = dueObj instanceof LocalDateTime ldt ? ldt.toInstant(ZoneOffset.UTC)
                : dueObj instanceof java.sql.Timestamp ts ? ts.toInstant() : null;
            if (dueAt != null && dueAt.isBefore(now) && !Set.of("SUBMITTED", "COMPLETED").contains(state)) {
                w[5]++;
                w[6] += 2;
            }
        }
        return map;
    }

    private static LocalDate parseIsoDate(String value, LocalDate fallback) {
        if (value == null || value.isBlank()) return fallback;
        try {
            return LocalDate.parse(value.length() >= 10 ? value.substring(0, 10) : value);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    /** Guard against LLM defaulting to stale past years (e.g. 2024/2025) when prompt only gave dd/MM. */
    private static LocalDate normalizeYearIfStale(LocalDate date, LocalDate today) {
        if (date.getYear() >= today.getYear()) return date;
        try {
            LocalDate shifted = date.withYear(today.getYear());
            if (shifted.isBefore(today.minusDays(7))) {
                shifted = shifted.plusYears(1);
            }
            return shifted;
        } catch (Exception ignored) {
            return date;
        }
    }
}
