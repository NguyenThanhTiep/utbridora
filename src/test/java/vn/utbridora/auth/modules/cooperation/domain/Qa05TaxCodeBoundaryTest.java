package vn.utbridora.auth.modules.cooperation.domain;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class Qa05TaxCodeBoundaryTest {
    @Test void normalizesUnicodeSeparatorsIdempotentlyWithoutRepairingChecksum() {
        String normalized = TaxCodeValidator.normalize(" 0101\u00a0248141\u2011 999 ");
        assertEquals("0101248141-999", normalized);
        assertEquals(normalized, TaxCodeValidator.normalize(normalized));
        assertTrue(TaxCodeValidator.validate(normalized).validEnterprise());
        assertFalse(TaxCodeValidator.validate("0101248142-999").validEnterprise());
        assertFalse(TaxCodeValidator.validate("0101248141-1000").validEnterprise());
    }
}

