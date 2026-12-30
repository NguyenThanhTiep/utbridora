package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.Found;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.TaxpayerStatus;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TaxAssessmentMissingIdentityRegressionTest {
    private final TaxAuthorityLookupPort lookup = mock(TaxAuthorityLookupPort.class);
    private TaxAssessmentEngine engine() {
        Instant now = Instant.parse("2026-12-30T08:00:00Z");
        when(lookup.lookup("0100109106")).thenReturn(new Found("0100109106", "ABC", "123 Le Loi",
                "Tax Office", TaxpayerStatus.ACTIVE, "Active", "provider", now));
        return new TaxAssessmentEngine(lookup, Clock.fixed(now, ZoneOffset.UTC));
    }
    @ParameterizedTest
    @CsvSource(value = {"NULL|123 Le Loi", "ABC|NULL"}, delimiter = '|', nullValues = "NULL")
    void eitherMissingIdentityFieldPreventsAConfirmedMatch(String name, String address) {
        var result = engine().assess("0100109106", name, address);
        assertEquals(TaxAssessmentView.Verdict.UNVERIFIED_OFFLINE, result.verdict());
        assertEquals(TaxAssessmentView.LookupStatus.FOUND, result.lookupStatus());
        assertEquals("provider", result.provider());
        if (name != null) assertTrue(result.nameMatch().matches());
        if (address != null) assertTrue(result.addressMatch().matches());
    }
    @Test void completeIdentityStillDistinguishesMatchFromMismatch() {
        var service = engine();
        assertEquals(TaxAssessmentView.Verdict.MATCHED_ACTIVE, service.assess("0100109106", "ABC", "123 Le Loi").verdict());
        var mismatch = service.assess("0100109106", "XYZ", "999 Other Road");
        assertEquals(TaxAssessmentView.Verdict.INFO_MISMATCH, mismatch.verdict());
        assertTrue(mismatch.mismatchedFields().containsAll(java.util.List.of("registeredName", "address")));
    }
}
