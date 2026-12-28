package vn.utbridora.auth;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.partner.PartnerProfiles;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

class Qa01InboxIT extends Qa01BrowserFixture {
    @Test void notificationBrowser() throws Exception {
        var fixture = new LinkedHashMap<String, String>();
        for (int i = 1; i <= 4; i++) {
            String alice = notificationAccount();
            fixture.put("alice" + i, alice);
            seedNotice(alice, "QA notice Alice one");
            seedNotice(alice, "QA notice Alice two");
        }
        String categorized = notificationAccount();
        fixture.put("alice5", categorized);
        seedNotice(categorized,"QA category target","network");
        seedNotice(categorized,"QA network untouched","network");
        seedNotice(categorized,"QA task untouched","tasks");
        String bob = notificationAccount();
        fixture.put("bob", bob);
        seedNotice(bob, "QA notice Bob one");
        runBrowser("notification", fixture);
    }
}
