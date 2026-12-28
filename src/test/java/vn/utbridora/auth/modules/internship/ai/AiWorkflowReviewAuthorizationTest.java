package vn.utbridora.auth.modules.internship.ai;

import java.net.http.*;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Stream;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.api.SubmissionDtos.*;
import vn.utbridora.auth.modules.internship.api.ReportDtos.ReportReview;
import vn.utbridora.auth.modules.internship.application.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Synthetic, no database or HTTP server. Both resources belong to Case B in the same group
 * as Case A, while the selected Mentor grant is explicitly limited to Case A. */
class AiWorkflowReviewAuthorizationTest {
    private static final UUID CASE_A = id(1), CASE_B = id(2), GROUP = id(3), SCHOOL = id(4),
            ENTERPRISE = id(5), TERM = id(6), MENTOR = id(7), SUBMISSION = id(8), REPORT = id(9),
            STUDENT = id(12), PLACEMENT = id(13), ASSIGNMENT = id(14), TASK = id(15), COHORT = id(16);
    private final Authentication mentor = new TestingAuthenticationToken(
            new AppPrincipal(MENTOR.toString(), "mentor@synthetic.test", null, 1, List.of()), null, "ROLE_ENTERPRISE");
    private final WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
    private final FakeTransactions manager = new FakeTransactions();
    private final AuthorizationPolicy core = mock(AuthorizationPolicy.class);
    private final WorkspaceRuntime workspace = mock(WorkspaceRuntime.class);
    private final CaseRuntime caseOwner = mock(CaseRuntime.class);
    private final PlacementReadPort placements = mock(PlacementReadPort.class);
    private final HttpClient model = mock(HttpClient.class);
    private UUID resourceCase = CASE_B, selectedCase = CASE_A, selectedGroup = GROUP;
    private UUID selectedEnterprise = ENTERPRISE, selectedSchool = SCHOOL, selectedTerm = TERM;
    private String selectedKind = "MENTOR", taskState = "SUBMITTED", reportState = "SUBMITTED";
    private String caseState = "IN_PROGRESS", placementState = "ACTIVE";
    private boolean revoked, identityCurrent = true, taskPermission = true, taskReadable = true;
    private boolean groupCurrent = true, sourceMatches = true, approved = true, started = true, missing, reviewed;
    private UUID currentSubmission = SUBMISSION;
    private long assignmentVersion = 3, reportVersion = 2;
    private int currentRevision = 1;
    private Runnable onResourceLock = () -> {};
    private boolean detailKindIsReport;
    private int detailReads;
    private int writes;
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class, invocation -> {
        String method = invocation.getMethod().getName();
        if (method.equals("queryForList")) {
            String sql = invocation.getArgument(0);
            if (sql.contains("s.note") || sql.contains("rev.completed_work")) { detailReads++; detailKindIsReport = sql.contains("rev.completed_work"); }
            if (missing) return List.of();
            if (sql.contains("FOR UPDATE")) onResourceLock.run();
            return List.of(row(sql));
        }
        if (method.equals("queryForObject")) return reviewed;
        if (Set.of("update", "batchUpdate", "execute").contains(method)) {
            writes++;
            throw new AssertionError("AI draft must not mutate business data");
        }
        return RETURNS_DEFAULTS.answer(invocation);
    });
    private AiWorkflowAssistService service;

    @BeforeEach @SuppressWarnings("unchecked") void setUp() throws Exception {
        when(core.isSelf(mentor, MENTOR.toString())).thenAnswer(call -> identityCurrent);
        when(core.holdOrganization(eq(mentor), anyString(), eq(Role.ENTERPRISE), anyString()))
                .thenAnswer(call -> identityCurrent && taskPermission);
        when(authority.selected(mentor)).thenAnswer(call -> {
            if (revoked) throw new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED);
            return new WorkspaceAuthority.Assignment(id(10).toString(), selectedKind, MENTOR.toString(),
                    new WorkspaceAuthority.Scope(selectedSchool.toString(), selectedEnterprise.toString(), selectedTerm.toString(),
                            selectedGroup.toString(), selectedCase == null ? null : selectedCase.toString()),
                    true, Instant.now().minusSeconds(3600), Instant.now().plusSeconds(3600), 1, id(11).toString(), "SYNTHETIC");
        });
        when(authority.canReadTaskGroup(eq(mentor), any(), any(), any())).thenAnswer(call -> taskReadable);
        doAnswer(call -> { if (!groupCurrent) throw new WorkspaceRuleException(WorkspaceRuleException.Kind.SCOPE_MISMATCH); return null; })
                .when(authority).requireMentor(eq(mentor), any(), any(), any());
        when(caseOwner.read(any())).thenAnswer(call -> caseRef(call.getArgument(0)));
        when(caseOwner.holdForReport(any(), anyLong())).thenAnswer(call -> caseRef(call.getArgument(0)));
        when(placements.readCurrentForGuard(PLACEMENT.toString())).thenAnswer(call -> Optional.of(source()));
        var response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("{\"message\":{\"content\":\"{\\\"suggestedVerdict\\\":\\\"ACCEPT\\\",\\\"comment\\\":\\\"Synthetic model response\\\"}\"}}");
        when(model.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(response);
        var access = new AiReviewDraftAccess(manager, jdbc, core, authority, workspace, caseOwner, placements);
        var environment = vn.utbridora.auth.ai.AiTestConnections.environment()
            .withProperty("app.ai.task-planner.provider", "ollama")
            .withProperty("app.ai.connection.ollama-enabled", "true")
            .withProperty("app.ai.connection.ollama-measured-ms", "1000");
        var connection = vn.utbridora.auth.ai.AiTestConnections.create(environment, (request, maxBytes) -> {
            var fake = model.send(request, HttpResponse.BodyHandlers.ofString());
            // The legacy fake covers both operations; weekly reports intentionally have no verdict.
            String body = fake.body();
            if (detailKindIsReport) body = body.replace("\\\"suggestedVerdict\\\":\\\"ACCEPT\\\",", "");
            return new vn.utbridora.auth.ai.AiConnection.WireResponse(fake.statusCode(), body);
        });
        service = new AiWorkflowAssistService(jdbc, access, connection, org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
    }

    @Test void submissionForAnotherCaseInTheSameGroupDoesNotReadContentOrCallAi() {
        deniedWithoutEffects(() -> service.submissionReviewDraft(mentor, SUBMISSION, null));
    }

    @Test void reportForAnotherCaseInTheSameGroupDoesNotReadContentOrCallAi() {
        deniedWithoutEffects(() -> service.weeklyReportReviewDraft(mentor, REPORT));
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void currentSubmittedVersionForTheAssignedCaseCanUseTheFakeModel(String kind) throws Exception {
        resourceCase = CASE_A;
        assertEquals("ollama", draft(kind).mode());
        assertEquals(2, detailReads); assertEquals(0, writes); // Initial guard plus post-provider context/permission guard.
        verify(model).send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        verify(core, atLeastOnce()).holdOrganization(mentor, ENTERPRISE.toString(), Role.ENTERPRISE, "internship:enterprise:task_write");
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void groupWideMentorCanReviewBothCasesWithoutInventingACaseRestriction(String kind) {
        selectedCase = null;
        assertEquals("ollama", draft(kind).mode()); assertEquals(2, detailReads); assertEquals(0, writes);
    }

    static Stream<Arguments> deniedScenarios() {
        return Stream.of("submission","report").flatMap(kind -> Stream.of("revoked","expired","parent-revoked","wrong-user",
                "security-version","membership-revoked","missing-task-write","wrong-org","wrong-school","wrong-term","HR","ADMIN")
                .map(fault -> Arguments.of(kind,fault)));
    }

    @ParameterizedTest @MethodSource("deniedScenarios")
    void currentIdentityPermissionAndAssignmentFailuresNeverReachContentOrModel(String kind, String fault) {
        resourceCase = CASE_A;
        switch (fault) {
            // WorkspaceAuthority.selected is the existing owner of current grant/parent/expiry/actor validation.
            case "revoked", "expired", "parent-revoked", "wrong-user" -> revoked = true;
            case "security-version" -> identityCurrent = false;
            case "membership-revoked", "missing-task-write" -> taskPermission = false;
            case "wrong-org" -> selectedEnterprise = id(100);
            case "wrong-school" -> selectedSchool = id(101);
            case "wrong-term" -> selectedTerm = id(102);
            case "HR", "ADMIN" -> selectedKind = fault;
            default -> fail("Unknown fault");
        }
        deniedWithoutEffects(() -> draft(kind));
    }

    @ParameterizedTest @EnumSource(value=AssignmentState.class, names="SUBMITTED", mode=EnumSource.Mode.EXCLUDE)
    void taskAssignmentsOutsideSubmittedStateCannotGenerateAReview(AssignmentState state) {
        resourceCase = CASE_A; taskState = state.name();
        deniedWithoutEffects(() -> draft("submission"));
    }

    @Test void anOlderSubmissionCannotBeReviewedEvenWhileTheNewOneIsSubmitted() {
        resourceCase = CASE_A; currentSubmission = id(200);
        deniedWithoutEffects(() -> draft("submission"));
    }

    @Test void anAlreadyReviewedSubmissionCannotGenerateAnotherReviewDraft() {
        resourceCase = CASE_A; reviewed = true;
        deniedWithoutEffects(() -> draft("submission"));
    }

    @ParameterizedTest @EnumSource(value=WeeklyReport.State.class, names="SUBMITTED", mode=EnumSource.Mode.EXCLUDE)
    void draftAndReviewedReportsCannotGenerateAReview(WeeklyReport.State state) {
        resourceCase = CASE_A; reportState = state.name();
        deniedWithoutEffects(() -> draft("report"));
    }

    @Test void aNewDraftRevisionDoesNotExposeThePreviousSubmittedRevision() {
        resourceCase = CASE_A; currentRevision = 2; reportState = "DRAFT";
        deniedWithoutEffects(() -> draft("report"));
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void groupMoveRevokesTheOldMentorWithoutAValidOwnerHandover(String kind) {
        resourceCase = CASE_A; taskReadable = false; groupCurrent = false;
        deniedWithoutEffects(() -> draft(kind));
    }

    @Test void canonicalTaskHandoverAllowsTheCurrentMentorToReviewAnOriginalGroupTask() {
        resourceCase = CASE_A; selectedGroup = id(300);
        assertEquals("ollama", draft("submission").mode());
        verify(authority, times(4)).canReadTaskGroup(mentor, new WorkspaceScope(ENTERPRISE,SCHOOL,TERM), GROUP, CASE_A);
        assertEquals(2, detailReads); assertEquals(0, writes);
    }

    static Stream<Arguments> inactiveSources() {
        return Stream.of("submission","report").flatMap(kind -> Stream.of("case-closed","placement-cancelled","not-approved","not-started","source-mismatch")
                .map(fault -> Arguments.of(kind,fault)));
    }

    @ParameterizedTest @MethodSource("inactiveSources")
    void sourceAndActivityGuardsRunBeforeContentIsRead(String kind, String fault) {
        resourceCase = CASE_A;
        switch (fault) {
            case "case-closed" -> caseState = "COMPLETED";
            case "placement-cancelled" -> placementState = "CANCELLED";
            case "not-approved" -> approved = false;
            case "not-started" -> started = false;
            case "source-mismatch" -> sourceMatches = false;
            default -> fail("Unknown source fault");
        }
        deniedWithoutEffects(() -> draft(kind));
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void revocationWhileWaitingForTheResourceLockIsRecheckedBeforeReadingContent(String kind) {
        resourceCase = CASE_A; onResourceLock = () -> revoked = true;
        deniedWithoutEffects(() -> draft(kind));
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void aConcurrentVersionChangeCannotGenerateAReviewOfTheEarlierSnapshot(String kind) {
        resourceCase = CASE_A; onResourceLock = () -> { assignmentVersion++; reportVersion++; };
        deniedWithoutEffects(() -> draft(kind));
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void missingResourcesDoNotCallTheModel(String kind) {
        missing = true; deniedWithoutEffects(() -> draft(kind));
    }

    @Test void aRevisionPointerChangeWhileLockingCannotReadTheNewContentUsingOldAuthorization() {
        resourceCase = CASE_A; onResourceLock = () -> currentRevision++;
        deniedWithoutEffects(() -> draft("report"));
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void anonymousCallersCannotReadContentOrReachAi(String kind) {
        var anonymous = new TestingAuthenticationToken("anonymous",null);
        deniedWithoutEffects(() -> {
            if (kind.equals("submission")) service.submissionReviewDraft(anonymous,SUBMISSION,null);
            else service.weeklyReportReviewDraft(anonymous,REPORT);
        });
    }

    @ParameterizedTest @ValueSource(strings={"submission","report"})
    void anExistingReadOnlyOrRepeatableReadTransactionCannotWeakenTheCurrentReadFence(String kind) {
        resourceCase=CASE_A;
        var outer = new TransactionTemplate(manager);
        outer.setReadOnly(true); outer.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        outer.execute(status -> { deniedWithoutEffects(() -> draft(kind)); return null; });
        assertEquals(0,mockingDetails(jdbc).getInvocations().size());
    }

    @Test void submissionConfirmationRechecksRevokedAuthorityAfterASuccessfulAiPreview() {
        resourceCase = CASE_A; var preview = draft("submission"); revoked = true;
        var session = mock(SubmissionPorts.Session.class);
        when(session.submission(SUBMISSION)).thenReturn(new SubmissionDto(SUBMISSION,ASSIGNMENT,1,List.of(),
                "https://example.test/artifact","Synthetic note",Instant.now().minusSeconds(60),false));
        var assignment = new AssignmentDto(ASSIGNMENT,CASE_A,STUDENT,AssignmentState.SUBMITTED,assignmentVersion,SUBMISSION);
        var cohort = new Cohort(COHORT,new WorkspaceScope(ENTERPRISE,SCHOOL,TERM),"SYN","Synthetic cohort",1);
        var group = new InternshipGroup(GROUP,COHORT,"SYN",List.of(),List.of(),1);
        var task = new InternshipTask(new TaskDto(TASK,GROUP,"Synthetic task","Synthetic description",Instant.now().plusSeconds(3600),TaskPriority.NORMAL,false,1L,List.of(assignment)));
        when(session.assignment(ASSIGNMENT)).thenReturn(new SubmissionPorts.AssignmentContext(cohort,group,task,assignment));
        var checks = mock(WorkspacePorts.CaseChecks.class);
        var commands = new SubmissionService(new SubmissionPorts.UnitOfWork() {
            public <T> T execute(Function<SubmissionPorts.Session,T> operation) { return template().execute(status -> operation.apply(session)); }
        },new CoreSubmissionAccess(core,new CoreWorkspaceAccess(core,authority),authority),checks,Clock.systemUTC(),UUID::randomUUID);
        assertThrows(WorkspaceRuleException.class, () -> commands.review(mentor,SUBMISSION,"synthetic-confirm",new ReviewInput(assignmentVersion,ReviewVerdict.ACCEPT,preview.comment())));
        verify(session,never()).appendReview(any(),any(),any()); verify(session,never()).audit(anyString(),any(),any(),any(),anyMap());
        verify(session,never()).idempotent(any(),any(),any(),any()); verifyNoInteractions(checks);
        assertEquals(1, mockingDetails(model).getInvocations().size()); assertEquals(0,writes);
    }

    @Test void reportConfirmationRechecksRevokedAuthorityAfterASuccessfulAiPreview() {
        resourceCase = CASE_A; var preview = draft("report"); revoked = true;
        var session = mock(WeeklyReportPorts.Session.class);
        var report = WeeklyReport.create(REPORT,CASE_A,LocalDate.of(2026,12,14),LocalDate.of(2026,12,1),LocalDate.of(2027,1,31),
                new WeeklyReport.Content("Synthetic work","","Synthetic plan",List.of())).submit(1,Instant.now().minusSeconds(60));
        when(session.find(REPORT)).thenReturn(report);
        var access = new WeeklyReportAccessAdapter(core,authority,workspace);
        var caseAdapter = new WeeklyReportCaseAdapter(caseOwner,placements,caseOwner::holdForReport);
        var audit = mock(WeeklyReportPorts.Audit.class);
        var commands = new WeeklyReportService(new WeeklyReportPorts.UnitOfWork() {
            public <T> T execute(Function<WeeklyReportPorts.Session,T> operation) { return template().execute(status -> operation.apply(session)); }
        },caseAdapter,access,access,null,audit,Clock.systemUTC(),UUID::randomUUID);
        assertThrows(OperationFailure.class, () -> commands.review(mentor,REPORT,new ReportReview(report.version(),preview.comment())));
        verify(session,never()).replace(any(),anyLong()); verify(session,never()).insertIfAbsent(any()); verifyNoInteractions(audit);
        assertEquals(WeeklyReport.State.SUBMITTED,report.current().state()); assertEquals(2,report.version());
        assertEquals(1,mockingDetails(model).getInvocations().size()); assertEquals(0,writes);
    }

    private AiWorkflowAssistService.ReviewDraftResponse draft(String kind) {
        return kind.equals("submission") ? service.submissionReviewDraft(mentor,SUBMISSION,null) : service.weeklyReportReviewDraft(mentor,REPORT);
    }

    private void deniedWithoutEffects(Runnable operation) {
        RuntimeException denied = null;
        try { operation.run(); } catch (RuntimeException failure) { denied = failure; }
        var result = denied;
        long modelCalls = mockingDetails(model).getInvocations().stream().filter(call -> call.getMethod().getName().equals("send")).count();
        System.out.printf("G1_DENIAL_PROBE modelCalls=%d detailReads=%d businessWrites=%d denied=%s%n", modelCalls, detailReads, writes, denied != null);
        assertAll(() -> assertNotNull(result, "A Case-A Mentor must not draft a review for Case B"),
                () -> assertTrue(result instanceof OperationFailure || result instanceof WorkspaceRuleException, "Must fail through a canonical guard, not an incidental exception"),
                () -> verifyNoInteractions(model), () -> assertEquals(0, detailReads, "Content must not be read before authorization"),
                () -> assertEquals(0, writes, "Denied draft must leave business data unchanged"));
    }

    private Map<String, Object> row(String sql) {
        var values = new HashMap<String, Object>();
        values.put("id",id(500).toString()); values.put("group_id", GROUP.toString()); values.put("case_id", resourceCase.toString());
        values.put("assignment_id",ASSIGNMENT.toString()); values.put("task_id",TASK.toString()); values.put("student_user_id",STUDENT.toString());
        values.put("enterprise_org_id",ENTERPRISE.toString()); values.put("school_org_id",SCHOOL.toString()); values.put("term_id",TERM.toString());
        values.put("state",sql.contains("internship_weekly_reports")?reportState:taskState);
        values.put("version",sql.contains("internship_weekly_reports")?reportVersion:assignmentVersion);
        values.put("current_submission_id",currentSubmission==null?null:currentSubmission.toString());
        values.put("current_revision_no",currentRevision);
        values.put("title", "Synthetic task"); values.put("description", "Synthetic requirement");
        values.put("version_no", 1); values.put("note", "Synthetic submission note"); values.put("url", "https://example.test/artifact"); values.put("late_flag", false);
        values.put("week_start", LocalDate.of(2026, 12, 14)); values.put("revision_no", currentRevision);
        values.put("completed_work", "Synthetic completed work"); values.put("difficulties", ""); values.put("next_plan", "Synthetic next plan"); values.put("is_late", 0);
        return values;
    }

    private CaseRuntime.CaseRef caseRef(UUID caseId) { return new CaseRuntime.CaseRef(caseId,PLACEMENT,STUDENT,SCHOOL,ENTERPRISE,TERM,caseState,1); }
    private PlacementReadPort.PlacementView source() {
        var now = Instant.now();
        return new PlacementReadPort.PlacementView(PLACEMENT.toString(),(sourceMatches?STUDENT:id(600)).toString(),SCHOOL.toString(),ENTERPRISE.toString(),TERM.toString(),
                id(601).toString(),id(602).toString(),id(603).toString(),placementState,1,started?now.minusSeconds(3600):now.plusSeconds(3600),
                LocalDate.of(2026,12,1),LocalDate.of(2027,1,31),approved?now.minusSeconds(7200):null,null,null,"SYNTHETIC");
    }
    private TransactionTemplate template() {
        var result = new TransactionTemplate(manager); result.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED); return result;
    }
    private static class FakeTransactions extends AbstractPlatformTransactionManager {
        protected Object doGetTransaction() { return TransactionSynchronizationManager.isActualTransactionActive(); }
        protected boolean isExistingTransaction(Object transaction) { return Boolean.TRUE.equals(transaction); }
        protected void doBegin(Object transaction, TransactionDefinition definition) {}
        protected void doCommit(DefaultTransactionStatus status) {}
        protected void doRollback(DefaultTransactionStatus status) {}
        protected void doSetRollbackOnly(DefaultTransactionStatus status) {}
    }

    private static UUID id(long value) { return new UUID(0, value); }
}
