package vn.utbridora.auth.files;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.files.FileContracts.FilePurpose;
import vn.utbridora.auth.files.FileContracts.ResourceRef;
import vn.utbridora.auth.files.FileContracts.ResourceType;
import vn.utbridora.auth.files.FileUploadPolicy.Policy;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class FileUploadPolicyQaTest {

    private static final String RES_ID = "11111111-1111-4111-8111-111111111111";

    private static FileStorage.Staged stagedBytes(byte[] bytes) {
        return new FileStorage.Staged() {
            @Override public long size() { return bytes.length; }
            @Override public String sha256() { return "0".repeat(64); }
            @Override public byte[] prefix(int limit) { return Arrays.copyOf(bytes, Math.min(bytes.length, limit)); }
            @Override public InputStream open() { return new ByteArrayInputStream(bytes); }
            @Override public void close() {}
        };
    }

    @Test
    void forResourceEnforcesAllValidPairsByteCapsAndRejectsMismatchedOrNullInputs() {
        long m2 = 2L * 1024 * 1024;
        long m5 = 5L * 1024 * 1024;
        long m10 = 10L * 1024 * 1024;
        long m20 = 20L * 1024 * 1024;

        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.STUDENT_PROFILE, RES_ID), FilePurpose.CV).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.STUDENT_PROFILE, RES_ID), FilePurpose.EVIDENCE).maximumBytes());
        assertEquals(m20, FileUploadPolicy.forResource(new ResourceRef(ResourceType.TASK_ASSIGNMENT, RES_ID), FilePurpose.SUBMISSION).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.WEEKLY_REPORT, RES_ID), FilePurpose.WEEKLY_REPORT).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.EVALUATION, RES_ID), FilePurpose.EVIDENCE).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION, RES_ID), FilePurpose.VERIFICATION).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.ORGANIZATION_APPLICATION, RES_ID), FilePurpose.VERIFICATION).maximumBytes());
        assertEquals(m5, FileUploadPolicy.forResource(new ResourceRef(ResourceType.IMPORT_JOB, RES_ID), FilePurpose.ROSTER_IMPORT).maximumBytes());
        assertEquals(m5, FileUploadPolicy.forResource(new ResourceRef(ResourceType.COHORT, RES_ID), FilePurpose.PLACEMENT_IMPORT).maximumBytes());
        assertEquals(m2, FileUploadPolicy.forResource(new ResourceRef(ResourceType.PARTNER_PROFILE, RES_ID), FilePurpose.PARTNER_MEDIA).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.REVIEW_CASE, RES_ID), FilePurpose.CONCERN_EVIDENCE).maximumBytes());
        assertEquals(m20, FileUploadPolicy.forResource(new ResourceRef(ResourceType.CONVERSATION, RES_ID), FilePurpose.CHAT_ATTACHMENT).maximumBytes());
        assertEquals(m20, FileUploadPolicy.forResource(new ResourceRef(ResourceType.ASSESSMENT_ATTEMPT, RES_ID), FilePurpose.ASSESSMENT_ANSWER).maximumBytes());
        assertEquals(m10, FileUploadPolicy.forResource(new ResourceRef(ResourceType.FREELANCE_APPLICATION, RES_ID), FilePurpose.FREELANCE_APPLICATION_EVIDENCE).maximumBytes());
        assertEquals(m20, FileUploadPolicy.forResource(new ResourceRef(ResourceType.FREELANCE_AGREEMENT, RES_ID), FilePurpose.FREELANCE_DELIVERY).maximumBytes());

        OperationFailure badPair1 = assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.forResource(new ResourceRef(ResourceType.COHORT, RES_ID), FilePurpose.ROSTER_IMPORT));
        assertEquals(422, badPair1.status);
        assertEquals("BUSINESS_VALIDATION", badPair1.code);

        OperationFailure badPair2 = assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.forResource(new ResourceRef(ResourceType.EVALUATION, RES_ID), FilePurpose.CV));
        assertEquals(422, badPair2.status);
        assertEquals("BUSINESS_VALIDATION", badPair2.code);

        assertEquals(400, assertThrows(OperationFailure.class, () -> FileUploadPolicy.forResource(null, FilePurpose.CV)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> FileUploadPolicy.forResource(new ResourceRef(null, RES_ID), FilePurpose.CV)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> FileUploadPolicy.forResource(new ResourceRef(ResourceType.STUDENT_PROFILE, RES_ID), null)).status);
    }

    @Test
    void nameNormalizesNfcStripsPathsAndEnforcesExact255UnicodeCodePointLimit() {
        assertEquals("\u00e9.pdf", FileUploadPolicy.name("C:\\dir\\sub/  e\u0301.pdf  "));

        String max255Emoji = "\uD83D\uDE80".repeat(255);
        assertEquals(510, max255Emoji.length());
        assertEquals(max255Emoji, FileUploadPolicy.name(max255Emoji));

        String over256Emoji = "\uD83D\uDE80".repeat(256);
        OperationFailure tooLong = assertThrows(OperationFailure.class, () -> FileUploadPolicy.name(over256Emoji));
        assertEquals(400, tooLong.status);
        assertEquals("SCHEMA_VALIDATION", tooLong.code);
    }

    @Test
    void nameRejectsBlankTraversalDotsControlCharsAndUnicodeLineSeparators() {
        List<String> invalid = Arrays.asList(
            null, "", "   ", ".", "..", "dir/.", "dir/..",
            "a\u0000b.pdf", "a\rb.pdf", "a\nb.pdf", "a\u2028b.pdf", "a\u2029b.pdf", "\u007f.pdf"
        );
        for (String bad : invalid) {
            OperationFailure err = assertThrows(OperationFailure.class, () -> FileUploadPolicy.name(bad),
                "Expected 400 SCHEMA_VALIDATION for filename");
            assertEquals(400, err.status);
            assertEquals("SCHEMA_VALIDATION", err.code);
        }
    }

    @Test
    void contentVerifiesExactPdfPngAndJpegMagicBytesAndMatchingExtensions() {
        Policy docPolicy = new Policy(10L * 1024 * 1024, FileUploadPolicy.DOCUMENTS);

        byte[] pdf7 = "%PDF-1.".getBytes(StandardCharsets.US_ASCII);
        byte[] pdf8 = "%PDF-1.7".getBytes(StandardCharsets.US_ASCII);
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(pdf7), docPolicy, "application/pdf", "doc.pdf", FilePurpose.CV)).status);
        assertDoesNotThrow(() -> FileUploadPolicy.content(stagedBytes(pdf8), docPolicy, "application/pdf", "doc.PDF", FilePurpose.CV));
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(pdf8), docPolicy, "application/pdf", "doc.png", FilePurpose.CV)).status);

        byte[] validPng = new byte[] {
            (byte) 137, 80, 78, 71, 13, 10, 26, 10,
            0, 0, 0, 13, 'I', 'H', 'D', 'R'
        };
        assertDoesNotThrow(() -> FileUploadPolicy.content(stagedBytes(validPng), docPolicy, "image/png", "img.PNG", FilePurpose.EVIDENCE));
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(Arrays.copyOf(validPng, 15)), docPolicy, "image/png", "img.png", FilePurpose.EVIDENCE)).status);
        byte[] badIhdrLen = validPng.clone();
        badIhdrLen[11] = 12;
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(badIhdrLen), docPolicy, "image/png", "img.png", FilePurpose.EVIDENCE)).status);

        byte[] validJpeg = new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0 };
        assertDoesNotThrow(() -> FileUploadPolicy.content(stagedBytes(validJpeg), docPolicy, "image/jpeg", "photo.jpg", FilePurpose.EVIDENCE));
        assertDoesNotThrow(() -> FileUploadPolicy.content(stagedBytes(validJpeg), docPolicy, "image/jpeg", "photo.JPEG", FilePurpose.EVIDENCE));
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(Arrays.copyOf(validJpeg, 3)), docPolicy, "image/jpeg", "photo.jpg", FilePurpose.EVIDENCE)).status);
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(validJpeg), docPolicy, "image/jpeg", "photo.png", FilePurpose.EVIDENCE)).status);
    }

    @Test
    void contentRejectsNullOrDisallowedMimeAndMapsStorageIoErrorTo503() {
        Policy mediaPolicy = new Policy(2L * 1024 * 1024, Set.of("image/png", "image/jpeg"));
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes(new byte[16]), mediaPolicy, null, "x.png", FilePurpose.PARTNER_MEDIA)).status);
        assertEquals(422, assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(stagedBytes("%PDF-1.7".getBytes(StandardCharsets.US_ASCII)), mediaPolicy, "application/pdf", "x.pdf", FilePurpose.PARTNER_MEDIA)).status);

        FileStorage.Staged failingStorage = new FileStorage.Staged() {
            @Override public long size() { return 16; }
            @Override public String sha256() { return "0".repeat(64); }
            @Override public byte[] prefix(int limit) throws IOException { throw new IOException("disk offline"); }
            @Override public InputStream open() throws IOException { throw new IOException("disk offline"); }
            @Override public void close() {}
        };
        OperationFailure ioErr = assertThrows(OperationFailure.class,
            () -> FileUploadPolicy.content(failingStorage, mediaPolicy, "image/png", "x.png", FilePurpose.PARTNER_MEDIA));
        assertEquals(503, ioErr.status);
        assertEquals("FILE_STORAGE_UNAVAILABLE", ioErr.code);
    }

    @Test
    void extensionMapsAllSupportedMimeTypesAndFallsBackToBin() {
        assertEquals("pdf", FileUploadPolicy.extension("application/pdf"));
        assertEquals("png", FileUploadPolicy.extension("image/png"));
        assertEquals("jpg", FileUploadPolicy.extension("image/jpeg"));
        assertEquals("zip", FileUploadPolicy.extension("application/zip"));
        assertEquals("csv", FileUploadPolicy.extension("text/csv"));
        assertEquals("txt", FileUploadPolicy.extension("text/plain"));
        assertEquals("doc", FileUploadPolicy.extension("application/msword"));
        assertEquals("docx", FileUploadPolicy.extension("application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
        assertEquals("xlsx", FileUploadPolicy.extension("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
        assertEquals("pptx", FileUploadPolicy.extension("application/vnd.openxmlformats-officedocument.presentationml.presentation"));
        assertEquals("bin", FileUploadPolicy.extension("application/octet-stream"));
    }
}
