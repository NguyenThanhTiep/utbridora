package vn.utbridora.auth.modules.cooperation.integration;

import java.nio.charset.StandardCharsets;
import java.security.cert.TrustAnchor;
import java.time.Instant;
import java.util.Set;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class PdfSignatureInspectorTest {
    static final DemoSignatureAuthority demo = new DemoSignatureAuthority();
    static final Set<TrustAnchor> anchors = Set.of(new TrustAnchor(demo.certificate(), null));
    static final Instant now = Instant.parse("2026-12-05T03:00:00Z");
    static final AttestationPdf.Fields fields = new AttestationPdf.Fields("UTB-AB12-CD34", "Công ty TNHH Mẫu Đức Hưng", "0300000025",
        "Trường Đại học Bách khoa - Đại học Quốc gia Thành phố Hồ Chí Minh", "0ea719b5-09c4-4d08-8db0-7953c7e464be", "Nguyễn Văn A", "hr@example.test", now);

    static byte[] signed(String taxCode) {
        byte[] pdf = AttestationPdf.render(fields, new AttestationPdf.DemoStamp(now, "Công ty TNHH Mẫu Đức Hưng", taxCode));
        return demo.signPdf(pdf, "Công ty TNHH Mẫu Đức Hưng", taxCode, now);
    }

    @Test void validDemoSignatureCarriesTheDeclaredTaxCode() {
        var result = PdfSignatureInspector.inspect(signed("0300000025"), anchors, "UTB-AB12-CD34", "0300000025", now);
        assertTrue(result.valid());
        assertEquals("0300000025", result.certificateTaxCode());
        assertEquals("Công ty TNHH Mẫu Đức Hưng (DEMO)", result.signerName());
        assertNotNull(result.signedAt());
    }
    @Test void anyChangeAfterSigningBreaksIntegrity() {
        byte[] pdf = signed("0300000025");
        String text = new String(pdf, StandardCharsets.ISO_8859_1);
        int at = text.indexOf("UTB-AB12-CD34");
        pdf[at + 12] = '5';
        var result = PdfSignatureInspector.inspect(pdf, anchors, "UTB-AB12-CD35", "0300000025", now);
        assertTrue(result.signed()); assertFalse(result.intact()); assertFalse(result.valid());
    }
    @Test void signatureOfAnotherCompanyDoesNotMatchTheDeclaredTaxCode() {
        var result = PdfSignatureInspector.inspect(signed("0101248141"), anchors, "UTB-AB12-CD34", "0300000025", now);
        assertTrue(result.intact()); assertFalse(result.taxCodeMatches()); assertFalse(result.valid());
    }
    @Test void attestationOfAnotherVerificationIsRejected() {
        var result = PdfSignatureInspector.inspect(signed("0300000025"), anchors, "UTB-ZZ99-YY88", "0300000025", now);
        assertTrue(result.intact()); assertFalse(result.codePresent()); assertFalse(result.valid());
    }
    @Test void untrustedIssuerIsRejected() {
        var result = PdfSignatureInspector.inspect(signed("0300000025"), Set.of(), "UTB-AB12-CD34", "0300000025", now);
        assertTrue(result.intact()); assertFalse(result.trusted()); assertFalse(result.valid());
    }
    @Test void validityIsJudgedWhenTheFileWasSubmittedNotAtTheClaimedSigningTime() {
        // The DEMO certificate expires 30 days after signing; a file received 40 days later must not pass on its claimed date.
        var late = PdfSignatureInspector.inspect(signed("0300000025"), anchors, "UTB-AB12-CD34", "0300000025", now.plus(java.time.Duration.ofDays(40)));
        assertTrue(late.intact()); assertFalse(late.validAtSubmission()); assertFalse(late.valid());
        assertTrue(late.trusted(), "an expired certificate is still issued by the same authority");
    }
    @Test void aSigningTimeLaterThanTheSubmissionIsRejected() {
        var result = PdfSignatureInspector.inspect(signed("0300000025"), anchors, "UTB-AB12-CD34", "0300000025", now.minus(java.time.Duration.ofMinutes(30)));
        assertTrue(result.trusted()); assertFalse(result.validAtSubmission()); assertFalse(result.valid());
    }
    @Test void aTrustedSignatureNamesItsIssuerForTheRevocationQuestion() {
        var trusted = PdfSignatureInspector.inspect(signed("0300000025"), anchors, "UTB-AB12-CD34", "0300000025", now);
        assertEquals(demo.certificate(), trusted.issuer());
        assertEquals(trusted.serialNumber(), trusted.certificate().getSerialNumber().toString(16).toUpperCase(java.util.Locale.ROOT));
        assertNull(PdfSignatureInspector.inspect(signed("0300000025"), Set.of(), "UTB-AB12-CD34", "0300000025", now).issuer());
    }
    @Test void unsignedAttestationIsNotASignatureButCarriesItsCode() {
        byte[] blank = AttestationPdf.render(fields, null);
        var result = PdfSignatureInspector.inspect(blank, anchors, "UTB-AB12-CD34", "0300000025", now);
        assertFalse(result.signed()); assertFalse(result.valid());
        assertTrue(new String(blank, StandardCharsets.ISO_8859_1).contains("UTB-AB12-CD34"));
    }
}
