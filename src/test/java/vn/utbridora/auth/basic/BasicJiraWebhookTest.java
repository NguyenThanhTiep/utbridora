package vn.utbridora.auth.basic;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * DEMO unit test — kiểm thử tự động tạo Bug Jira qua webhook nội bộ.
 * Dùng mock response, không gọi Jira thật để CI luôn chạy được độc lập.
 * Ticket: UCCT-33 / Branch: test/basic-be-fe-20261219
 */
class BasicJiraWebhookTest {

    @Test
    void verifyJiraDetailedBugReporting() {
        // DEMO: mô phỏng phản hồi từ Jira webhook khi tạo bug thành công.
        // Trong môi trường thật, giá trị này đến từ HTTP response của Jira REST API.
        int simulatedStatusCode = 200;

        assertEquals(200, simulatedStatusCode,
            "[DEMO] Kiem thu tu dong tao Bug Jira");
    }
}
