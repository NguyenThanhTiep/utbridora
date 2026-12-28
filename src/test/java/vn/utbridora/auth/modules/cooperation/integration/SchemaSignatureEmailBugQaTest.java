package vn.utbridora.auth.modules.cooperation.integration;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.bouncycastle.asn1.x500.X500Name;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailParseException;
import org.springframework.mail.javamail.JavaMailSender;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.onboarding.OrganizationJson;
import vn.utbridora.auth.tokens.EmailService;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SchemaSignatureEmailBugQaTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void pdfSignatureInspectorHandlesOversizedByteRangeNumbersWithoutNumberFormatException() {
        byte[] craftedPdf = "/ByteRange [0 99999999999999999999 0 0]".getBytes(StandardCharsets.ISO_8859_1);
        PdfSignatureInspector.Inspection inspection = assertDoesNotThrow(() ->
            PdfSignatureInspector.inspect(craftedPdf, List.of(), "CODE-1", "0300000025", Instant.now()),
            "Untrusted PDF bytes with huge /ByteRange number must return unsigned instead of throwing NumberFormatException");
        assertFalse(inspection.signed());
    }

    @Test
    void pdfSignatureInspectorHandlesLongOverflowByteRangeWithoutArrayIndexOutOfBounds() {
        byte[] overflowPdf = "A</ByteRange [0 1 9223372036854775807 10]".getBytes(StandardCharsets.ISO_8859_1);
        PdfSignatureInspector.Inspection inspection = assertDoesNotThrow(() ->
            PdfSignatureInspector.inspect(overflowPdf, List.of(), "CODE-1", "0300000025", Instant.now()),
            "Crafted /ByteRange causing signed long overflow must return unsigned instead of ArrayIndexOutOfBoundsException");
        assertFalse(inspection.signed());
    }

    @Test
    void pdfSignatureInspectorDoesNotTruncateTwelveDigitIdIntoTenDigitEnterpriseTaxCode() {
        X500Name personalIdSubject = new X500Name("CN=Demo, UID=MST:030000002599");
        assertNull(PdfSignatureInspector.taxCode(personalIdSubject),
            "12-digit identifier MST:030000002599 must not be silently truncated to 10-digit enterprise MST 0300000025");

        X500Name invalidBranchSubject = new X500Name("CN=Demo, UID=MST:0300000025-0019");
        assertNull(PdfSignatureInspector.taxCode(invalidBranchSubject),
            "4-digit branch suffix MST:0300000025-0019 must not be silently truncated to 0300000025-001");
    }

    @Test
    void organizationJsonAnyOfHandlesNonDateStringWithoutLeakingDateTimeParseException() throws Exception {
        var schema = JSON.readTree("{\"anyOf\":[{\"type\":\"string\",\"format\":\"date\"},{\"type\":\"string\",\"const\":\"TBD\"}]}");
        var value = JSON.readTree("\"TBD\"");
        assertDoesNotThrow(() -> OrganizationJson.validate(value, schema),
            "OrganizationJson.validate anyOf must catch DateTimeParseException so second branch const=TBD matches");
    }

    @Test
    void organizationJsonRejectsObjectWithoutPropertiesSchemaWithIllegalArgumentNotNpe() throws Exception {
        var schema = JSON.readTree("{\"type\":\"object\"}");
        var value = JSON.readTree("{\"x\":1}");
        assertThrows(IllegalArgumentException.class, () -> OrganizationJson.validate(value, schema),
            "Object schema without 'properties' must reject unknown key with IllegalArgumentException instead of NullPointerException");
    }

    @Test
    void emailServiceNetworkNoticeRejectsNonUuidThirtySixDashPath() {
        JavaMailSender sender = mock(JavaMailSender.class);
        EmailService service = new EmailService(sender, "https://utbridora.example.com", "noreply@utbridora.example.com");
        String malformedLink = "/partners/review-cases/------------------------------------";

        assertThrows(MailParseException.class,
            () -> service.networkNotice("user@example.com", UUID.randomUUID().toString(), malformedLink),
            "networkNotice must enforce canonical UUID format and reject 36-dash non-UUID path");
    }
}
