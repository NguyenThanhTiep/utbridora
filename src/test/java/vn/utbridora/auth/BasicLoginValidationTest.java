
package vn.utbridora.auth;

import org.junit.jupiter.api.AfterAll;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import vn.utbridora.auth.api.ApiDtos.Login;

@DisplayName("UCCT-40 - Kiem thu dang nhap")
class BasicLoginValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void setup() {
        factory = Validation
                .buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void cleanup() {
        factory.close();
    }

    private void assertInvalid(
            String email,
            String password,
            String field) {

        var violations = validator.validate(
                new Login(email, password));

        assertTrue(violations.stream().anyMatch(
                error -> error.getPropertyPath()
                        .toString().equals(field)),
                "Expected validation error: " + field);
    }

    @Test
    void validLoginInputIsAccepted() {
        var result = validator.validate(
                new Login("qa@example.test",
                          "TestPassword123!"));

        assertTrue(result.isEmpty());
    }

    @Test
    void emptyEmailIsRejected() {
        assertInvalid("", "TestPassword123!", "email");
    }

    @Test
    void malformedEmailIsRejected() {
        assertInvalid("invalid-email",
                "TestPassword123!", "email");
    }

    @Test
    void missingEmailIsRejected() {
        assertInvalid(null, "TestPassword123!", "email");
    }

    @Test
    void emptyPasswordIsRejected() {
        assertInvalid("qa@example.test", "", "password");
    }

    @Test
    void whitespacePasswordIsRejected() {
        assertInvalid("qa@example.test", "   ", "password");
    }

    @Test
    void missingPasswordIsRejected() {
        assertInvalid("qa@example.test", null, "password");
    }

    @Test
    void excessivelyLongPasswordIsRejected() {
        assertInvalid("qa@example.test",
                "a".repeat(1001), "password");
    }
}
