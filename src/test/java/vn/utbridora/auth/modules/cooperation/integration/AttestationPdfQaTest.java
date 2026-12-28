package vn.utbridora.auth.modules.cooperation.integration;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.GregorianCalendar;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.DemoStamp;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Fields;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Purpose;

import static org.junit.jupiter.api.Assertions.*;

class AttestationPdfQaTest {

    private static final String CODE = "UTB-ATT-2026-XYZ9";
    private static final Instant CREATED_AT = Instant.parse("2026-10-15T08:30:00Z");

    private static Fields sampleFields(Instant createdAt, String enterpriseName) {
        return new Fields(
            CODE,
            enterpriseName,
            "0300000025",
            "Đại học Giao thông vận tải TP.HCM",
            "11111111-1111-4111-8111-111111111111",
            "Nguyễn Văn An",
            "an.nguyen@example.com",
            createdAt
        );
    }

    @Test
    void renderProducesSingleA4PageWithUncompressedAttestationMetadata() throws Exception {
        byte[] bytes = AttestationPdf.render(sampleFields(CREATED_AT, "Công ty TNHH UT.Bridora"), null);
        String rawAscii = new String(bytes, StandardCharsets.ISO_8859_1);
        assertTrue(rawAscii.contains(CODE), "Uncompressed PDF bytes must contain attestation code directly");

        try (PDDocument doc = Loader.loadPDF(bytes)) {
            assertEquals(1, doc.getNumberOfPages());
            PDRectangle mediaBox = doc.getPage(0).getMediaBox();
            assertEquals(PDRectangle.A4.getWidth(), mediaBox.getWidth(), 0.5f);
            assertEquals(PDRectangle.A4.getHeight(), mediaBox.getHeight(), 0.5f);

            var info = doc.getDocumentInformation();
            assertEquals(CODE, info.getSubject());
            assertEquals("UTBridora-attestation " + CODE, info.getKeywords());
            assertEquals("UT.Bridora", info.getCreator());
            assertEquals(CODE, info.getCustomMetadataValue("UTBridoraAttestationCode"));
            assertEquals(
                GregorianCalendar.from(CREATED_AT.atZone(ZoneOffset.UTC)).getTimeInMillis(),
                info.getCreationDate().getTimeInMillis()
            );
        }
    }

    @Test
    void twoArgRenderDefaultsToSchoolVerificationAndDiffersFromOrganizationRegistration() throws Exception {
        Fields fields = sampleFields(CREATED_AT, "Công ty Cổ phần Công nghệ Việt");
        byte[] schoolPdf = AttestationPdf.render(fields, null);
        byte[] orgPdf = AttestationPdf.render(fields, null, Purpose.ORGANIZATION_REGISTRATION);

        String schoolText;
        String orgText;
        try (PDDocument d1 = Loader.loadPDF(schoolPdf); PDDocument d2 = Loader.loadPDF(orgPdf)) {
            schoolText = new PDFTextStripper().getText(d1);
            orgText = new PDFTextStripper().getText(d2);
        }

        assertTrue(schoolText.contains("hồ sơ xác minh doanh nghiệp theo trường"));
        assertTrue(schoolText.contains("Trường nhận hồ sơ"));
        assertTrue(schoolText.contains("Mã hồ sơ xác minh"));
        assertFalse(schoolText.contains("Nơi nhận hồ sơ"));

        assertTrue(orgText.contains("hồ sơ đăng ký tổ chức"));
        assertTrue(orgText.contains("Nơi nhận hồ sơ"));
        assertTrue(orgText.contains("Mã hồ sơ đăng ký"));
        assertFalse(orgText.contains("Trường nhận hồ sơ"));
    }

    @Test
    void realSignatureBoxAndDemoStampRenderDistinctSectionsAndDemoMetadata() throws Exception {
        Fields fields = sampleFields(CREATED_AT, "Công ty Demo");
        byte[] realPdf = AttestationPdf.render(fields, null);
        DemoStamp demo = new DemoStamp(Instant.parse("2026-10-15T10:15:00Z"), "Trần Minh Đức", "0300000025-001");
        byte[] demoPdf = AttestationPdf.render(fields, demo);

        String realText;
        String demoText;
        try (PDDocument d1 = Loader.loadPDF(realPdf); PDDocument d2 = Loader.loadPDF(demoPdf)) {
            realText = new PDFTextStripper().getText(d1);
            demoText = new PDFTextStripper().getText(d2);
        }

        assertTrue(realText.contains("Ký số vào tệp này bằng chứng thư số"));
        assertFalse(realText.contains("BẢN KÝ THỬ"));

        assertTrue(demoText.contains("BẢN KÝ THỬ BẰNG CHỨNG THƯ DEMO"));
        assertTrue(demoText.contains("Trần Minh Đức (DEMO)"));
        assertTrue(demoText.contains("0300000025-001"));
        assertTrue(demoText.contains("15/10/2026 17:15"));
    }

    @Test
    void formatsVietnamTimezoneCrossYearRolloverWhileKeepingUtcPdfCreationDate() throws Exception {
        Instant utcNewYearsEve = Instant.parse("2026-12-31T17:05:00Z");
        byte[] bytes = AttestationPdf.render(sampleFields(utcNewYearsEve, "Doanh nghiệp Giao thừa"), null);

        try (PDDocument doc = Loader.loadPDF(bytes)) {
            String text = new PDFTextStripper().getText(doc);
            assertTrue(text.contains("01/01/2027 00:05 (giờ Việt Nam)"));
            assertEquals(
                GregorianCalendar.from(utcNewYearsEve.atZone(ZoneOffset.UTC)).getTimeInMillis(),
                doc.getDocumentInformation().getCreationDate().getTimeInMillis()
            );
        }
    }

    @Test
    void normalizesNfdVietnameseReplacesUnsupportedGlyphsAndHandlesNullFields() throws Exception {
        Fields edgeFields = new Fields(
            CODE,
            "Co\u0302ng ty\tCo\u0302\u0309 pha\u0302\u0300n \uD83D\uDE80 \u682A\u5F0F",
            "0300000025",
            null,
            "ver-001",
            null,
            "  contact@example.com  ",
            CREATED_AT
        );
        byte[] bytes = AttestationPdf.render(edgeFields, null);

        try (PDDocument doc = Loader.loadPDF(bytes)) {
            assertEquals(1, doc.getNumberOfPages());
            String text = new PDFTextStripper().getText(doc);
            assertTrue(text.contains("Công ty Cổ phần"));
            assertTrue(text.contains("?"));
            assertTrue(text.contains("contact@example.com"));
        }
    }

    @Test
    void clipsLongUnspacedEnterpriseAndDemoSignerNamesWithoutOverflowingSinglePage() throws Exception {
        String longToken = "X".repeat(120);
        Fields fields = sampleFields(CREATED_AT, longToken);
        DemoStamp demo = new DemoStamp(CREATED_AT, "S".repeat(120), "0300000025");

        byte[] bytes = AttestationPdf.render(fields, demo);
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            assertEquals(1, doc.getNumberOfPages());
            String text = new PDFTextStripper().getText(doc);
            assertTrue(text.contains("XXXXXXXX"));
            assertFalse(text.contains(longToken), "Long unspaced token must be clipped to fit column width");
        }
    }
}
