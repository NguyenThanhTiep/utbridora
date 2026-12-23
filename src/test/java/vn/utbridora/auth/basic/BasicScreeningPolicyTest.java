package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.screening.ScreeningAnswerPolicy;
import vn.utbridora.auth.screening.ScreeningInputs;
import vn.utbridora.auth.screening.ScreeningStore;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class BasicScreeningPolicyTest {

    @Test
    void answerValidationEnforcesStrictTextHttpsUrlAndUniqueFilesRules() {
        Map<String, Object> textAns = ScreeningInputs.answer(Map.of("kind", "TEXT", "text", "Candidate written response"));
        assertEquals("TEXT", textAns.get("kind"));
        assertThrows(OperationFailure.class, () -> ScreeningInputs.answer(Map.of("kind", "TEXT", "text", "   ")));

        Map<String, Object> urlInput = new LinkedHashMap<>();
        urlInput.put("kind", "URL");
        urlInput.put("url", "https://github.com/NguyenThanhTiep/utbridora");
        urlInput.put("note", "Repository link");
        assertEquals("URL", ScreeningInputs.answer(urlInput).get("kind"));

        Map<String, Object> httpUrl = new LinkedHashMap<>();
        httpUrl.put("kind", "URL");
        httpUrl.put("url", "http://insecure.example.com/demo");
        httpUrl.put("note", null);
        assertThrows(OperationFailure.class, () -> ScreeningInputs.answer(httpUrl));

        Map<String, Object> userInfoUrl = new LinkedHashMap<>();
        userInfoUrl.put("kind", "URL");
        userInfoUrl.put("url", "https://user:pass@example.com/demo");
        userInfoUrl.put("note", null);
        assertThrows(OperationFailure.class, () -> ScreeningInputs.answer(userInfoUrl));

        String f1 = UUID.randomUUID().toString();
        Map<String, Object> filesInput = new LinkedHashMap<>();
        filesInput.put("kind", "FILES");
        filesInput.put("fileIds", List.of(f1));
        filesInput.put("note", null);
        assertEquals(List.of(f1), ScreeningInputs.answer(filesInput).get("fileIds"));

        Map<String, Object> dupFiles = new LinkedHashMap<>();
        dupFiles.put("kind", "FILES");
        dupFiles.put("fileIds", List.of(f1, f1));
        dupFiles.put("note", null);
        assertThrows(OperationFailure.class, () -> ScreeningInputs.answer(dupFiles));
    }

    @Test
    void screeningTemplateAssignmentAndInviteValidateBoundsAndChoices() {
        UUID entId = UUID.randomUUID();
        UUID schoolId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant from = Instant.parse("2026-12-23T00:00:00Z");
        Instant until = Instant.parse("2026-12-30T00:00:00Z");

        assertDoesNotThrow(() -> new ScreeningInputs.Template("Java Test", "Solve tasks", 60, "FILES", List.of("Clarity"), entId, schoolId));
        assertThrows(OperationFailure.class, () -> new ScreeningInputs.Template("Too Short", "Solve", 10, "TEXT", List.of("Clarity"), entId, schoolId));
        assertThrows(OperationFailure.class, () -> new ScreeningInputs.Template("Too Long", "Solve", 481, "TEXT", List.of("Clarity"), entId, schoolId));

        var assignment = new ScreeningInputs.Assignment(userId, List.of("MANAGE", "ASSESS"), from, until, "DEC-01");
        assertEquals(List.of("ASSESS", "MANAGE"), assignment.capabilities());
        assertThrows(OperationFailure.class, () -> new ScreeningInputs.Assignment(userId, List.of("UNKNOWN"), from, until, "DEC-01"));

        assertDoesNotThrow(() -> new ScreeningInputs.Invite(UUID.randomUUID(), 1L, 1L, 5));
        assertThrows(OperationFailure.class, () -> new ScreeningInputs.Invite(UUID.randomUUID(), 1L, 1L, 6));
    }

    @Test
    void screeningStoreCasAndStateGuardsThrow409Conflicts() {
        Map<String, Object> row = Map.of("version", 3L, "state", "IN_PROGRESS");

        assertDoesNotThrow(() -> ScreeningStore.cas(row, 3L));
        OperationFailure versionConflict = assertThrows(OperationFailure.class, () -> ScreeningStore.cas(row, 2L));
        assertEquals(409, versionConflict.status);
        assertEquals("VERSION_CONFLICT", versionConflict.code);

        assertDoesNotThrow(() -> ScreeningStore.state(row, "IN_PROGRESS", "SUPPLEMENT_IN_PROGRESS"));
        OperationFailure stateConflict = assertThrows(OperationFailure.class, () -> ScreeningStore.state(row, "SUBMITTED"));
        assertEquals(409, stateConflict.status);
        assertEquals("STATE_CONFLICT", stateConflict.code);
    }

    @Test
    void screeningAnswerPolicyRejectsNonAssessmentAnswerPurpose() {
        ScreeningStore store = mock(ScreeningStore.class);
        ScreeningAnswerPolicy policy = new ScreeningAnswerPolicy(store);

        assertEquals(ResourceType.ASSESSMENT_ATTEMPT, policy.resourceType());
        var grant = policy.check(null, new ResourceRef(ResourceType.ASSESSMENT_ATTEMPT, "att-1"), FilePurpose.CV, Action.UPLOAD, Instant.now());
        assertFalse(grant.authorization().allowed());
    }
}
