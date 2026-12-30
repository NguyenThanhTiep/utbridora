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
import vn.utbridora.auth.modules.internship.api.GradeDtos.CreateEvaluationRevision;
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
 * UCCT-311 - QA02 BE-27.
 * Grade revision application-service guards.
 * Real GradeService with mocked authorization,
 * ledger, persistence and audit boundaries.
 * Complements T311GradeRuntimeIT.
 */
class GradeRevisionGuardQaTest {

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
    private static final String DECISION = "QA02-REVISION-311";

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
                .thenReturn(revisionSnapshot(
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


    private static final String REASON = "GRADE_CORRECTION";

    private static final String DECISION_SQL =
            "INSERT INTO internship_evaluation_revision_decisions(evaluation_id,evaluation_version,decision_ref,reason_code) VALUES (?,?,?,?)";

    // TC01
    @Test
    void draftEvaluationCannotCreateRevision() {
        givenCurrent(EvaluationState.DRAFT, 1, 2L);

        error(409, "STATE_CONFLICT",
                () -> revise(2L));

        noRevisionWrites();
    }

    // TC02
    @Test
    void staleEvaluationVersionRejectsRevision() {
        givenCurrent(EvaluationState.SUBMITTED, 1, 3L);

        error(409, "VERSION_CONFLICT",
                () -> revise(2L));

        noRevisionWrites();
    }

    // TC03
    @Test
    void maximumRevisionNumberCannotAdvance() {
        givenCurrent(
                EvaluationState.SUBMITTED,
                Integer.MAX_VALUE,
                2L
        );

        error(409, "VERSION_CONFLICT",
                () -> revise(2L));

        noRevisionWrites();
    }

    // TC04
    @Test
    void penultimateRevisionNumberCanAdvance() {
        givenCurrent(
                EvaluationState.SUBMITTED,
                Integer.MAX_VALUE - 1,
                2L
        );

        EvaluationDto result = revise(2L);

        assertRevision(result, Integer.MAX_VALUE, 3L);
        verifyRevisionWrites(result, 2L);
    }

    // TC05
    @Test
    void submittedEvaluationCreatesDraftRevision() {
        givenCurrent(EvaluationState.SUBMITTED, 1, 2L);

        EvaluationDto result = revise(2L);

        assertRevision(result, 2, 3L);
        verifyRevisionWrites(result, 2L);
    }

    // TC06
    @Test
    void publishedEvaluationCreatesDraftWithoutRepublishing() {
        Root publishedRoot =
                new Root(EVALUATION, CASE, 2L, 2L);

        EvaluationDto published =
                revisionSnapshot(
                        EvaluationState.PUBLISHED, 1, 2L
                );

        when(store.find(EVALUATION, false))
                .thenReturn(publishedRoot);

        when(store.find(EVALUATION, true))
                .thenReturn(publishedRoot);

        when(store.current(publishedRoot))
                .thenReturn(published);

        EvaluationDto result = revise(2L);

        assertRevision(result, 2, 3L);

        assertEquals(published.template(), result.template());
        assertEquals(published.scores(), result.scores());
        assertEquals(published.total100(), result.total100());

        verifyRevisionWrites(result, 2L);
    }

    // TC07
    @Test
    void appendConflictPreventsDecisionAndSuccessAudit() {
        givenCurrent(EvaluationState.SUBMITTED, 1, 2L);

        doThrow(failure(409, "VERSION_CONFLICT"))
                .when(store)
                .append(
                        any(EvaluationDto.class),
                        eq(2L),
                        eq(STAFF),
                        any(Instant.class)
                );

        error(409, "VERSION_CONFLICT",
                () -> revise(2L));

        verify(store, times(1)).append(
                any(EvaluationDto.class),
                eq(2L),
                eq(STAFF),
                any(Instant.class)
        );

        verify(store, never()).publish(
                any(EvaluationDto.class),
                anyLong(),
                any(UUID.class),
                any(Instant.class)
        );

        verifyNoInteractions(jdbc, audit, roster);
    }

    // TC08
    @Test
    void decisionPersistenceFailurePreventsSuccessAudit() {
        givenCurrent(EvaluationState.SUBMITTED, 1, 2L);

        org.springframework.dao.DataIntegrityViolationException dbFailure =
                new org.springframework.dao.DataIntegrityViolationException(
                        "Revision decision persistence failed"
                );

        when(jdbc.update(
                DECISION_SQL,
                EVALUATION.toString(),
                3L,
                DECISION,
                REASON
        )).thenThrow(dbFailure);

        var thrown = assertThrows(
                org.springframework.dao.DataIntegrityViolationException.class,
                () -> revise(2L)
        );

        assertSame(dbFailure, thrown);

        var order = inOrder(store, jdbc);

        order.verify(store).append(
                any(EvaluationDto.class),
                eq(2L),
                eq(STAFF),
                any(Instant.class)
        );

        order.verify(jdbc).update(
                DECISION_SQL,
                EVALUATION.toString(),
                3L,
                DECISION,
                REASON
        );

        verify(store, never()).publish(
                any(EvaluationDto.class),
                anyLong(),
                any(UUID.class),
                any(Instant.class)
        );

        verifyNoInteractions(audit, roster);
    }

    private EvaluationDto revise(long expectedVersion) {
        return service.revision(
                auth,
                EVALUATION,
                KEY,
                new CreateEvaluationRevision(
                        expectedVersion,
                        DECISION,
                        REASON
                )
        );
    }

    private void givenCurrent(
            EvaluationState state,
            int revisionNo,
            long version
    ) {
        Root currentRoot = new Root(
                EVALUATION,
                CASE,
                version,
                state == EvaluationState.PUBLISHED ? version : null
        );

        when(store.find(EVALUATION, false))
                .thenReturn(currentRoot);

        when(store.find(EVALUATION, true))
                .thenReturn(currentRoot);

        when(store.current(currentRoot))
                .thenReturn(
                        revisionSnapshot(state, revisionNo, version)
                );
    }

    private EvaluationDto revisionSnapshot(
            EvaluationState state,
            long version
    ) {
        return revisionSnapshot(state, 1, version);
    }

    private EvaluationDto revisionSnapshot(
            EvaluationState state,
            int revisionNo,
            long version
    ) {
        return new EvaluationDto(
                EVALUATION,
                CASE,
                template,
                scores,
                new BigDecimal("80.00"),
                state,
                revisionNo,
                version,
                state == EvaluationState.PUBLISHED
                        ? Instant.parse("2026-12-30T03:00:00Z")
                        : null,
                state == EvaluationState.PUBLISHED
                        ? "PREVIOUS-PUBLICATION"
                        : null
        );
    }

    private void assertRevision(
            EvaluationDto result,
            int expectedRevision,
            long expectedVersion
    ) {
        assertAll(
                () -> assertEquals(EVALUATION, result.evaluationId()),
                () -> assertEquals(CASE, result.caseId()),
                () -> assertEquals(EvaluationState.DRAFT, result.state()),
                () -> assertEquals(expectedRevision, result.revisionNo()),
                () -> assertEquals(expectedVersion, result.version()),
                () -> assertEquals(template, result.template()),
                () -> assertEquals(scores, result.scores()),
                () -> assertEquals(new BigDecimal("80.00"), result.total100()),
                () -> assertNull(result.publishedAt()),
                () -> assertNull(result.decisionRef())
        );
    }

    private void verifyRevisionWrites(
            EvaluationDto result,
            long expectedVersion
    ) {
        var order = inOrder(
                store, access, ledger, jdbc, audit
        );

        order.verify(store).find(EVALUATION, false);
        order.verify(access).schoolCase(auth, CASE);

        order.verify(ledger).execute(
                any(OperationLedger.Command.class),
                eq(EvaluationDto.class),
                any(),
                any()
        );

        order.verify(access).holdSchoolMutation(auth, scope);
        order.verify(store).find(EVALUATION, true);
        order.verify(store).current(any(Root.class));

        order.verify(store).append(
                eq(result),
                eq(expectedVersion),
                eq(STAFF),
                any(Instant.class)
        );

        order.verify(jdbc).update(
                DECISION_SQL,
                EVALUATION.toString(),
                result.version(),
                DECISION,
                REASON
        );

        order.verify(audit).workflow(
                STAFF.toString(),
                "EVALUATION_REVISION_CREATED",
                EVALUATION.toString(),
                SCHOOL.toString(),
                Map.of(
                        "caseId", CASE.toString(),
                        "previousEvaluationId", EVALUATION.toString(),
                        "revisionNo", result.revisionNo(),
                        "decisionRef", DECISION
                )
        );

        verify(store, times(1)).append(
                any(EvaluationDto.class),
                anyLong(),
                any(UUID.class),
                any(Instant.class)
        );

        verify(store, never()).publish(
                any(EvaluationDto.class),
                anyLong(),
                any(UUID.class),
                any(Instant.class)
        );

        verifyNoMoreInteractions(jdbc, audit);
        verifyNoInteractions(roster);
    }

    private void noRevisionWrites() {
        verify(store, never()).append(
                any(EvaluationDto.class),
                anyLong(),
                any(UUID.class),
                any(Instant.class)
        );

        verify(store, never()).publish(
                any(EvaluationDto.class),
                anyLong(),
                any(UUID.class),
                any(Instant.class)
        );

        verifyNoInteractions(jdbc, audit, roster);
    }

    private void error(
            int status,
            String code,
            Executable action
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