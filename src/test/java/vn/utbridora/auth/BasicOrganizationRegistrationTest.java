
package vn.utbridora.auth;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import vn.utbridora.auth.core.PasswordPolicy;
import vn.utbridora.auth.onboarding.OrganizationJson;
import vn.utbridora.auth.operations.OperationFailure;

@DisplayName("UCCT-41 - Kiem thu dang ky")
class BasicOrganizationRegistrationTest {

    private void assertInvalidRegistration(String json) {
        OperationFailure error = assertThrows(
                OperationFailure.class,
                () -> OrganizationJson.input(
                        json, "RegisterInput"));

        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01: Email dang ky hop le
    @Test
    void validRegistrationEmailIsAccepted() {
        var result = OrganizationJson.input(
                "{\"email\":\"qa@example.test\"}",
                "RegisterInput");

        assertEquals("qa@example.test",
                result.get("email").asString());
    }

    // TC02: Bo trong email
    @Test
    void emptyRegistrationEmailIsRejected() {
        assertInvalidRegistration("{\"email\":\"\"}");
    }

    // TC03: Email sai dinh dang
    @Test
    void invalidEmailFormatIsRejected() {
        assertInvalidRegistration(
                "{\"email\":\"invalid-email\"}");
    }

    // TC04: Thieu truong email
    @Test
    void missingEmailIsRejected() {
        assertInvalidRegistration("{}");
    }

    // TC05: Chuan hoa email
    @Test
    void emailIsNormalized() {
        var result = OrganizationJson.input(
                "{\"email\":\" QA@EXAMPLE.TEST \"}",
                "RegisterInput");

        assertEquals("qa@example.test",
                result.get("email").asString());
    }

    // TC06: Khong cho tu khai bao quyen ADMIN
    @Test
    void unexpectedRoleFieldIsRejected() {
        assertInvalidRegistration(
                "{\"email\":\"qa@example.test\","
                + "\"role\":\"ADMIN\"}");
    }

    // TC07: Mat khau hop le
    @Test
    void validPasswordIsAccepted() {
        assertDoesNotThrow(
                () -> PasswordPolicy.requireValid(
                        "TestPassword123!"));
    }

    // TC08: Mat khau qua ngan
    @Test
    void shortPasswordIsRejected() {
        assertThrows(
                IllegalArgumentException.class,
                () -> PasswordPolicy.requireValid(
                        "Short123"));
    }

    // TC09: Mat khau dung 72 byte
    @Test
    void passwordAt72BytesIsAccepted() {
        assertDoesNotThrow(
                () -> PasswordPolicy.requireValid(
                        "a".repeat(72)));
    }

    // TC10: Mat khau vuot qua 72 byte
    @Test
    void passwordExceeding72BytesIsRejected() {
        assertThrows(
                IllegalArgumentException.class,
                () -> PasswordPolicy.requireValid(
                        "a".repeat(73)));
    }

    // TC11: Mat khau Unicode vuot gioi han byte
    @Test
    void unicodePasswordExceeding72BytesIsRejected() {
        assertThrows(
                IllegalArgumentException.class,
                () -> PasswordPolicy.requireValid(
                        "\u00E1".repeat(37)));
    }

    // TC12: Token xac thuc sai dinh dang
    @Test
    void invalidVerificationTokenIsRejected() {

        String json = """
                {
                  "token": "invalid-token",
                  "displayName": "QA Tester",
                  "newPassword": "TestPassword123!"
                }
                """;

        OperationFailure error = assertThrows(
                OperationFailure.class,
                () -> OrganizationJson.input(
                        json, "VerifyEmailInput"));

        assertEquals(400, error.status);
    }
}
