package vn.utbridora.auth.modules.internship.application;

import java.time.*;
import java.util.*;
import java.util.function.Function;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.modules.internship.api.ReportDtos.*;
import vn.utbridora.auth.modules.internship.domain.WeeklyReport;
import vn.utbridora.auth.operations.OperationFailure;

import static vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * UCCT-317 - QA02 BE-28.
 * Weekly report mutation guards and dependency order.
 * Real service and domain with mocked provider boundaries.
 */
class WeeklyReportMutationGuardQaTest {

    private static final UUID CASE = id(1);
    private static final UUID STUDENT = id(2);
    private static final UUID REPORT = id(3);
    private static final UUID FILE = id(4);
    private static final UUID SCHOOL = id(5);

    private static final Instant NOW =
            Instant.parse("2026-11-10T16:59:59Z");

    private static final LocalDate WEEK =
            LocalDate.parse("2026-11-02");

    private static final String WRITE =
            "internship:student:submission_write";

    private final Authentication actor =
            UsernamePasswordAuthenticationToken.authenticated(
                    "student-session", null, List.of()
            );

    private final Cases cases = mock(Cases.class);
    private final Authority authority = mock(Authority.class);
    private final Assignments assignments = mock(Assignments.class);
    private final Files files = mock(Files.class);
    private final Session session = mock(Session.class);
    private final Audit audit = mock(Audit.class);

    private final UnitOfWork transactions = new UnitOfWork() {
        @Override
        public <T> T execute(Function<Session, T> operation) {
            return operation.apply(session);
        }
    };

    private final CaseScope scope = new CaseScope(
            CASE, id(6), STUDENT, SCHOOL, id(7), id(8),
            "IN_PROGRESS", "ACTIVE",
            NOW.minusSeconds(3600),
            NOW.minusSeconds(7200),
            LocalDate.parse("2026-11-04"),
            LocalDate.parse("2026-12-31"),
            1L, 7L
    );

    private WeeklyReportService service;
    private WeeklyReport draft;

    @BeforeEach
    void setup() {
        ReportInput input = new ReportInput(
                CASE, WEEK, "Work", "", "Plan", List.of()
        );

        draft = WeeklyReport.create(
                REPORT, CASE, WEEK,
                scope.startDate(),
                scope.endDate(),
                input.content()
        );

        when(session.find(REPORT)).thenReturn(draft);
        when(cases.current(CASE)).thenReturn(scope);
        when(authority.currentUser(actor)).thenReturn(STUDENT);

        doNothing().when(cases).holdForMutation(scope);

        when(session.replace(
                any(WeeklyReport.class), anyLong()
        )).thenReturn(true);

        service = new WeeklyReportService(
                transactions, cases, authority,
                assignments, files, audit,
                Clock.fixed(NOW, ZoneOffset.UTC),
                () -> REPORT
        );
    }

    // TC01
    @Test
    void staleVersionStopsBeforeFileValidation() {
        error(409, "VERSION_CONFLICT",
                () -> service.update(actor, REPORT, update(0L)));

        verify(cases).holdForMutation(scope);
        verifyNoInteractions(files);
        noSuccessWrites();
    }

    // TC02
    @Test
    void submittedReportCannotBeUpdatedWithFiles() {
        WeeklyReport submitted = draft.submit(1L, NOW);

        when(session.find(REPORT)).thenReturn(submitted);

        error(409, "STATE_CONFLICT",
                () -> service.update(actor, REPORT, update(2L)));

        verify(cases).holdForMutation(scope);
        verifyNoInteractions(files);
        noSuccessWrites();
    }

    // TC03
    @Test
    void caseFenceConflictStopsBeforeFilesAndPersistence() {
        doThrow(failure(409, "VERSION_CONFLICT"))
                .when(cases).holdForMutation(scope);

        error(409, "VERSION_CONFLICT",
                () -> service.update(actor, REPORT, update(1L)));

        var order = inOrder(session, cases, authority);

        order.verify(authority).currentUser(actor);
        order.verify(session).find(REPORT);
        order.verify(cases).current(CASE);
        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);
        order.verify(cases).holdForMutation(scope);

        verifyNoInteractions(files);
        noSuccessWrites();
    }

    // TC04
    @Test
    void revokedPermissionAfterFileCheckPreventsPersistence() {
        doNothing()
                .doThrow(failure(403, "ACCESS_DENIED"))
                .when(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        error(403, "ACCESS_DENIED",
                () -> service.update(actor, REPORT, update(1L)));

        var order = inOrder(authority, cases, files);

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        order.verify(cases).holdForMutation(scope);

        order.verify(files).requireBound(
                actor, STUDENT, REPORT, List.of(FILE), false
        );

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        verify(authority, times(2))
                .requirePermission(actor, scope, WRITE, NOW);

        noSuccessWrites();
    }

    // TC05
    @Test
    void invalidFileBindingPreventsPersistenceAndAudit() {
        doThrow(failure(422, "FILE_BINDING_INVALID"))
                .when(files).requireBound(
                        actor, STUDENT, REPORT, List.of(FILE), false
                );

        error(422, "FILE_BINDING_INVALID",
                () -> service.update(actor, REPORT, update(1L)));

        var order = inOrder(authority, cases, files);

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        order.verify(cases).holdForMutation(scope);

        order.verify(files).requireBound(
                actor, STUDENT, REPORT, List.of(FILE), false
        );

        verify(authority, times(1))
                .requirePermission(actor, scope, WRITE, NOW);

        noSuccessWrites();
    }

    // TC06
    @Test
    void failedCompareAndSetPreventsSuccessAudit() {
        when(session.replace(
                any(WeeklyReport.class), eq(1L)
        )).thenReturn(false);

        error(409, "VERSION_CONFLICT",
                () -> service.update(actor, REPORT, update(1L)));

        var order = inOrder(authority, cases, files, session);

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        order.verify(cases).holdForMutation(scope);

        order.verify(files).requireBound(
                actor, STUDENT, REPORT, List.of(FILE), false
        );

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        order.verify(session).replace(
                any(WeeklyReport.class), eq(1L)
        );

        verify(session, times(1)).replace(
                any(WeeklyReport.class), anyLong()
        );

        verify(session, never())
                .insertIfAbsent(any(WeeklyReport.class));

        verifyNoInteractions(audit);
    }

    // TC07
    @Test
    void validDraftUpdateChecksFilesAndAuthorityBeforeWrite() {
        ReportDto result =
                service.update(actor, REPORT, update(1L));

        assertEquals(REPORT, result.reportId());
        assertEquals(2L, result.version());
        assertEquals(1, result.revisionNo());

        verifySuccessfulMutation(
                1L, 2L, false,
                WeeklyReport.State.DRAFT,
                Action.WEEKLY_REPORT_DRAFT_SAVED
        );
    }

    // TC08
    @Test
    void validSubmitRequiresCleanFilesBeforeReauthorization() {
        WeeklyReport withFile =
                draft.update(1L, update(1L).content());

        when(session.find(REPORT)).thenReturn(withFile);

        ReportDto result = service.submit(
                actor, REPORT, new SubmitReport(2L)
        );

        assertEquals(REPORT, result.reportId());
        assertEquals(3L, result.version());
        assertEquals(1, result.revisionNo());
        assertFalse(result.lateFlag());

        verifySuccessfulMutation(
                2L, 3L, true,
                WeeklyReport.State.SUBMITTED,
                Action.WEEKLY_REPORT_SUBMITTED
        );
    }

    private void verifySuccessfulMutation(
            long expectedVersion,
            long nextVersion,
            boolean requireClean,
            WeeklyReport.State state,
            Action action
    ) {
        var order = inOrder(
                authority, session, cases, files, audit
        );

        var saved = org.mockito.ArgumentCaptor.forClass(
                WeeklyReport.class
        );

        var event = org.mockito.ArgumentCaptor.forClass(
                AuditEvent.class
        );

        order.verify(authority).currentUser(actor);
        order.verify(session).find(REPORT);
        order.verify(cases).current(CASE);

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        order.verify(cases).holdForMutation(scope);

        order.verify(files).requireBound(
                actor, STUDENT, REPORT,
                List.of(FILE), requireClean
        );

        order.verify(authority)
                .requirePermission(actor, scope, WRITE, NOW);

        order.verify(session).replace(
                saved.capture(), eq(expectedVersion)
        );

        order.verify(audit).append(event.capture());

        WeeklyReport persisted = saved.getValue();

        assertEquals(REPORT, persisted.reportId());
        assertEquals(CASE, persisted.key().caseId());
        assertEquals(nextVersion, persisted.version());
        assertEquals(state, persisted.current().state());

        assertEquals(
                List.of(FILE),
                persisted.current().content().evidenceFileIds()
        );

        AuditEvent actual = event.getValue();

        assertEquals(action, actual.action());
        assertEquals(STUDENT, actual.actorId());
        assertEquals(REPORT, actual.reportId());
        assertEquals(CASE, actual.caseId());
        assertEquals(SCHOOL, actual.schoolOrgId());
        assertEquals(WEEK, actual.weekStart());
        assertEquals(1, actual.revisionNo());
        assertEquals(nextVersion, actual.reportVersion());

        Map<String, Object> expectedMetadata =
                requireClean
                        ? Map.of(
                                "caseId", CASE.toString(),
                                "weekStart", WEEK.toString(),
                                "revisionNo", 1,
                                "lateFlag", false
                        )
                        : Map.of(
                                "caseId", CASE.toString(),
                                "weekStart", WEEK.toString(),
                                "revisionNo", 1,
                                "reportVersion", nextVersion
                        );

        assertEquals(expectedMetadata, actual.metadata());

        verify(authority, times(2))
                .requirePermission(actor, scope, WRITE, NOW);

        verify(session, times(1)).replace(
                any(WeeklyReport.class), anyLong()
        );

        verify(session, never())
                .insertIfAbsent(any(WeeklyReport.class));

        verifyNoMoreInteractions(files, audit);
        verifyNoInteractions(assignments);
    }

    private UpdateReport update(long version) {
        return new UpdateReport(
                version,
                "Updated work",
                "",
                "Next",
                List.of(FILE)
        );
    }

    private void noSuccessWrites() {
        verify(session, never()).replace(
                any(WeeklyReport.class), anyLong()
        );

        verify(session, never())
                .insertIfAbsent(any(WeeklyReport.class));

        verifyNoInteractions(audit);
    }

    private void error(
            int status, String code, Executable action
    ) {
        OperationFailure ex =
                assertThrows(OperationFailure.class, action);

        assertEquals(status, ex.status);
        assertEquals(code, ex.code);
    }

    private static UUID id(long value) {
        return new UUID(0L, value);
    }
}
