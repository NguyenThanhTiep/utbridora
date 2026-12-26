package vn.utbridora.auth.modules.internship.api;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.*;

class CoordinationIssueInputQaTest {

    private static final UUID CASE_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000001");

    private static final UUID OWNER_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000002");

    private static CreateCoordinationIssue create(String description) {
        return new CreateCoordinationIssue(
                CASE_ID, IssueCategory.DELAY,
                description, OWNER_ID);
    }

    private static UpdateCoordinationIssue update(
            Long version, IssueState state) {
        return new UpdateCoordinationIssue(version, state);
    }

    private static void assertSchemaRejected(Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01
    @Test
    void rejectsNullCaseId() {
        assertSchemaRejected(() -> new CreateCoordinationIssue(
                null, IssueCategory.DELAY, "Issue", OWNER_ID));
    }

    // TC02
    @Test
    void rejectsNullCategory() {
        assertSchemaRejected(() -> new CreateCoordinationIssue(
                CASE_ID, null, "Issue", OWNER_ID));
    }

    // TC03
    @Test
    void rejectsNullOwnerUserId() {
        assertSchemaRejected(() -> new CreateCoordinationIssue(
                CASE_ID, IssueCategory.DELAY, "Issue", null));
    }

    // TC04
    @Test
    void rejectsNullDescription() {
        assertSchemaRejected(() -> create(null));
    }

    // TC05
    @Test
    void rejectsEmptyDescription() {
        assertSchemaRejected(() -> create(""));
    }

    // TC06
    @Test
    void acceptsMinimumOneCharacterDescription() {
        assertEquals("A", create("A").description());
    }

    // TC07
    @Test
    void acceptsDescriptionWith4999AsciiCharacters() {
        String description = "A".repeat(4999);
        assertEquals(description, create(description).description());
    }

    // TC08
    @Test
    void acceptsDescriptionWith5000AsciiCharacters() {
        String description = "A".repeat(5000);
        assertEquals(description, create(description).description());
    }

    // TC09
    @Test
    void rejectsDescriptionWith5001AsciiCharacters() {
        assertSchemaRejected(() -> create("A".repeat(5001)));
    }

    // TC10
    @Test
    void acceptsDescriptionWith5000UnicodeCodePoints() {
        String description = "\uD83D\uDE00".repeat(5000);
        assertEquals(5000,
                description.codePointCount(0, description.length()));
        assertEquals(description, create(description).description());
    }

    // TC11
    @Test
    void rejectsDescriptionWith5001UnicodeCodePoints() {
        String description = "\uD83D\uDE00".repeat(5001);
        assertEquals(5001,
                description.codePointCount(0, description.length()));
        assertSchemaRejected(() -> create(description));
    }

    // TC12
    @Test
    void rejectsNullExpectedVersion() {
        assertSchemaRejected(
                () -> update(null, IssueState.IN_PROGRESS));
    }

    // TC13
    @Test
    void rejectsNegativeExpectedVersion() {
        assertSchemaRejected(
                () -> update(-1L, IssueState.IN_PROGRESS));
    }

    // TC14
    @Test
    void rejectsExpectedVersionAboveMaximum() {
        assertSchemaRejected(
                () -> update(9007199254740992L, IssueState.IN_PROGRESS));
    }

    // TC15
    @Test
    void rejectsNullUpdateState() {
        assertSchemaRejected(() -> update(1L, null));
    }

    // TC16
    @Test
    void rejectsOpenUpdateState() {
        assertSchemaRejected(() -> update(1L, IssueState.OPEN));
    }

    // TC17
    @Test
    void acceptsInProgressWithValidVersion() {
        var result = update(1L, IssueState.IN_PROGRESS);
        assertEquals(Long.valueOf(1L), result.expectedVersion());
        assertEquals(IssueState.IN_PROGRESS, result.state());
    }

    // TC18
    @Test
    void acceptsResolvedWithValidVersion() {
        var result = update(2L, IssueState.RESOLVED);
        assertEquals(Long.valueOf(2L), result.expectedVersion());
        assertEquals(IssueState.RESOLVED, result.state());
    }
}
