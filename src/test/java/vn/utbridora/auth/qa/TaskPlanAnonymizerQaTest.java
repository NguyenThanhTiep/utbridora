package vn.utbridora.auth.qa;

import java.text.Normalizer;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.ai.TaskPlanAnonymizer;

import static org.junit.jupiter.api.Assertions.*;

class TaskPlanAnonymizerQaTest {

    @Test
    void redactGenericPiiMasksUppercaseVietnamesePasswordLabels() {
        var upper = TaskPlanAnonymizer.redactGenericPii("Thông tin đăng nhập MẬT KHẨU: TopSecret99");
        assertFalse(upper.text().contains("TopSecret99"),
            "Uppercase Vietnamese password label 'MẬT KHẨU:' leaked plaintext secret: " + upper.text());
        assertTrue(upper.text().contains("[REDACTED]"),
            "Expected [REDACTED] marker for uppercase Vietnamese password: " + upper.text());
        assertTrue(upper.count() >= 1);

        var mixed = TaskPlanAnonymizer.redactGenericPii("Mật Khẩu: AnotherSecret88");
        assertFalse(mixed.text().contains("AnotherSecret88"),
            "Mixed-case Vietnamese password label 'Mật Khẩu:' leaked plaintext secret: " + mixed.text());
    }

    @Test
    void redactGenericPiiClassifiesUppercaseVietnameseTaxIdLabelAsTaxId() {
        var result = TaskPlanAnonymizer.redactGenericPii("Hồ sơ doanh nghiệp MÃ SỐ THUẾ: 0301234567");
        assertTrue(result.text().contains("[TAX_ID]"),
            "Expected uppercase 'MÃ SỐ THUẾ: 0301234567' to be redacted as [TAX_ID] instead of: " + result.text());
        assertFalse(result.text().contains("0301234567"));
    }

    @Test
    void sanitizeRedactsNfdEncodedVietnameseStudentNames() {
        UUID caseId = UUID.randomUUID();
        var candidate = new TaskPlanAnonymizer.Candidate(
            caseId, "Sinh viên 1", "Nguyễn Văn An", "UTB2026001", 1, 0, 0
        );
        String nfdName = Normalizer.normalize("Nguyễn Văn An", Normalizer.Form.NFD);
        String rawText = "Phân công anh " + nfdName + " triển khai màn hình báo cáo tuần.";

        var sanitized = TaskPlanAnonymizer.sanitize(rawText, List.of(candidate));
        assertFalse(sanitized.sanitizedText().contains(nfdName),
            "NFD-encoded Vietnamese student name leaked unredacted: " + sanitized.sanitizedText());
        assertTrue(sanitized.sanitizedText().contains("SV_1"),
            "Expected NFD Vietnamese student name to be replaced by SV_1: " + sanitized.sanitizedText());
        assertTrue(sanitized.redactedCount() >= 1);
    }

    @Test
    void anonymizerMasksUrlSecretsPrivateIpsAndDetokenizesCaseInsensitively() {
        var urlRes = TaskPlanAnonymizer.redactGenericPii("Callback https://demo.utbridora.vn/hook?api_key=abc123xyz&ok=1 from 192.168.1.25:8080");
        assertFalse(urlRes.text().contains("abc123xyz"));
        assertTrue(urlRes.text().contains("[REDACTED]"));
        assertTrue(urlRes.text().contains("[IP]"));

        UUID caseId = UUID.randomUUID();
        var candidate = new TaskPlanAnonymizer.Candidate(caseId, "SV nhóm A", "Lê Minh Khoa", "UTB2026002", 0, 0, 0);
        var sanitized = TaskPlanAnonymizer.sanitize("Giao task cho Lê Minh Khoa", List.of(candidate));
        assertTrue(sanitized.sanitizedText().contains("SV_1"));
        assertEquals("Giao task cho SV nhóm A", TaskPlanAnonymizer.detokenizeText("Giao task cho sv_1", sanitized.byToken()));
    }
}
