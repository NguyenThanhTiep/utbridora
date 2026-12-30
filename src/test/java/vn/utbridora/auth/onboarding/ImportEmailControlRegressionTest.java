package vn.utbridora.auth.onboarding;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import vn.utbridora.auth.files.TabularFileReader;
import static org.junit.jupiter.api.Assertions.*;

class ImportEmailControlRegressionTest {
    private static ImportRowValidator.Validated row(String email) {
        var cells = List.of("SV001", email, "Student Name", "IT", "TERM").stream()
                .map(TabularFileReader.Cell::text).toList();
        return ImportRowValidator.validate(new TabularFileReader.Table(
                List.of("studentCode", "email", "fullName", "majorCode", "termCode"),
                List.of(new TabularFileReader.Row(2, cells))), "school", "TERM", Set.of("IT")).getFirst();
    }
    @ParameterizedTest
    @ValueSource(ints = {0, 9, 10, 13, 31, 127, 128, 133, 159})
    void isoControlsAreRejectedBeforeWhitespaceTrimmingAtEveryPosition(int codePoint) {
        String control = Character.toString(codePoint);
        for (String email : List.of(control + "student@ut.edu.vn", "stu" + control + "dent@ut.edu.vn", "student@ut.edu.vn" + control)) {
            var result = row(email);
            assertEquals("INVALID", result.validationState(), "ISO control " + codePoint);
            assertEquals(List.of("EMAIL_INVALID"), result.errorCodes());
            assertNull(result.sourceData().email());
        }
    }
    @Test void normalSpacesAreTrimmedAndValidEmailIsLowercased() {
        var result = row("  Student@UT.EDU.VN  ");
        assertEquals("VALID", result.validationState());
        assertTrue(result.errorCodes().isEmpty());
        assertEquals("student@ut.edu.vn", result.sourceData().email());
    }
}
