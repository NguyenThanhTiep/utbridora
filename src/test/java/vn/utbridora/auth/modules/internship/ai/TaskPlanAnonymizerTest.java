package vn.utbridora.auth.modules.internship.ai;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class TaskPlanAnonymizerTest {

    @Test
    void redactsStudentNamesCodesEmailsPhonesIdsAndUrlSecrets() {
        UUID c1 = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID c2 = UUID.fromString("00000000-0000-4000-8000-000000000002");
        var candidates = List.of(
            new TaskPlanAnonymizer.Candidate(c1, "Nguyễn Văn An", "Nguyễn Văn An", "SYN23010001", 2, 0, 0),
            new TaskPlanAnonymizer.Candidate(c2, "Sinh viên 2", null, null, 0, 0, 0)
        );
        String raw = "Giao Nguyễn Văn An (mã SYN23010001, email an.nguyen@example.vn, sdt 0912345678, cccd 079201012345) "
            + "kiểm tra link https://demo.local/file?token=secret123&x=1; Nguyen Van An gửi báo cáo.";

        var sanitized = TaskPlanAnonymizer.sanitize(raw, candidates);

        assertFalse(sanitized.sanitizedText().contains("Nguyễn Văn An"));
        assertFalse(sanitized.sanitizedText().contains("Nguyen Van An"));
        assertFalse(sanitized.sanitizedText().contains("SYN23010001"));
        assertFalse(sanitized.sanitizedText().contains("an.nguyen@example.vn"));
        assertFalse(sanitized.sanitizedText().contains("0912345678"));
        assertFalse(sanitized.sanitizedText().contains("079201012345"));
        assertFalse(sanitized.sanitizedText().contains("secret123"));
        assertTrue(sanitized.sanitizedText().contains("SV_1"));
        assertTrue(sanitized.sanitizedText().contains("[EMAIL]"));
        assertTrue(sanitized.sanitizedText().contains("[PHONE]"));
        assertTrue(sanitized.sanitizedText().contains("[ID]"));
        assertTrue(sanitized.sanitizedText().contains("[REDACTED]"));
        assertTrue(sanitized.redactedCount() >= 5);

        String restored = TaskPlanAnonymizer.detokenizeText("Phân công cho SV_1 và SV_2 do tải nhẹ", sanitized.byToken());
        assertEquals("Phân công cho Nguyễn Văn An và Sinh viên 2 do tải nhẹ", restored);
    }

    @Test
    void fallbackPlannerSplitsVietnameseTasksAndBalancesWorkload() {
        UUID c1 = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID c2 = UUID.fromString("00000000-0000-4000-8000-000000000002");
        var sanitized = TaskPlanAnonymizer.sanitize(
            "- Làm API đăng nhập (ưu tiên cao, hạn 24/12)\n- Viết tài liệu hướng dẫn (ưu tiên thấp)",
            List.of(
                new TaskPlanAnonymizer.Candidate(c1, "Sinh viên 1", null, null, 3, 0, 0),
                new TaskPlanAnonymizer.Candidate(c2, "Sinh viên 2", null, null, 0, 0, 0)
            )
        );
        var client = new AiTaskPlannerClient(vn.utbridora.auth.ai.AiTestConnections.disabled());
        var result = client.generate("synthetic-actor", "synthetic-scope", sanitized, "BALANCED", LocalDate.of(2026, 12, 18), LocalDate.of(2027, 1, 31), LocalDate.of(2026, 12, 25), () -> {});

        assertEquals("fallback", result.mode());
        assertEquals(2, result.tasks().size());
        assertEquals("HIGH", result.tasks().get(0).priority());
        assertEquals("2026-12-24", result.tasks().get(0).dueDate());
        assertEquals(List.of("SV_2"), result.tasks().get(0).assigneeTokens());
        assertEquals("LOW", result.tasks().get(1).priority());
    }

    @Test
    void redactsContextualNamesStudentCodesTaxIdsSecretsAndRespectsExternalSwitch() {
        String text = "Liên hệ anh Trần Minh Tuấn (MSSV: B2101234, MST: 0301234567, sđt 0912 345 678) "
            + "hoặc mentor Phạm Hoàng Nam tại 192.168.1.50 với password: MySecret99 và Bearer abcdefghijklmnop1234. "
            + "Giao SV_1 hoàn thiện báo cáo.";

        var redacted = TaskPlanAnonymizer.redactGenericPii(text);

        assertFalse(redacted.text().contains("Trần Minh Tuấn"));
        assertFalse(redacted.text().contains("Phạm Hoàng Nam"));
        assertFalse(redacted.text().contains("B2101234"));
        assertFalse(redacted.text().contains("0301234567"));
        assertFalse(redacted.text().contains("0912 345 678"));
        assertFalse(redacted.text().contains("192.168.1.50"));
        assertFalse(redacted.text().contains("MySecret99"));
        assertFalse(redacted.text().contains("abcdefghijklmnop1234"));
        assertTrue(redacted.text().contains("SV_1"));
        assertTrue(redacted.text().contains("[PERSON]"));
        assertTrue(redacted.text().contains("[CODE]"));
        assertTrue(redacted.text().contains("[TAX_ID]"));
        assertTrue(redacted.text().contains("[PHONE]"));
        assertTrue(redacted.text().contains("[IP]"));
        assertTrue(redacted.text().contains("[REDACTED]"));
        assertTrue(redacted.count() >= 7);

        UUID c1 = UUID.fromString("00000000-0000-4000-8000-000000000001");
        var sanitized = TaskPlanAnonymizer.sanitize("- Hoàn thiện tài liệu", List.of(
            new TaskPlanAnonymizer.Candidate(c1, "Sinh viên 1", null, null, 0, 0, 0)
        ));
        var lockedClient = new AiTaskPlannerClient(vn.utbridora.auth.ai.AiTestConnections.disabled());
        var result = lockedClient.generate("synthetic-actor", "synthetic-scope", sanitized, "BALANCED", LocalDate.of(2026, 12, 18), null, LocalDate.of(2026, 12, 25), () -> {});
        assertEquals("fallback", result.mode());
        assertTrue(result.note().contains("đang tắt"));
    }

    @Test
    void balancesByPriorityWeightAndSupportsRoundRobinRotation() {
        UUID c1 = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID c2 = UUID.fromString("00000000-0000-4000-8000-000000000002");
        var client = new AiTaskPlannerClient(vn.utbridora.auth.ai.AiTestConnections.disabled());

        var equalLoad = TaskPlanAnonymizer.sanitize(
            "- Việc nhẹ 1 (ưu tiên thấp)\n- Việc nặng chính (ưu tiên cao)\n- Việc nhẹ 2 (ưu tiên thấp)",
            List.of(
                new TaskPlanAnonymizer.Candidate(c1, "Sinh viên 1", null, null, 0, 0, 0, 0),
                new TaskPlanAnonymizer.Candidate(c2, "Sinh viên 2", null, null, 0, 0, 0, 0)
            )
        );
        var weighted = client.generate("synthetic-actor", "synthetic-scope", equalLoad, "BALANCED", LocalDate.of(2026, 12, 19), LocalDate.of(2027, 1, 31), LocalDate.of(2026, 12, 25), () -> {});
        assertEquals(3, weighted.tasks().size());
        String highOwner = weighted.tasks().get(1).assigneeTokens().getFirst();
        String low1Owner = weighted.tasks().get(0).assigneeTokens().getFirst();
        String low2Owner = weighted.tasks().get(2).assigneeTokens().getFirst();
        assertNotEquals(highOwner, low1Owner);
        assertEquals(low1Owner, low2Owner);

        var skewedBacklog = TaskPlanAnonymizer.sanitize(
            "- Báo cáo dữ liệu tuần này\n- Chuẩn bị slide thuyết trình",
            List.of(
                new TaskPlanAnonymizer.Candidate(c1, "Sinh viên 1", null, null, 7, 1, 2, 20),
                new TaskPlanAnonymizer.Candidate(c2, "Sinh viên 2", null, null, 0, 0, 0, 0)
            )
        );
        var rotated = client.generate("synthetic-actor", "synthetic-scope", skewedBacklog, "ROUND_ROBIN", LocalDate.of(2026, 12, 19), LocalDate.of(2027, 1, 31), LocalDate.of(2026, 12, 25), () -> {});
        assertEquals(2, rotated.tasks().size());
        assertNotEquals(rotated.tasks().get(0).assigneeTokens().getFirst(), rotated.tasks().get(1).assigneeTokens().getFirst());
    }
}
