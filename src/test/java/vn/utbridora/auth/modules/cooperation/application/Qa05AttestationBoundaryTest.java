package vn.utbridora.auth.modules.cooperation.application;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.integration.*;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Purpose;
import static org.junit.jupiter.api.Assertions.*;

class Qa05AttestationBoundaryTest {
    @Test void attestationCodeIsBoundToTheRecordWithinTheSamePurpose() {
        var demo = new DemoSignatureAuthority();
        var service = new SignatureAttestationService(null, null, null,
            new SignatureVerificationProperties("mock", "", ""),
            new SignatureVerificationConfiguration.SignatureTrust(Set.of(), demo),
            Clock.fixed(Instant.EPOCH, ZoneOffset.UTC));
        String first = service.code(Purpose.ORGANIZATION_REGISTRATION, "6f5865fd-0000-4000-8000-000000000001");
        String second = service.code(Purpose.ORGANIZATION_REGISTRATION, "6f5865fd-0000-4000-8000-000000000002");
        assertNotEquals(first, second);
        assertEquals(first, service.code(Purpose.ORGANIZATION_REGISTRATION, "6f5865fd-0000-4000-8000-000000000001"));
    }
}

