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
    public record PlanRequest(String rawText, String strategy, Instant defaultDueAt, List<UUID> caseIds,
                              LocalDate phaseStart, LocalDate phaseEnd,String expectedContextVersion) {
        public PlanRequest(String rawText,String strategy,Instant defaultDueAt) { this(rawText,strategy,defaultDueAt,null,null,null,null); }
    }

    public record PlannedAssignee(UUID caseId, String displayLabel) {}

    public record DraftTask(
        String draftId,
        String title,
        String description,
        TaskPriority priority,
        Instant dueAt,
        List<PlannedAssignee> assignees,
        String reason,
        List<String> warnings, List<String> checklist, List<String> dependencies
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
        List<DraftTask> tasks, String contextVersion
    ) {}

    public record CommitItem(String title, String description, Instant dueAt, TaskPriority priority,
                             List<UUID> caseIds, Boolean lateAllowed) {}

    public record CommitRequest(List<CommitItem> tasks,LocalDate phaseStart,LocalDate phaseEnd,String expectedContextVersion,List<UUID> planningCaseIds) {
        public CommitRequest(List<CommitItem> tasks) {this(tasks,null,null,null,null);}
        public CommitRequest(List<CommitItem> tasks,LocalDate phaseStart,LocalDate phaseEnd) {this(tasks,phaseStart,phaseEnd,null,null);}
    }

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

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    @org.springframework.beans.factory.annotation.Qualifier("onboardingClock")
    private Clock clock = Clock.systemUTC();
    private final JdbcTemplate jdbc;
    private final WorkspaceRuntime runtime;
    private final WorkspaceAuthority authority;
    private final AuthorizationPolicy core;
    private final TermReferencePort terms;
    private final AiTaskPlannerClient client;
    private final TransactionTemplate tx;
    @org.springframework.beans.factory.annotation.Autowired private vn.utbridora.auth.contracts.placement.PlacementReadPort placements;
    @org.springframework.beans.factory.annotation.Autowired private CaseRuntime caseOwner;
    @org.springframework.beans.factory.annotation.Autowired private AiReviewDraftAccess reviews;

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
        Preparation preparation = request.caseIds()!=null || request.phaseStart()!=null || request.phaseEnd()!=null
            ? tx.execute(s -> preparation(auth,groupId,request.caseIds())) : null;
        checkStamp(preparation,request.expectedContextVersion());
        if (request.phaseStart()!=null || request.phaseEnd()!=null) TaskRoadmap.phase(preparation.window(),request.phaseStart(),request.phaseEnd());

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
                if (preparation!=null && !preparation.caseIds().contains(m.caseId())) continue;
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
        LocalDate defaultDue = request.phaseEnd()!=null ? request.phaseEnd() : request.defaultDueAt() != null
            ? request.defaultDueAt().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate()
            : today.plusDays(7);
        if (termEnd != null && defaultDue.isAfter(termEnd) && !termEnd.isBefore(today)) {
            defaultDue = termEnd;
        }

        var privacyCandidates=ctx.candidates();
        if(preparation!=null) {
            var selected=new HashMap<UUID,TaskPlanAnonymizer.Candidate>();for(var c:ctx.candidates())selected.put(c.caseId(),c);
            privacyCandidates=tx.execute(s->runtime.groupRoster(auth,groupId)).members().stream().map(m->selected.getOrDefault(m.caseId(),
                new TaskPlanAnonymizer.Candidate(m.caseId(),m.studentName(),m.studentName(),m.studentCode(),0,0,0))).toList();
        }
        var sanitized = TaskPlanAnonymizer.restrict(TaskPlanAnonymizer.sanitize(request.rawText(), privacyCandidates),
            ctx.candidates().stream().map(TaskPlanAnonymizer.Candidate::caseId).collect(java.util.stream.Collectors.toSet()));
        String strategy = request.strategy() == null || request.strategy().isBlank() ? "BALANCED" : request.strategy().trim();
        Runnable reauthorize = () -> tx.execute(status -> {
            if (preparation!=null && !preparation.equals(preparation(auth,groupId,request.caseIds()))) throw new WorkspaceRuleException(VERSION_CONFLICT);
            if (!ctx.scopeInfo().equals(authorizeGroupAccess(auth, groupId))) throw new WorkspaceRuleException(DENIED);
            var current = runtime.groupRoster(auth, groupId).members().stream().map(m -> m.caseId()).collect(java.util.stream.Collectors.toSet());
            var original = ctx.candidates().stream().map(TaskPlanAnonymizer.Candidate::caseId).collect(java.util.stream.Collectors.toSet());
            if (preparation!=null) current.retainAll(preparation.caseIds());
            if (!current.equals(original)) throw new OperationFailure(409, "AI_CONTEXT_CHANGED", "Nhóm đã thay đổi. Vui lòng tạo gợi ý mới.", null);
            return null;
        });
        var generated = client.generate(actor(auth), groupId.toString(), sanitized, strategy, today, termEnd, defaultDue, reauthorize, request.phaseStart());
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
            drafts.add(new DraftTask("draft-" + (seq++), cleanTitle, cleanDesc, priority, dueAt, assignees, cleanReason, warnings, raw.checklist(),raw.dependencies()));
        }

        return new PlanResponse(groupId, generated.mode(), generated.modelUsed(), ctx.canCommit(),
            sanitized.privacySummary(), generated.note(), termEnd, ctx.memberOptions(), drafts, preparation==null?null:stamp(preparation));
    }

    private record Preparation(String assignment,long version,ScopeInfo scope,List<UUID> caseIds,
                               TaskRoadmap.Window window,Map<UUID,String> versions) {}

    private static String stamp(Preparation p) {
        try{return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(p.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));}
        catch(java.security.NoSuchAlgorithmException unavailable){throw new IllegalStateException(unavailable);}
    }
    private static void checkStamp(Preparation p,String expected) {
        if(expected!=null && (p==null || !stamp(p).equals(expected)))throw new WorkspaceRuleException(VERSION_CONFLICT);
    }

    /** Short guard transaction only. The provider call is outside all guard transactions. */
    private Preparation preparation(Authentication auth,UUID groupId,List<UUID> requested) {
        return preparation(auth,groupId,requested,null);
    }
    private Preparation preparation(Authentication auth,UUID groupId,List<UUID> requested,Set<UUID> visibleSnapshot) {
        var scopeInfo=authorizeGroupAccess(auth,groupId);
        var assignment=authority.selected(auth);
        if (!"MENTOR".equals(assignment.kind()) || !core.holdOrganization(auth,scopeInfo.enterpriseOrgId().toString(),Role.ENTERPRISE,"internship:enterprise:task_write")) throw new WorkspaceRuleException(DENIED);
        var scope=new WorkspaceScope(scopeInfo.enterpriseOrgId(),scopeInfo.schoolOrgId(),scopeInfo.termId());
        var term=terms.findById(scopeInfo.termId().toString()).orElseThrow(()->new WorkspaceRuleException(NOT_FOUND));
        if (term.status()!=TermReferencePort.Status.ACTIVE || !term.schoolOrgId().equals(scope.schoolOrgId().toString()) || term.startDate()==null || term.endDate()==null || term.endDate().isBefore(LocalDate.now(clock.withZone(TaskRoadmap.ZONE)))) throw new WorkspaceRuleException(STATE_CONFLICT);
        var visible=visibleSnapshot==null?runtime.groupRoster(auth,groupId).members().stream().map(m->m.caseId()).toList():new ArrayList<>(visibleSnapshot);
        if(requested!=null && requested.stream().anyMatch(Objects::isNull))throw new IllegalArgumentException("Danh sách sinh viên không hợp lệ.");
        var ids=requested==null?visible:List.copyOf(requested);
        if(ids.isEmpty() || ids.size()>1000 || new HashSet<>(ids).size()!=ids.size() || !visible.containsAll(ids)) throw new WorkspaceRuleException(SCOPE_MISMATCH);
        LocalDate from=term.startDate(),until=term.endDate();
        var versions=new TreeMap<UUID,String>();
        for (UUID id:ids) {
            authority.requireMentor(auth,scope,groupId,id);
            var c=caseOwner.read(id);
            var p=placements.readCurrentForGuard(c.placementId().toString()).orElseThrow(()->new WorkspaceRuleException(UNAVAILABLE));
            if(!c.schoolOrgId().equals(scope.schoolOrgId()) || !c.enterpriseOrgId().equals(scope.enterpriseOrgId()) || !c.termId().equals(scope.termId())
                || !p.studentUserId().equals(c.studentUserId().toString()) || !p.schoolOrgId().equals(scope.schoolOrgId().toString())
                || !p.enterpriseOrgId().equals(scope.enterpriseOrgId().toString()) || !p.termId().equals(scope.termId().toString())) throw new WorkspaceRuleException(SCOPE_MISMATCH);
            if(!InternshipActivityPolicy.hasRequiredStateAndStartTime(c.state(),p.state(),p.effectiveAt(),clock.instant()) || p.approvedAt()==null || p.approvedAt().isAfter(clock.instant()) || p.startDate()==null || p.endDate()==null) throw new WorkspaceRuleException(STATE_CONFLICT);
            if(p.startDate().isAfter(from))from=p.startDate();
            if(p.endDate().isBefore(until))until=p.endDate();
            versions.put(id,c.version()+":"+p.version()+":"+term.version());
        }
        if(until.isBefore(from)) throw new WorkspaceRuleException(STATE_CONFLICT);
        return new Preparation(assignment.id(),assignment.version(),scopeInfo,List.copyOf(ids),new TaskRoadmap.Window(from,until),Map.copyOf(versions));
    }

    public TaskRoadmap.Context roadmapContext(Authentication auth,UUID groupId) {
        return tx.execute(s->{
            var scope=authorizeGroupAccess(auth,groupId);var grant=authority.selected(auth);
            if(!grant.kind().equals("MENTOR") || !core.hasOrganization(auth,scope.enterpriseOrgId().toString(),Role.ENTERPRISE,"internship:enterprise:task_write"))throw new WorkspaceRuleException(DENIED);
            var loads=loadCaseWorkloads(groupId);var windows=new TreeMap<UUID,TaskRoadmap.Window>();var warnings=new ArrayList<String>();
            var members=new ArrayList<GroupMemberOption>();
            var roster=runtime.groupRoster(auth,groupId).members();
            var visible=roster.stream().map(m->m.caseId()).collect(java.util.stream.Collectors.toSet());
            for(var m:roster) {
                try { windows.put(m.caseId(),preparation(auth,groupId,List.of(m.caseId()),visible).window()); }
                catch(WorkspaceRuleException invalid) {warnings.add("Một hồ sơ không đủ điều kiện hiện hành đã được loại khỏi tập đề xuất. Kiểm tra hồ sơ chuẩn nếu cần.");continue;}
                int[] w=loads.getOrDefault(m.caseId(),new int[7]);
                members.add(new GroupMemberOption(m.caseId(),m.studentName()==null?"Sinh viên":m.studentName(),w[0]+w[1]+w[3],w[3],w[5],w[6]));
            }
            if(windows.isEmpty())throw new WorkspaceRuleException(STATE_CONFLICT);
            var from=windows.values().stream().map(TaskRoadmap.Window::startDate).max(LocalDate::compareTo).orElseThrow();
            var until=windows.values().stream().map(TaskRoadmap.Window::endDate).min(LocalDate::compareTo).orElseThrow();
            if(!scope.equals(authorizeGroupAccess(auth,groupId)) || !grant.equals(authority.selected(auth)))throw new WorkspaceRuleException(DENIED);
            return new TaskRoadmap.Context(groupId,new TaskRoadmap.Window(from,until),List.copyOf(members),Map.copyOf(windows),List.copyOf(warnings));
        });
    }

    public Map<String,UUID> validatePlanning(Authentication auth,UUID groupId,PlanRequest request) {
        return tx.execute(s->{
            authorizeGroupAccess(auth,groupId);
            if(request.caseIds()!=null || request.phaseStart()!=null || request.phaseEnd()!=null) {
                var p=preparation(auth,groupId,request.caseIds());
                checkStamp(p,request.expectedContextVersion());
                if(request.phaseStart()!=null || request.phaseEnd()!=null)TaskRoadmap.phase(p.window(),request.phaseStart(),request.phaseEnd());
            }
            return Map.of("groupId",groupId);
        });
    }

    public TaskRoadmap.Response roadmap(Authentication auth,UUID groupId,TaskRoadmap.Request request) {
        if(request==null || request.goal()==null || request.goal().isBlank() || request.project()==null || request.project().isBlank()
                || request.goal().length()>1000 || request.project().length()>4000 || request.skills()!=null && request.skills().length()>500) throw new IllegalArgumentException("Bổ sung mục tiêu và mô tả dự án trong giới hạn cho phép.");
        var p=tx.execute(s->preparation(auth,groupId,request.caseIds()));
        var window=TaskRoadmap.window(request.startDate(),request.weeks(),p.window());
        var roster=tx.execute(s->runtime.groupRoster(auth,groupId));
        var candidates=roster.members().stream().map(m->new TaskPlanAnonymizer.Candidate(m.caseId(),m.studentName(),m.studentName(),m.studentCode(),0,0,0)).toList();
        var sanitized=TaskPlanAnonymizer.sanitize(request.goal()+"\n"+request.project()+"\n"+Objects.toString(request.skills(),""),candidates);
        Runnable guard=()->tx.execute(s->{if(!p.equals(preparation(auth,groupId,request.caseIds())))throw new WorkspaceRuleException(VERSION_CONFLICT);return null;});
        guard.run();
        var response=client.roadmap(actor(auth),groupId.toString(),groupId,sanitized,request.weeks(),window,guard);
        guard.run();
        return new TaskRoadmap.Response(response.groupId(),response.mode(),response.modelUsed(),response.notice(),response.window(),response.framework(),stamp(p));
    }

    public record NextAction(String key,String label,String reason,List<String> missing,boolean allowed,
                             UUID taskId,UUID assignmentId,UUID submissionId,String version) {}
    public record NextActions(String source,UUID groupId,List<NextAction> actions,String coverage) {}

    /** Rules over current canonical reads only; never invokes client, ledger or a business command. */
    public NextActions nextActions(Authentication auth,UUID groupId) {
        return tx.execute(s->{
            var scope=authorizeGroupAccess(auth,groupId);var selected=authority.selected(auth);
            if(!selected.kind().equals("MENTOR"))throw new WorkspaceRuleException(DENIED);
            boolean write=core.hasOrganization(auth,scope.enterpriseOrgId().toString(),Role.ENTERPRISE,"internship:enterprise:task_write");
            var page=runtime.tasks(auth,groupId,null,null,null,null,0,20);
            var actions=new ArrayList<NextAction>();
            if(page.content().isEmpty())actions.add(new NextAction("PREPARE","Chuẩn bị nhiệm vụ","Chưa có nhiệm vụ trong tập dữ liệu được phép.",
                write?List.of():List.of("Cần quyền giao nhiệm vụ"),write,null,null,null,selected.id()+":"+selected.version()));
            for(var task:page.content()) {
                actions.add(new NextAction("TASK:"+task.taskId(),"Xem nhiệm vụ đã giao", "Nhiệm vụ đã lưu; mở đúng nhiệm vụ trong nhóm hiện tại.",List.of(),true,
                    task.taskId(),null,null,selected.id()+":"+selected.version()+":"+task.version()));
                for(var a:task.assignments()) if(a.state()==AssignmentState.SUBMITTED && a.currentSubmissionId()!=null) {
                    boolean allowed=true;
                    try { reviews.submission(auth,a.currentSubmissionId()); }
                    catch(WorkspaceRuleException | OperationFailure denied){allowed=false;}
                    actions.add(new NextAction("REVIEW:"+a.assignmentId(),"Xem bài nộp chờ nhận xét","Có bản nộp hiện hành cần người có quyền kiểm tra.",
                        allowed?List.of():List.of("Quyền, bản nộp hoặc nguồn thực tập cần cập nhật"),allowed,task.taskId(),a.assignmentId(),allowed?a.currentSubmissionId():null,
                        selected.id()+":"+selected.version()+":"+task.version()+":"+a.version()+":"+a.currentSubmissionId()));
                }
            }
            return new NextActions("java",groupId,List.copyOf(actions),"Chỉ nhóm và hồ sơ được phép; tối đa 20 nhiệm vụ trong trang đầu, không phải thống kê toàn hệ thống.");
        });
    }

    public NextAction resolveNext(Authentication auth,UUID groupId,String key,String version) {
        return nextActions(auth,groupId).actions().stream().filter(a->a.key().equals(key) && a.allowed() && a.version().equals(version))
            .findFirst().orElseThrow(()->new OperationFailure(409,"AI_CONTEXT_CHANGED","Quyền hoặc dữ liệu đã đổi. Hãy cập nhật gợi ý.",null));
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
        if(request.phaseStart()!=null || request.phaseEnd()!=null) {
            var ids=request.tasks().stream().flatMap(t->t.caseIds().stream()).distinct().toList();
            var p=preparation(auth,groupId,ids);
            if(request.expectedContextVersion()!=null) {
                if(request.planningCaseIds()==null || !request.planningCaseIds().containsAll(ids))throw new IllegalArgumentException("Thiếu phạm vi lộ trình đã kiểm chứng.");
                checkStamp(preparation(auth,groupId,request.planningCaseIds()),request.expectedContextVersion());
            }
            // Commit may contain only a subset of the roadmap's recipients. Canonical current per-case guards
            // remain mandatory; the phase/window is independently checked for those actual recipients.
            TaskRoadmap.phase(p.window(),request.phaseStart(),request.phaseEnd());
            for(var item:request.tasks()) {
                if(item.dueAt()==null)throw new IllegalArgumentException("Thiếu hạn hoàn thành.");
                LocalDate date=item.dueAt().atZone(TaskRoadmap.ZONE).toLocalDate();
                if(date.isBefore(request.phaseStart())||date.isAfter(request.phaseEnd()))throw new IllegalArgumentException("Hạn nhiệm vụ phải nằm trong giai đoạn đã chọn.");
            }
        }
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
        Instant now = clock.instant();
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
        Instant now = clock.instant();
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
