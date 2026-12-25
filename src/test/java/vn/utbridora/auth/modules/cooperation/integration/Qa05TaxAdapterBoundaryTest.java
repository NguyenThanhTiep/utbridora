package vn.utbridora.auth.modules.cooperation.integration;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.*;
import static org.junit.jupiter.api.Assertions.*;

class Qa05TaxAdapterBoundaryTest {
    @Test void unknownBranchAndInvalidChecksumNeverReturnActiveMockRecord() {
        var adapter = new MockTaxAuthorityAdapter(Clock.fixed(Instant.EPOCH, ZoneOffset.UTC));
        for (String code : new String[]{"0101248141-999", "0101248142-001", "0101248141-000"}) {
            var result = assertInstanceOf(NotFound.class, adapter.lookup(code));
            assertEquals(code, result.taxCode());
            assertEquals("mock", result.provider());
        }
    }
}

