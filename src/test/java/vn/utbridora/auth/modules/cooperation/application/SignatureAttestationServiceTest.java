package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.integration.*;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Purpose;
import static org.junit.jupiter.api.Assertions.*;

class SignatureAttestationServiceTest {
    static final Instant now = Instant.parse("2026-12-08T03:00:00Z");
    static final DemoSignatureAuthority demo = new DemoSignatureAuthority();
    static final SignatureAttestationService service = new SignatureAttestationService(null, null, null,
        new SignatureVerificationProperties("mock", "", ""), new SignatureVerificationConfiguration.SignatureTrust(Set.of(), demo),
        Clock.fixed(now, ZoneOffset.UTC));

    @Test void eachPurposeHasItsOwnCodeForTheSameRecord() {
        String id = "6f5865fd-0000-4000-8000-000000000001";
        String school = service.code(Purpose.SCHOOL_VERIFICATION, id), registration = service.code(Purpose.ORGANIZATION_REGISTRATION, id);
        assertTrue(school.matches("UTB-[A-Z2-9]{4}-[A-Z2-9]{4}"));
        assertTrue(registration.matches("UTB-[A-Z2-9]{4}-[A-Z2-9]{4}"));
        assertNotEquals(school, registration);
        assertEquals(school, service.code(Purpose.SCHOOL_VERIFICATION, id));
    }
    @Test void demoSignedRegistrationAttestationPassesEveryCheck() {
        String id = "6f5865fd-0000-4000-8000-000000000002", code = service.code(Purpose.ORGANIZATION_REGISTRATION, id);
        var fields = new AttestationPdf.Fields(code, "Công ty TNHH Mẫu Đức Hưng", "0300000025", "Quản trị nền tảng UT.Bridora", id,
            "Nguyễn Văn A", "hr@example.test", now);
        var file = service.demoSigned(Purpose.ORGANIZATION_REGISTRATION, fields);
        var result = PdfSignatureInspector.inspect(file.content(), Set.of(new java.security.cert.TrustAnchor(demo.certificate(), null)), code, "0300000025", now);
        assertTrue(result.valid());
        assertFalse(PdfSignatureInspector.inspect(file.content(), Set.of(new java.security.cert.TrustAnchor(demo.certificate(), null)),
            service.code(Purpose.SCHOOL_VERIFICATION, id), "0300000025", now).codePresent());
        assertEquals("phieu-xac-nhan-" + code + "-DA-KY-THU-DEMO.pdf", file.fileName());
    }
    @Test void everyCheckIsCountedByPurposeAndResult() {
        var counted = new SignatureAttestationService(null, null, null, new SignatureVerificationProperties("mock", "", ""),
            new SignatureVerificationConfiguration.SignatureTrust(Set.of(), demo), Clock.fixed(now, ZoneOffset.UTC));
        var registry = new io.micrometer.core.instrument.simple.SimpleMeterRegistry();
        counted.meters(registry);
        var view = counted.checkEvidence(Purpose.ORGANIZATION_REGISTRATION, "6f5865fd-0000-4000-8000-000000000003", 1, java.util.List.of(), "0300000025", false);
        assertEquals("NOT_PROVIDED", view.status());
        assertEquals(1, registry.get("utbridora.signature.checks").tag("purpose", "ORGANIZATION_REGISTRATION").tag("result", "NOT_PROVIDED").counter().count());
    }
}
