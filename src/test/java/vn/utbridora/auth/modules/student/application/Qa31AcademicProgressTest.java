package vn.utbridora.auth.modules.student.application;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.student.application.StudentEligibilityService.AcademicProgressInput;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class Qa31AcademicProgressTest {
    @Test
    void AP01_acceptsBothInclusiveBoundaries() {
        accepts(1, "0");
        accepts(1, "1000");
        accepts(12, "0");
        accepts(12, "1000");
    }

    @Test
    void AP02_rejectsYearsOutsideTheInclusiveRange() {
        rejects(0, "30");
        rejects(13, "30");
    }

    @Test
    void AP03_rejectsCreditsOutsideTheInclusiveRange() {
        rejects(2, "-0.01");
        rejects(2, "1000.01");
    }

    @Test
    void AP04_checksPrecisionAfterIgnoringTrailingZeros() {
        accepts(2, "1.2300");
        rejects(2, "1.231");
    }

    @Test
    void AP05_allowsEitherAcademicFieldToBeOmitted() {
        accepts(2, null);
        accepts(null, "30.50");
        accepts(null, null);
    }

    private static void accepts(Integer year, String credits) {
        var input = new AcademicProgressInput(year, credits == null ? null : new BigDecimal(credits));
        assertDoesNotThrow(input::validate);
    }

    private static void rejects(Integer year, String credits) {
        var input = new AcademicProgressInput(year, new BigDecimal(credits));
        var failure = assertThrows(OperationFailure.class, input::validate);
        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.code);
    }
}
