package vn.utbridora.auth.qa;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.ai.AiTaskPlannerClient;
import vn.utbridora.auth.modules.internship.ai.TaskPlanAnonymizer;

import static org.junit.jupiter.api.Assertions.*;

class AiTaskPlannerDateQaTest {

    private static AiTaskPlannerClient fallbackClient() {
        return new AiTaskPlannerClient("fallback", "", "", "", "", 5000);
    }

    private static TaskPlanAnonymizer.SanitizedInput sanitizedFor(String text) {
        var c1 = new TaskPlanAnonymizer.Candidate(UUID.fromString("00000000-0000-0000-0000-000000000001"), "SV 1", "Tran Minh", "UTB2026011", 0, 0, 0);
        var c2 = new TaskPlanAnonymizer.Candidate(UUID.fromString("00000000-0000-0000-0000-000000000002"), "SV 2", "Pham Hoa", "UTB2026012", 2, 0, 0);
        return TaskPlanAnonymizer.sanitize(text, List.of(c1, c2));
    }

    @Test
    void extractIsoDateDoesNotSwapMonthAndDay() {
        LocalDate today = LocalDate.of(2026, 5, 1);
        LocalDate defaultDue = LocalDate.of(2026, 5, 15);
        var res = fallbackClient().generate(
            sanitizedFor("- Hoàn thành báo cáo tích hợp hạn 2026-05-08"),
            "BALANCED", today, LocalDate.of(2026, 7, 1), defaultDue
        );

        assertEquals(1, res.tasks().size());
        assertEquals("2026-05-08", res.tasks().getFirst().dueDate(),
            "ISO-8601 date 2026-05-08 must not be parsed with swapped month/day");
    }

    @Test
    void extractIsoDateWithDayAboveTwelveIsNotDiscardedToFallback() {
        LocalDate today = LocalDate.of(2026, 5, 1);
        LocalDate defaultDue = LocalDate.of(2026, 5, 15);
        var res = fallbackClient().generate(
            sanitizedFor("- Hoàn thành tài liệu kiểm thử hạn 2026-05-25"),
            "BALANCED", today, LocalDate.of(2026, 7, 1), defaultDue
        );

        assertEquals(1, res.tasks().size());
        assertEquals("2026-05-25", res.tasks().getFirst().dueDate(),
            "ISO-8601 date 2026-05-25 must not be silently discarded to defaultDueDate");
    }

    @Test
    void extractDateSkipsDottedTechnologyVersionNumbersToFindRealDeadline() {
        LocalDate today = LocalDate.of(2026, 5, 1);
        LocalDate defaultDue = LocalDate.of(2026, 5, 15);

        var springRes = fallbackClient().generate(
            sanitizedFor("- Cài đặt Spring Boot 3.4.0 trước hạn 25/05/2026"),
            "BALANCED", today, LocalDate.of(2026, 7, 1), defaultDue
        );
        assertEquals("2026-05-25", springRes.tasks().getFirst().dueDate(),
            "Version number 3.4.0 must not be misinterpreted as a calendar date");

        var javaRes = fallbackClient().generate(
            sanitizedFor("- Nâng cấp Java 21.0 trước hạn 25/05/2026"),
            "BALANCED", today, LocalDate.of(2026, 7, 1), defaultDue
        );
        assertEquals("2026-05-25", javaRes.tasks().getFirst().dueDate(),
            "Version number 21.0 must not abort deadline parsing before 25/05/2026");
    }

    @Test
    void fallbackRespectsGroupAllStrategyExplicitPinningAndVietnamEndOfDay() {
        LocalDate today = LocalDate.of(2026, 5, 1);
        LocalDate defaultDue = LocalDate.of(2026, 5, 15);
        var res = fallbackClient().generate(
            sanitizedFor("- [Gấp] Thiết kế API đăng nhập cho SV_2\n- Viết tài liệu hướng dẫn"),
            "GROUP_ALL", today, LocalDate.of(2026, 7, 1), defaultDue
        );

        assertEquals("fallback", res.mode());
        assertEquals(2, res.tasks().size());
        assertEquals(List.of("SV_2"), res.tasks().get(0).assigneeTokens());
        assertEquals(List.of("SV_1", "SV_2"), res.tasks().get(1).assigneeTokens());
        assertEquals(Instant.parse("2026-05-15T10:00:00Z"), AiTaskPlannerClient.endOfDayVietnam(defaultDue));
    }
}
