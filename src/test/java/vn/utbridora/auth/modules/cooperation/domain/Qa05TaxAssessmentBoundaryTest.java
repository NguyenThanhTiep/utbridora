package vn.utbridora.auth.modules.cooperation.domain;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class Qa05TaxAssessmentBoundaryTest {
    @Test void similarAddressesWithDifferentWardNumbersCannotBeAccepted() {
        var match = VietnameseBusinessTextNormalizer.address(
            "123 Duong Minh Hoa, Phuong 1, Quan 3, TP HCM",
            "123 Duong Minh Hoa, Phuong 2, Quan 3, TP HCM");
        assertFalse(match.matches());
        assertTrue(match.score() < 85);
    }
}

