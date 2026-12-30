package vn.utbridora.auth.modules.internship.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.*;
import vn.utbridora.auth.modules.internship.api.GradeDtos.PublishEvaluation;
import vn.utbridora.auth.modules.internship.infrastructure.GradeAccess;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.CaseRef;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore.Root;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/**
 * UCCT-310 - QA02 BE-26.
 * Grade publication application-service guards.
 * Real GradeService with mocked authorization,
 * ledger, persistence and audit boundaries.
 * Complements T311GradeRuntimeIT.
 */
class GradePublicationGuardQaTest {

    private static final UUID STAFF = id(1);
    private static final UUID EVALUATION = id(2);
    private static final UUID CASE = id(3);
    private static final UUID PLACEMENT = id(4);
    private static final UUID STUDENT = id(5);
    private static final UUID SCHOOL = id(6);
    private static final UUID ENTERPRISE = id(7);
    private static final UUID TERM = id(8);
    private static final UUID TEMPLATE = id(9);
    private static final UUID FILE = id(10);

    private static final String KEY = id(20).toString();
    private static final String DECISION = "QA02-PUBLISH-310";

    private final Authentication auth =
            UsernamePasswordAuthenticationToken.authenticated(
                    new AppPrincipal(
                            STAFF.toString(),
                            "qa02@example.test",
                            null,
                            1,
                            List.of()
                    ),
                    null,
                    List.of()
            );

    private final GradeAccess access =
            mock(GradeAccess.class);

    private final JdbcEvaluationStore store =
            mock(JdbcEvaluationStore.class);

    private final JdbcTemplate jdbc =
            mock(JdbcTemplate.class);

    private final OperationLedger ledger =
            mock(OperationLedger.class);

    private final AuditService audit =
            mock(AuditService.class);

    private final SchoolRosterVisibilityAdapter roster =
            mock(SchoolRosterVisibilityAdapter.class);

    private final CaseRef scope = new CaseRef(
            CASE, PLACEMENT, STUDENT,
            SCHOOL, ENTERPRISE, TERM,
            "ACTIVE", 1L
    );

    private final Root root =
            new Root(EVALUATION, CASE, 2L, null);

    private final RubricTemplate template =
            new RubricTemplate(
                    TEMPLATE,
                    1L,
                    List.of(
                            new RubricCriterion(
                                    "QUALITY",
                                    "Quality",
                                    new BigDecimal("100")
                            )
                    )
            );

    private final List<Score> scores = List.of(
            new Score(
                    "QUALITY",
                    new BigDecimal("4"),
                    "Good performance",
                    List.of(FILE)
            )
    );

    private GradeService service;

    @BeforeEach
    void setup() {
        when(store.find(EVALUATION, false))
                .thenReturn(root);

        when(store.find(EVALUATION, true))
                .thenReturn(root);

        when(store.current(root))
                .thenReturn(snapshot(
                        EvaluationState.SUBMITTED, 2L
                ));

        when(access.schoolCase(auth, CASE))
                .thenReturn(scope);

        when(ledger.execute(
                any(OperationLedger.Command.class),
                eq(EvaluationDto.class),
                any(),
                any()
        )).thenAnswer(call -> {
            Supplier<EvaluationDto> mutation =
                    call.getArgument(2);
            return mutation.get();
        });

        service = new GradeService(
                access, store, jdbc,
                ledger, audit, roster
        );
    }

    // TC01
    @Test
    void missingEvaluationStopsBeforeAuthorization() {
        when(store.find(EVALUATION, false))
                .thenReturn(null);

        error(404, "RESOURCE_NOT_FOUND",
                () -> publish(2L));

        verifyNoInteractions(access, ledger);

        verify(store, never())
                .find(EVALUATION, true);

        noSuccessWrites();
    }

    // TC02
    @Test
    void deniedSchoolStopsBeforeLedger() {
        when(access.schoolCase(auth, CASE))
                .thenThrow(
                        failure(404, "RESOURCE_NOT_FOUND")
                );

        error(404, "RESOURCE_NOT_FOUND",
                () -> publish(2L));

        verifyNoInteractions(ledger);

        verify(access, never())
                .holdSchoolMutation(any(), any());

        verify(store, never())
                .find(EVALUATION, true);

        noSuccessWrites();
    }

    // TC03
    @Test
    void changedCaseFenceStopsBeforeEvaluationLock() {
        doThrow(failure(409, "VERSION_CONFLICT"))
                .when(access)
                .holdSchoolMutation(auth, scope);

        error(409, "VERSION_CONFLICT",
                () -> publish(2L));

        verify(access)
                .holdSchoolMutation(auth, scope);

        verify(store, never())
                .find(EVALUATION, true);

        verify(store, never())
                .current(any());

        noSuccessWrites();
    }

    // TC04
    @Test
    void staleLockedVersionStopsPublication() {
        Root changed =
                new Root(EVALUATION, CASE, 3L, null);

        when(store.find(EVALUATION, true))
                .thenReturn(changed);

        when(store.current(changed))
                .thenReturn(snapshot(
                        EvaluationState.SUBMITTED, 3L
                ));

        error(409, "VERSION_CONFLICT",
                () -> publish(2L));

        verify(store).current(changed);

        noSuccessWrites();
    }

    // TC05
    @Test
    void draftEvaluationCannotBePublished() {
        when(store.current(root))
                .thenReturn(snapshot(
                        EvaluationState.DRAFT, 2L
                ));

        error(409, "STATE_CONFLICT",
                () -> publish(2L));

        noSuccessWrites();
    }

    // TC06
    @Test
    void publishedEvaluationRejectsNewPublication() {
        Root publishedRoot =
                new Root(EVALUATION, CASE, 2L, 2L);

        when(store.find(EVALUATION, false))
                .thenReturn(publishedRoot);

        when(store.find(EVALUATION, true))
                .thenReturn(publishedRoot);

        when(store.current(publishedRoot))
                .thenReturn(snapshot(
                        EvaluationState.PUBLISHED, 2L
                ));

        error(409, "STATE_CONFLICT",
                () -> publish(2L));

        noSuccessWrites();
    }

    // TC07
    @Test
    void submittedEvaluationPublishesWithoutChangingScores() {
        EvaluationDto before = snapshot(
                EvaluationState.SUBMITTED, 2L
        );

        when(store.current(root)).thenReturn(before);

        EvaluationDto result = publish(2L);

        assertAll(
                () -> assertEquals(
                        EVALUATION, result.evaluationId()),
                () -> assertEquals(
                        CASE, result.caseId()),
                () -> assertEquals(
                        EvaluationState.PUBLISHED,
                        result.state()),
                () -> assertEquals(
                        3L, result.version().longValue()),
                () -> assertEquals(
                        before.revisionNo(),
                        result.revisionNo()),
                () -> assertEquals(
                        before.template(), result.template()),
                () -> assertEquals(
                        before.scores(), result.scores()),
                () -> assertEquals(
                        before.total100(), result.total100()),
                () -> assertEquals(
                        DECISION, result.decisionRef()),
                () -> assertNotNull(result.publishedAt())
        );

        var order = inOrder(store, access, ledger, audit);

        order.verify(store)
                .find(EVALUATION, false);

        order.verify(access)
                .schoolCase(auth, CASE);

        order.verify(ledger).execute(
                any(OperationLedger.Command.class),
                eq(EvaluationDto.class),
                any(),
                any()
        );

        order.verify(access)
                .holdSchoolMutation(auth, scope);

        order.verify(store)
                .find(EVALUATION, true);

        order.verify(store).current(root);

        order.verify(store).publish(
                eq(result),
                eq(2L),
                eq(STAFF),
                eq(result.publishedAt())
        );

        order.verify(audit).workflow(
                STAFF.toString(),
                "EVALUATION_PUBLISHED",
                EVALUATION.toString(),
                SCHOOL.toString(),
                Map.of(
                        "caseId", CASE.toString(),
                        "evaluationVersion", 3L,
                        "decisionRef", DECISION
                )
        );

        verify(store, times(1)).publish(
                any(), anyLong(), any(), any()
        );

        verify(store, never()).append(
                any(), anyLong(), any(), any()
        );

        verifyNoMoreInteractions(audit);
        verifyNoInteractions(jdbc, roster);
    }

    // TC08
    @Test
    void persistenceConflictPreventsSuccessAudit() {
        doThrow(failure(409, "VERSION_CONFLICT"))
                .when(store)
                .publish(
                        any(EvaluationDto.class),
                        eq(2L),
                        eq(STAFF),
                        any(Instant.class)
                );

        error(409, "VERSION_CONFLICT",
                () -> publish(2L));

        verify(store, times(1)).publish(
                any(EvaluationDto.class),
                eq(2L),
                eq(STAFF),
                any(Instant.class)
        );

        verify(store, never()).append(
                any(), anyLong(), any(), any()
        );

        verifyNoInteractions(audit, jdbc, roster);
    }

    private EvaluationDto publish(long expected) {
        return service.publish(
                auth,
                EVALUATION,
                KEY,
                new PublishEvaluation(expected, DECISION)
        );
    }

    private EvaluationDto snapshot(
            EvaluationState state, long version
    ) {
        boolean published =
                state == EvaluationState.PUBLISHED;

        return new EvaluationDto(
                EVALUATION,
                CASE,
                template,
                scores,
                new BigDecimal("80.00"),
                state,
                1,
                version,
                published
                        ? Instant.parse("2026-12-01T00:00:00Z")
                        : null,
                published ? "PREVIOUS-PUBLICATION" : null
        );
    }

    private void noSuccessWrites() {
        verify(store, never()).publish(
                any(), anyLong(), any(), any()
        );

        verify(store, never()).append(
                any(), anyLong(), any(), any()
        );

        verifyNoInteractions(audit, jdbc, roster);
    }

    private static void error(
            int status, String code, Executable action
    ) {
        OperationFailure ex = assertThrows(
                OperationFailure.class, action
        );

        assertEquals(status, ex.status);
        assertEquals(code, ex.code);
    }

    private static UUID id(long value) {
        return new UUID(0L, value);
    }
}