package vn.utbridora.auth.modules.internship.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.files.FileMetadata.ScanStatus;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.*;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.CaseRef;
import vn.utbridora.auth.modules.internship.infrastructure.EvaluationAccess;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore.Root;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/**
 * UCCT-229 - QA02 BE-25.
 * Real EvaluationService and EvaluationPolicy.
 * Mocked authorization, ledger, file and persistence boundaries.
 */
class EvaluationMutationGuardQaTest {

    private static final UUID MENTOR = id(1);
    private static final UUID EVALUATION = id(2);
    private static final UUID CASE = id(3);
    private static final UUID PLACEMENT = id(4);
    private static final UUID STUDENT = id(5);
    private static final UUID SCHOOL = id(6);
    private static final UUID ENTERPRISE = id(7);
    private static final UUID TERM = id(8);
    private static final UUID TEMPLATE = id(9);
    private static final UUID FILE = id(10);

    private static final long MAX_VERSION =
            9_007_199_254_740_991L;

    private static final String KEY = id(20).toString();

    private static final ResourceRef RESOURCE =
            new ResourceRef(
                    ResourceType.EVALUATION,
                    EVALUATION.toString()
            );

    private final Authentication auth =
            UsernamePasswordAuthenticationToken.authenticated(
                    new AppPrincipal(
                            MENTOR.toString(),
                            "qa02@example.test",
                            null,
                            1,
                            List.of()
                    ),
                    null,
                    List.of()
            );

    private final JdbcEvaluationStore store =
            mock(JdbcEvaluationStore.class);

    private final EvaluationAccess access =
            mock(EvaluationAccess.class);

    private final OperationLedger ledger =
            mock(OperationLedger.class);

    private final AuditService audit =
            mock(AuditService.class);

    private final FileService files =
            mock(FileService.class);

    private final MentorTemplateService templates =
            mock(MentorTemplateService.class);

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

    private EvaluationService service;

    @BeforeEach
    void setup() {
        when(store.find(EVALUATION, false))
                .thenReturn(root);

        when(store.find(EVALUATION, true))
                .thenReturn(root);

        when(store.current(root))
                .thenReturn(draft(2L));

        when(access.mentor(auth, CASE))
                .thenReturn(scope);

        when(access.user(auth))
                .thenReturn(MENTOR);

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

        service = new EvaluationService(
                store,
                access,
                ledger,
                audit,
                files,
                templates
        );
    }

    // TC01
    @Test
    void missingEvaluationStopsBeforeAuthorization() {
        when(store.find(EVALUATION, false))
                .thenReturn(null);

        error(404, "RESOURCE_NOT_FOUND",
                () -> update(2L));

        verifyNoInteractions(access, ledger, files);

        verify(store, never())
                .find(EVALUATION, true);

        noSuccessWrites();
    }

    // TC02
    @Test
    void deniedMentorStopsBeforeLedger() {
        when(access.mentor(auth, CASE))
                .thenThrow(failure(403, "ACCESS_DENIED"));

        error(403, "ACCESS_DENIED",
                () -> update(2L));

        verifyNoInteractions(ledger, files);

        verify(access, never())
                .holdMutation(any(), any(), any());

        verify(store, never())
                .find(EVALUATION, true);

        noSuccessWrites();
    }

    // TC03
    @Test
    void changedCaseFenceStopsBeforeEvaluationLock() {
        doThrow(failure(409, "VERSION_CONFLICT"))
                .when(access)
                .holdMutation(
                        eq(auth),
                        eq(scope),
                        any(Instant.class)
                );

        error(409, "VERSION_CONFLICT",
                () -> update(2L));

        verify(access).holdMutation(
                eq(auth),
                eq(scope),
                any(Instant.class)
        );

        verify(store, never())
                .find(EVALUATION, true);

        verify(store, never()).current(any());

        verifyNoInteractions(files);

        noSuccessWrites();
    }

    // TC04
    @Test
    void staleLockedVersionStopsBeforeFileValidation() {
        var locked = new Root(
                EVALUATION, CASE, 3L, null
        );

        when(store.find(EVALUATION, true))
                .thenReturn(locked);

        when(store.current(locked))
                .thenReturn(draft(3L));

        error(409, "VERSION_CONFLICT",
                () -> update(2L));

        verify(store).find(EVALUATION, true);
        verify(store).current(locked);

        verifyNoInteractions(files);

        noSuccessWrites();
    }

    // TC05
    @Test
    void maximumVersionCannotAdvance() {
        var locked = new Root(
                EVALUATION, CASE, MAX_VERSION, null
        );

        when(store.find(EVALUATION, true))
                .thenReturn(locked);

        when(store.current(locked))
                .thenReturn(draft(MAX_VERSION));

        error(409, "VERSION_CONFLICT",
                () -> update(MAX_VERSION));

        verify(store).current(locked);

        verifyNoInteractions(files);

        noSuccessWrites();
    }

    // TC06
    @Test
    void wrongEvidenceResourcePreventsAppendAndAudit() {
        var wrongResource = new ResourceRef(
                ResourceType.EVALUATION,
                id(99).toString()
        );

        when(files.metadata(auth, FILE.toString()))
                .thenReturn(file(
                        wrongResource,
                        ScanStatus.CLEAN
                ));

        error(422, "FILE_BINDING_INVALID",
                () -> update(2L));

        verify(files).metadata(
                auth, FILE.toString()
        );

        verify(files, never()).requireCleanBound(
                anyString(), any(), any(), any()
        );

        noSuccessWrites();
    }

    // TC07
    @Test
    void validPendingEvidenceCanUpdateDraft() {
        when(files.metadata(auth, FILE.toString()))
                .thenReturn(file(
                        RESOURCE,
                        ScanStatus.PENDING
                ));

        var result = update(2L);

        assertEquals(EVALUATION, result.evaluationId());
        assertEquals(CASE, result.caseId());
        assertEquals(template, result.template());
        assertEquals(EvaluationState.DRAFT, result.state());
        assertEquals(3L, result.version().longValue());
        assertEquals(1, result.revisionNo().intValue());
        assertEquals(scores("4"), result.scores());
        assertEquals(
                new BigDecimal("80.00"),
                result.total100()
        );

        var order = inOrder(
                store, access, ledger, files, audit
        );

        verifyMutationGuards(order, "T3_EVALUATION_UPDATE");

        order.verify(files).metadata(
                auth, FILE.toString()
        );

        order.verify(access).user(auth);

        order.verify(store).append(
                eq(result),
                eq(2L),
                eq(MENTOR),
                any(Instant.class)
        );

        order.verify(audit).workflow(
                eq(MENTOR.toString()),
                eq("EVALUATION_DRAFT_SAVED"),
                eq(EVALUATION.toString()),
                eq(SCHOOL.toString()),
                anyMap()
        );

        verify(files, never()).requireCleanBound(
                anyString(), any(), any(), any()
        );
    }

    // TC08
    @Test
    void validCleanEvidenceSubmissionUsesRequiredOrder() {
        when(files.requireCleanBound(
                eq(FILE.toString()),
                eq(RESOURCE),
                eq(FilePurpose.EVIDENCE),
                any(ActorContext.class)
        )).thenReturn(file(
                RESOURCE,
                ScanStatus.CLEAN
        ));

        var result = service.submit(
                auth,
                EVALUATION,
                KEY,
                new SubmitEvaluation(2L)
        );

        assertEquals(EVALUATION, result.evaluationId());
        assertEquals(CASE, result.caseId());
        assertEquals(template, result.template());
        assertEquals(
                EvaluationState.SUBMITTED,
                result.state()
        );
        assertEquals(3L, result.version().longValue());
        assertEquals(1, result.revisionNo().intValue());
        assertEquals(scores("3"), result.scores());
        assertEquals(
                new BigDecimal("60.00"),
                result.total100()
        );

        var order = inOrder(
                store, access, ledger, files, audit
        );

        verifyMutationGuards(order, "T3_EVALUATION_SUBMIT");

        order.verify(files).requireCleanBound(
                eq(FILE.toString()),
                eq(RESOURCE),
                eq(FilePurpose.EVIDENCE),
                any(ActorContext.class)
        );

        order.verify(access).user(auth);

        order.verify(store).append(
                eq(result),
                eq(2L),
                eq(MENTOR),
                any(Instant.class)
        );

        order.verify(audit).workflow(
                eq(MENTOR.toString()),
                eq("EVALUATION_SUBMITTED"),
                eq(EVALUATION.toString()),
                eq(SCHOOL.toString()),
                anyMap()
        );

        verify(files, never())
                .metadata(any(Authentication.class), anyString());

        verify(files, times(1)).requireCleanBound(
                eq(FILE.toString()),
                eq(RESOURCE),
                eq(FilePurpose.EVIDENCE),
                any(ActorContext.class)
        );
    }

    private void verifyMutationGuards(
            org.mockito.InOrder order,
            String operation
    ) {
        order.verify(store).find(EVALUATION, false);

        order.verify(access).mentor(auth, CASE);

        order.verify(ledger).execute(
                argThat(command ->
                        command != null
                        && operation.equals(command.operationCode())
                        && KEY.equals(command.key())
                        && MENTOR.toString().equals(command.actorId())
                        && SCHOOL.toString().equals(command.organizationId())
                        && command.responseStatus() == 200
                ),
                eq(EvaluationDto.class),
                any(),
                any()
        );

        order.verify(access).holdMutation(
                eq(auth),
                eq(scope),
                any(Instant.class)
        );

        order.verify(store).find(EVALUATION, true);

        order.verify(store).current(root);
    }

    private EvaluationDto update(long expected) {
        return service.update(
                auth,
                EVALUATION,
                KEY,
                new UpdateEvaluation(
                        expected,
                        scores("4")
                )
        );
    }

    private EvaluationDto draft(long version) {
        return new EvaluationDto(
                EVALUATION,
                CASE,
                template,
                scores("3"),
                new BigDecimal("60.00"),
                EvaluationState.DRAFT,
                1,
                version,
                null,
                null
        );
    }

    private static List<Score> scores(String value) {
        return List.of(
                new Score(
                        "QUALITY",
                        new BigDecimal(value),
                        null,
                        List.of(FILE)
                )
        );
    }

    private static FileDto file(
            ResourceRef resource,
            ScanStatus status
    ) {
        return new FileDto(
                FILE.toString(),
                resource,
                FilePurpose.EVIDENCE,
                "evidence.pdf",
                "application/pdf",
                1024L,
                "a".repeat(64),
                status,
                Instant.parse("2026-11-10T03:00:00Z"),
                null
        );
    }

    private void noSuccessWrites() {
        verify(store, never()).append(
                any(), anyLong(), any(), any()
        );

        verify(store, never()).create(
                any(), any(), any()
        );

        verify(store, never()).publish(
                any(), anyLong(), any(), any()
        );

        verifyNoInteractions(audit);
    }

    private static void error(
            int status,
            String code,
            Executable action
    ) {
        var ex = assertThrows(
                OperationFailure.class, action
        );

        assertEquals(status, ex.status);
        assertEquals(code, ex.code);
    }

    private static UUID id(long value) {
        return new UUID(0, value);
    }
}