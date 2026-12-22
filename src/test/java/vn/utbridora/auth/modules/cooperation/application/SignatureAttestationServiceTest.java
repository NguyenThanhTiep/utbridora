package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.api.SignatureCheckView;
import vn.utbridora.auth.modules.cooperation.integration.*;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Purpose;
import vn.utbridora.auth.modules.cooperation.integration.RevocationChecker.Result;
import vn.utbridora.auth.modules.cooperation.integration.RevocationChecker.Status;
import static org.junit.jupiter.api.Assertions.*;

class SignatureAttestationServiceTest {
    static final Instant now = Instant.parse("2026-12-08T03:00:00Z");
    static final DemoSignatureAuthority demo = new DemoSignatureAuthority();
    static final Set<java.security.cert.TrustAnchor> anchors = Set.of(new java.security.cert.TrustAnchor(demo.certificate(), null));
    static final SignatureAttestationService service = service();

    static SignatureAttestationService service() {
        return new SignatureAttestationService(null, null, null, new SignatureVerificationProperties("mock", "", ""),
            new SignatureVerificationConfiguration.SignatureTrust(Set.of(), demo),
            new RevocationChecker(null, Clock.fixed(now, ZoneOffset.UTC), demo.certificate(), Duration.ZERO), Clock.fixed(now, ZoneOffset.UTC));
    }
    static PdfSignatureInspector.Inspection signedRegistration(String id) {
        String code = service.code(Purpose.ORGANIZATION_REGISTRATION, id);
        var fields = new AttestationPdf.Fields(code, "Công ty TNHH Mẫu Đức Hưng", "0300000025", "Quản trị nền tảng UT.Bridora", id,
            "Nguyễn Văn A", "hr@example.test", now);
        return PdfSignatureInspector.inspect(service.demoSigned(Purpose.ORGANIZATION_REGISTRATION, fields).content(), anchors, code, "0300000025", now);
    }
    static SignatureCheckView view(Result revocation, boolean mock) {
        return SignatureAttestationService.view("6f5865fd-0000-4000-8000-000000000010", 1, mock ? "MOCK" : "LIVE", null, "file-1", "phieu.pdf",
            now, signedRegistration("6f5865fd-0000-4000-8000-000000000010"), revocation, mock, now);
    }
    static SignatureCheckView.Check check(SignatureCheckView view, String key) {
        return view.checks().stream().filter(item -> item.key().equals(key)).findFirst().orElseThrow();
    }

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
        var result = PdfSignatureInspector.inspect(file.content(), anchors, code, "0300000025", now);
        assertTrue(result.valid());
        assertFalse(PdfSignatureInspector.inspect(file.content(), anchors, service.code(Purpose.SCHOOL_VERIFICATION, id), "0300000025", now).codePresent());
        assertEquals("phieu-xac-nhan-" + code + "-DA-KY-THU-DEMO.pdf", file.fileName());
    }
    @Test void everyCheckIsCountedByPurposeAndResult() {
        var counted = service();
        var registry = new io.micrometer.core.instrument.simple.SimpleMeterRegistry();
        counted.meters(registry);
        var view = counted.checkEvidence(Purpose.ORGANIZATION_REGISTRATION, "6f5865fd-0000-4000-8000-000000000003", 1, java.util.List.of(), "0300000025", false);
        assertEquals("NOT_PROVIDED", view.status());
        assertEquals(1, registry.get("utbridora.signature.checks").tag("purpose", "ORGANIZATION_REGISTRATION").tag("result", "NOT_PROVIDED").counter().count());
    }
    @Test void demoSignaturePassesSixPlainChecksInReadingOrder() {
        var view = view(new Result(Status.GOOD, null, "DEMO"), true);
        assertEquals("VALID", view.status());
        assertTrue(view.revocationChecked());
        assertEquals(now, view.submittedAt());
        assertEquals(List.of("TAX_CODE", "TRUSTED_ISSUER", "INTEGRITY", "CERTIFICATE_VALIDITY", "REVOCATION", "ATTESTATION_CODE"),
            view.checks().stream().map(SignatureCheckView.Check::key).toList());
        assertTrue(view.checks().stream().allMatch(item -> item.state().equals("PASS") && item.passed()));
        for (String text : java.util.stream.Stream.concat(view.checks().stream().map(SignatureCheckView.Check::label), view.reasons().stream()).toList())
            assertFalse(text.contains("OCSP") || text.contains("CRL") || text.contains("chứng thư"), text);
    }
    @Test void anUnansweredRevocationQuestionKeepsTheSignatureValidWithANote() {
        var view = view(Result.UNKNOWN, false);
        assertEquals("VALID", view.status());
        assertFalse(view.revocationChecked());
        assertEquals("UNKNOWN", check(view, "REVOCATION").state());
        assertFalse(check(view, "REVOCATION").passed());
        assertTrue(view.reasons().stream().anyMatch(reason -> reason.startsWith("Chưa hỏi được đơn vị cấp")));
    }
    @Test void aRevocationBeforeTheSubmissionInvalidatesTheSignature() {
        var view = view(new Result(Status.REVOKED, now.minus(Duration.ofDays(2)), "OCSP"), false);
        assertEquals("INVALID", view.status());
        assertEquals("FAIL", check(view, "REVOCATION").state());
        assertEquals("Chữ ký số đã bị đơn vị cấp thu hồi", check(view, "REVOCATION").label());
        assertEquals("MST trong chữ ký số trùng với MST công ty đã khai", check(view, "TAX_CODE").label());
        assertEquals(List.of("Đơn vị cấp cho biết chữ ký số này đã bị thu hồi từ ngày 06/12/2026, trước lúc công ty nộp tệp."), view.reasons());
    }
    @Test void aRevocationAfterTheSubmissionKeepsTheSubmittedSignatureValid() {
        var view = view(new Result(Status.REVOKED, now.plus(Duration.ofDays(3)), "CRL"), false);
        assertEquals("VALID", view.status());
        assertEquals("PASS", check(view, "REVOCATION").state());
        assertTrue(view.reasons().getFirst().contains("sau lúc công ty nộp tệp, nên phiếu đã nộp vẫn hợp lệ"));
    }
}
