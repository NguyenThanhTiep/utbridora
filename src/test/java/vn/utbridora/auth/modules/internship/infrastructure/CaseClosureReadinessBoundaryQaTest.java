package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CaseClosureReadinessBoundaryQaTest {

    private static final UUID CASE = new UUID(0L, 1L);
    private static final UUID PLACEMENT = new UUID(0L, 2L);
    private static final UUID STUDENT = new UUID(0L, 3L);
    private static final UUID SCHOOL = new UUID(0L, 4L);
    private static final UUID ENTERPRISE = new UUID(0L, 5L);
    private static final UUID TERM = new UUID(0L, 6L);

    private static final Instant NOW =
        Instant.parse("2026-12-31T03:00:00Z");

    private static final LocalDate FIRST_WEEK =
        LocalDate.of(2026, 12, 21);

    private static final LocalDate SECOND_WEEK =
        LocalDate.of(2026, 12, 28);

    private static final LocalDate END_DATE =
        LocalDate.of(2026, 12, 31);

    private static final String PERMISSION = "t3:cases:close";

    private static final String TASK_SQL =
        "SELECT COUNT(*) FROM internship_task_assignments "
        + "WHERE case_id=? AND state<>'COMPLETED'";

    private static final String REPORT_SQL =
        "SELECT r.week_start FROM internship_weekly_reports r "
        + "JOIN internship_weekly_report_revisions v "
        + "ON v.report_id=r.id "
        + "AND v.revision_no=r.current_revision_no "
        + "WHERE r.case_id=? AND v.state='REVIEWED'";

    private static final String EVALUATION_SQL =
        "SELECT COUNT(*) FROM internship_evaluations e "
        + "JOIN internship_evaluation_versions v "
        + "ON v.evaluation_id=e.id "
        + "AND v.version=e.current_version "
        + "WHERE e.case_id=? AND v.state='PUBLISHED'";

    private JdbcTemplate jdbc;
    private CaseRuntime cases;
    private OperationsAccess access;
    private PlacementReadPort source;
    private SchoolDelegationAccess delegates;
    private OperationLedger ledger;
    private AuditService audit;
    private CaseClosureService service;
    private Authentication actor;
    private CaseRuntime.CaseRef caseRef;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        cases = mock(CaseRuntime.class);
        access = mock(OperationsAccess.class);
        source = mock(PlacementReadPort.class);
        delegates = mock(SchoolDelegationAccess.class);
        ledger = mock(OperationLedger.class);
        audit = mock(AuditService.class);

        actor = UsernamePasswordAuthenticationToken.authenticated(
            "qa02-user", null, List.of());

        caseRef = new CaseRuntime.CaseRef(
            CASE, PLACEMENT, STUDENT, SCHOOL,
            ENTERPRISE, TERM, "IN_PROGRESS", 7L);

        when(cases.read(CASE)).thenReturn(caseRef);

        service = new CaseClosureService(
            jdbc, cases, access, source, delegates,
            ledger, audit, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private PlacementReadPort.PlacementView placement(
            Instant effectiveAt, Instant approvedAt) {

        return new PlacementReadPort.PlacementView(
            PLACEMENT.toString(),
            STUDENT.toString(),
            SCHOOL.toString(),
            ENTERPRISE.toString(),
            TERM.toString(),
            new UUID(0L, 7L).toString(),
            new UUID(0L, 8L).toString(),
            new UUID(0L, 9L).toString(),
            "ACTIVE",
            3L,
            effectiveAt,
            FIRST_WEEK,
            END_DATE,
            approvedAt,
            null,
            null,
            "QA02-PLACEMENT-DECISION");
    }

    private void givenPlacement(
            Instant effectiveAt, Instant approvedAt) {

        when(source.readCurrentForGuard(PLACEMENT.toString()))
            .thenReturn(Optional.of(
                placement(effectiveAt, approvedAt)));
    }

    private void givenGates(
            List<LocalDate> reviewedWeeks,
            long publishedEvaluations) {

        when(jdbc.queryForObject(
            TASK_SQL, Long.class, CASE.toString()))
            .thenReturn(0L);

        when(jdbc.query(
            eq(REPORT_SQL),
            org.mockito.ArgumentMatchers
                .<RowMapper<LocalDate>>any(),
            eq(CASE.toString())))
            .thenReturn(reviewedWeeks);

        when(jdbc.queryForObject(
            EVALUATION_SQL, Long.class, CASE.toString()))
            .thenReturn(publishedEvaluations);
    }

    private void givenReadyGates() {
        givenGates(List.of(FIRST_WEEK, SECOND_WEEK), 1L);
    }

    private void verifyReadOnly() {
        verify(cases).read(CASE);
        verify(access).schoolCase(actor, caseRef, PERMISSION);

        verify(source)
            .readCurrentForGuard(PLACEMENT.toString());

        verify(jdbc).queryForObject(
            TASK_SQL, Long.class, CASE.toString());

        verify(jdbc).query(
            eq(REPORT_SQL),
            org.mockito.ArgumentMatchers
                .<RowMapper<LocalDate>>any(),
            eq(CASE.toString()));

        verify(jdbc).queryForObject(
            EVALUATION_SQL, Long.class, CASE.toString());

        verifyNoMoreInteractions(jdbc);
        verifyNoInteractions(delegates, ledger, audit);
    }

    @Test
    void tc01EffectiveAtExactlyNowIsReady() {
        givenPlacement(NOW, NOW.minusSeconds(1));
        givenReadyGates();

        var result = service.readiness(actor, CASE);

        assertAll(
            () -> assertEquals(CASE, result.caseId()),
            () -> assertEquals(7L, result.version()),
            () -> assertEquals(END_DATE, result.endDate()),
            () -> assertTrue(result.active()),
            () -> assertTrue(result.endDateReached()),
            () -> assertTrue(result.allTasksCompleted()),
            () -> assertTrue(result.allReportsReviewed()),
            () -> assertTrue(result.evaluationPublished()),
            () -> assertEquals(2L, result.requiredReportWeeks()),
            () -> assertEquals(2L, result.reviewedReportWeeks()),
            () -> assertTrue(result.ready())
        );

        verifyReadOnly();
    }

    @Test
    void tc02FutureEffectiveAtIsNotReady() {
        givenPlacement(
            NOW.plusNanos(1), NOW.minusSeconds(1));
        givenReadyGates();

        var result = service.readiness(actor, CASE);

        assertFalse(result.active());
        assertFalse(result.ready());
        assertTrue(result.endDateReached());
        assertTrue(result.allReportsReviewed());
        assertTrue(result.evaluationPublished());

        verifyReadOnly();
    }

    @Test
    void tc03FutureApprovalIsNotReady() {
        givenPlacement(
            NOW.minusSeconds(1), NOW.plusNanos(1));
        givenReadyGates();

        var result = service.readiness(actor, CASE);

        assertFalse(result.active());
        assertFalse(result.ready());
        assertTrue(result.allTasksCompleted());
        assertTrue(result.allReportsReviewed());
        assertTrue(result.evaluationPublished());

        verifyReadOnly();
    }

    @Test
    void tc04MissingApprovalIsNotReady() {
        givenPlacement(NOW.minusSeconds(1), null);
        givenReadyGates();

        var result = service.readiness(actor, CASE);

        assertFalse(result.active());
        assertFalse(result.ready());
        assertTrue(result.endDateReached());
        assertTrue(result.evaluationPublished());

        verifyReadOnly();
    }

    @Test
    void tc05DuplicateWeeksDoNotInflateReviewedCount() {
        givenPlacement(NOW, NOW);

        givenGates(
            List.of(
                FIRST_WEEK, FIRST_WEEK,
                SECOND_WEEK, SECOND_WEEK),
            1L);

        var result = service.readiness(actor, CASE);

        assertEquals(2L, result.requiredReportWeeks());
        assertEquals(2L, result.reviewedReportWeeks());
        assertTrue(result.allReportsReviewed());
        assertTrue(result.ready());

        verifyReadOnly();
    }

    @Test
    void tc06NonMondayReportDoesNotReplaceMissingWeek() {
        givenPlacement(NOW, NOW);

        givenGates(
            List.of(
                FIRST_WEEK,
                SECOND_WEEK.plusDays(1)),
            1L);

        var result = service.readiness(actor, CASE);

        assertEquals(2L, result.requiredReportWeeks());
        assertEquals(1L, result.reviewedReportWeeks());
        assertFalse(result.allReportsReviewed());
        assertFalse(result.ready());
        assertTrue(result.active());
        assertTrue(result.evaluationPublished());

        verifyReadOnly();
    }

    @Test
    void tc07MultiplePublishedEvaluationsAreNotReady() {
        givenPlacement(NOW, NOW);

        givenGates(
            List.of(FIRST_WEEK, SECOND_WEEK), 2L);

        var result = service.readiness(actor, CASE);

        assertTrue(result.active());
        assertTrue(result.allTasksCompleted());
        assertTrue(result.allReportsReviewed());
        assertFalse(result.evaluationPublished());
        assertFalse(result.ready());

        verifyReadOnly();
    }

    @Test
    void tc08MissingPlacementStopsBeforeGateQueries() {
        when(source.readCurrentForGuard(PLACEMENT.toString()))
            .thenReturn(Optional.empty());

        var ex = assertThrows(
            OperationFailure.class,
            () -> service.readiness(actor, CASE));

        assertEquals(503, ex.status);
        assertEquals("DEPENDENCY_UNAVAILABLE", ex.code);

        var order = inOrder(cases, access, source);

        order.verify(cases).read(CASE);
        order.verify(access)
            .schoolCase(actor, caseRef, PERMISSION);
        order.verify(source)
            .readCurrentForGuard(PLACEMENT.toString());

        verifyNoInteractions(jdbc, delegates, ledger, audit);
    }
}
