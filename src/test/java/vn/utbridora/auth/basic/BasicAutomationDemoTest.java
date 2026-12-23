package vn.utbridora.auth.basic;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.fail;

class BasicAutomationDemoTest {
    @Test
    void intentionalFailureForJiraAutomation() {
        fail("INTENTIONAL TEST (UCCT-39): Verify automatic Jira Bug creation from Jenkins");
    }
}
