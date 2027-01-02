package vn.utbridora.auth.basic;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import vn.utbridora.auth.core.PasswordPolicy;
import static org.junit.jupiter.api.Assertions.*;

class BasicPasswordPolicyTest {
    @ParameterizedTest @NullAndEmptySource @ValueSource(strings = {"12345678901", "界界界界界界界界界界界界界界界界界界界界界界界界界"})
    void AUTH_RESET_03_06_rejectsShortOrOver72BytePassword(String password) {
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid(password));
    }
    static String[] validPasswords() {
        return new String[]{"Abcdef12345!", "a".repeat(72), "界".repeat(24), "😀".repeat(12), "  Abcdef12345!  "};
    }
    @ParameterizedTest @MethodSource("validPasswords")
    void AUTH_RESET_04_05_acceptsCodePointAndUtf8Boundaries(String password) {
        assertDoesNotThrow(() -> PasswordPolicy.requireValid(password));
    }
    @ParameterizedTest @ValueSource(ints = {11, 19})
    void rejectsTooFewCodePointsOrTooManyUtf8BytesEvenForEmoji(int repeats) {
        assertThrows(IllegalArgumentException.class, () -> PasswordPolicy.requireValid("😀".repeat(repeats)));
    }
}
