
package vn.utbridora.auth.qa;

import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;

import vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class SchoolSharingPolicyQaTest {

    // TC01: Accept valid profile fields
    @Test
    void acceptsValidProfileFields() {
        assertDoesNotThrow(() ->
            SchoolSharingPolicyService.fields(
                List.of("majorCode", "skills", "projects"), false
            )
        );
    }

    // TC02: Accept all 10 supported MVP fields
    @Test
    void acceptsAllTenSupportedFields() {
        assertDoesNotThrow(() ->
            SchoolSharingPolicyService.fields(
                List.of(
                    "displayName", "studentCode", "majorCode",
                    "skills", "projects", "certificates",
                    "cv", "evidence", "email", "phone"
                ), false
            )
        );
    }

    // TC03: Reject null list
    @Test
    void rejectsNullFieldList() {
        assertFailure(null, true, 400, "SCHEMA_VALIDATION");
    }

    // TC04: Reject null element
    @Test
    void rejectsNullFieldElement() {
        assertFailure(
            Arrays.asList("skills", null),
            true, 400, "SCHEMA_VALIDATION"
        );
    }

    // TC05: Reject duplicate fields
    @Test
    void rejectsDuplicateFields() {
        assertFailure(
            List.of("skills", "skills"),
            true, 400, "SCHEMA_VALIDATION"
        );
    }

    // TC06: Reject more than 12 fields
    @Test
    void rejectsThirteenFields() {
        assertFailure(
            List.of(
                "displayName", "studentCode", "majorCode",
                "skills", "projects", "certificates",
                "cv", "evidence", "email", "phone",
                "gpa", "transcript", "extraField"
            ),
            true, 400, "SCHEMA_VALIDATION"
        );
    }

    // TC07: Accept empty list when allowed
    @Test
    void acceptsEmptyListWhenAllowed() {
        assertDoesNotThrow(() ->
            SchoolSharingPolicyService.fields(List.of(), true)
        );
    }

    // TC08: Reject empty list when not allowed
    @Test
    void rejectsEmptyListWhenNotAllowed() {
        assertFailure(
            List.of(), false, 400, "SCHEMA_VALIDATION"
        );
    }

    // TC09: Reject reserved GPA field
    @Test
    void rejectsUnsupportedGpaField() {
        assertFailure(
            List.of("gpa"),
            true, 422, "PROFILE_FIELD_UNSUPPORTED"
        );
    }

    // TC10: Reject reserved transcript field
    @Test
    void rejectsUnsupportedTranscriptField() {
        assertFailure(
            List.of("transcript"),
            true, 422, "PROFILE_FIELD_UNSUPPORTED"
        );
    }

    // TC11: Reject unknown field
    @Test
    void rejectsUnknownProfileField() {
        assertFailure(
            List.of("unknownField"),
            true, 422, "PROFILE_FIELD_UNSUPPORTED"
        );
    }

    // TC12: Reject incorrect field capitalization
    @Test
    void rejectsIncorrectFieldCapitalization() {
        assertFailure(
            List.of("DisplayName"),
            true, 422, "PROFILE_FIELD_UNSUPPORTED"
        );
    }

    private static void assertFailure(
        List<String> fields,
        boolean emptyAllowed,
        int expectedStatus,
        String expectedCode
    ) {
        OperationFailure failure = assertThrows(
            OperationFailure.class,
            () -> SchoolSharingPolicyService.fields(
                fields, emptyAllowed
            )
        );

        assertEquals(expectedStatus, failure.status);
        assertEquals(expectedCode, failure.code);
    }
}
