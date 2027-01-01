package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.EvaluationDto;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.EvaluationState;
import vn.utbridora.auth.modules.internship.api.GradeDtos.StudentResultDto;
import vn.utbridora.auth.modules.internship.application.GradeService;
import vn.utbridora.auth.operations.OperationFailure;

class EvaluationFilePolicyQaTest {

    private final JdbcEvaluationStore store = mock(JdbcEvaluationStore.class);
    private final EvaluationAccess access = mock(EvaluationAccess.class);
    private final GradeAccess gradeAccess = mock(GradeAccess.class);
    private final GradeService grades = mock(GradeService.class);
    private final EvaluationFilePolicy policy = new EvaluationFilePolicy(store, access, gradeAccess, grades);

    private static ActorContext actor(UUID id) {
        var auth = mock(Authentication.class);
        var ctx = mock(ActorContext.class);
        when(ctx.actorId()).thenReturn(id.toString());
        when(ctx.authentication()).thenReturn(auth);
        return ctx;
    }

    @Test
    void tc01_resourceTypeIsEvaluation() {
        assertEquals(ResourceType.EVALUATION, policy.resourceType());
    }

    @Test
    void tc02_nonEvidencePurposeIsDeniedWithoutStoreLookup() {
        var a = actor(UUID.randomUUID());
        var grant = policy.check(a, new ResourceRef(ResourceType.EVALUATION, UUID.randomUUID().toString()),
                FilePurpose.CV, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
        verifyNoInteractions(store);
    }

    @Test
    void tc03_missingEvaluationRootIsDenied() {
        UUID evalId = UUID.randomUUID();
        when(store.find(evalId, false)).thenReturn(null);
        var grant = policy.check(actor(UUID.randomUUID()), new ResourceRef(ResourceType.EVALUATION, evalId.toString()),
                FilePurpose.EVIDENCE, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
    }

    @Test
    void tc04_studentReadDeniedWhenResultEvaluationNotPublished() {
        UUID evalId = UUID.randomUUID(), caseId = UUID.randomUUID(), studentId = UUID.randomUUID(), schoolId = UUID.randomUUID();
        var root = new JdbcEvaluationStore.Root(evalId, caseId, 2L, null);
        var a = actor(studentId);
        when(store.find(evalId, false)).thenReturn(root);
        when(gradeAccess.caseRef(caseId)).thenReturn(new CaseRuntime.CaseRef(caseId, UUID.randomUUID(), studentId, schoolId, UUID.randomUUID(), UUID.randomUUID(), "ACTIVE", 1L));
        when(grades.result(a.authentication(), caseId)).thenReturn(StudentResultDto.hidden(caseId));
        var grant = policy.check(a, new ResourceRef(ResourceType.EVALUATION, evalId.toString()),
                FilePurpose.EVIDENCE, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
    }

    @Test
    void tc05_uploadOnSubmittedEvaluationThrows409StateConflict() {
        UUID evalId = UUID.randomUUID(), caseId = UUID.randomUUID(), mentorId = UUID.randomUUID(), schoolId = UUID.randomUUID();
        var now = Instant.now();
        var root = new JdbcEvaluationStore.Root(evalId, caseId, 3L, null);
        var c = new CaseRuntime.CaseRef(caseId, UUID.randomUUID(), UUID.randomUUID(), schoolId, UUID.randomUUID(), UUID.randomUUID(), "ACTIVE", 1L);
        var a = actor(mentorId);
        var dto = mock(EvaluationDto.class);
        when(dto.state()).thenReturn(EvaluationState.SUBMITTED);
        when(store.find(evalId, false)).thenReturn(root);
        when(store.find(evalId, true)).thenReturn(root);
        when(store.current(root)).thenReturn(dto);
        when(access.mentor(a.authentication(), caseId)).thenReturn(c);
        var ex = assertThrows(OperationFailure.class, () -> policy.check(a,
                new ResourceRef(ResourceType.EVALUATION, evalId.toString()), FilePurpose.EVIDENCE, Action.UPLOAD, now));
        assertEquals(409, ex.status);
        assertEquals("STATE_CONFLICT", ex.code);
    }

    @Test
    void tc06_mayReadFileAllowsUploaderOrAttachedEvidenceAndDeniesUnboundOtherMentor() {
        UUID evalId = UUID.randomUUID(), caseId = UUID.randomUUID(), uploader = UUID.randomUUID(), other = UUID.randomUUID();
        var root = new JdbcEvaluationStore.Root(evalId, caseId, 1L, null);
        var ref = new ResourceRef(ResourceType.EVALUATION, evalId.toString());
        when(store.find(evalId, false)).thenReturn(root);
        when(gradeAccess.caseRef(caseId)).thenReturn(new CaseRuntime.CaseRef(caseId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "ACTIVE", 1L));
        when(store.attached(evalId, "file-attached")).thenReturn(true);
        when(store.attached(evalId, "file-orphan")).thenReturn(false);

        assertTrue(policy.mayReadFile(actor(uploader), "file-orphan", uploader.toString(), ref, FilePurpose.EVIDENCE));
        assertTrue(policy.mayReadFile(actor(other), "file-attached", uploader.toString(), ref, FilePurpose.EVIDENCE));
        assertFalse(policy.mayReadFile(actor(other), "file-orphan", uploader.toString(), ref, FilePurpose.EVIDENCE));
    }
}
