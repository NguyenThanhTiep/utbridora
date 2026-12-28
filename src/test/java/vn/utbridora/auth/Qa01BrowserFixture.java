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

@TestPropertySource(properties = {
    "app.notification-center.enabled=true",
    "app.notification-center.worker-enabled=false",
    "app.notification-center.mail-enabled=false"
})
abstract class Qa01BrowserFixture extends PartnerDirectoryFixture {





    protected void seedNotice(String email, String title) {
        seedNotice(email,title,"account");
    }

    protected void seedNotice(String email, String title, String category) {
        String user = WorkflowValues.actor(auth(email));
        String id = key();
        jdbc.update("""
            INSERT INTO notification_center_items(id,recipient_id,event_key,source_type,source_id,category,resource_type,resource_id,title,message,created_at)
            VALUES(?,?,?,'AUDIT',?,?,'SELF',?,?, 'Synthetic QA notification',UTC_TIMESTAMP(6))
            """, id, user, "QA-" + id, id, category, user, title);
    }

    protected String notificationAccount() {
        String email = account();
        jdbc.update("INSERT INTO memberships(id,user_id,role,active,created_at,updated_at) VALUES(?,?,'ADMIN',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
            key(), WorkflowValues.actor(auth(email)));
        return email;
    }

    protected void linkStudent(School school, String roster, String user, String term, String termCode, String major, JsonNode catalog) {
        jdbc.update("INSERT INTO student_roster_terms(roster_id,term_id,major_code,catalog_version) VALUES(?,?,?,?)",
            roster, term, major, catalog.get("catalogVersion").asString());
        jdbc.update("""
            INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,approved_by,approved_at,school_approved,created_at)
            VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(6),true,UTC_TIMESTAMP(6))
            """, key(), roster, termCode, user, school.org(), term, WorkflowValues.actor(school.actor()));
    }

    protected record School(Authentication actor, String org, Number mandate, HttpClient session, String email) {}

    protected School school() throws Exception {
        String email = account();
        Authentication owner = auth(email);
        String org = activated(owner, administrator(), true).get("targetOrganizationId").toString();
        owner = auth(email);
        var mandates = (List<?>) organizationAuthority.own(owner, 0, 25).get("content");
        Number mandate = (Number) ((Map<?, ?>) mandates.getFirst()).get("version");
        return new School(owner, org, mandate, login(email), email);
    }

    protected HttpClient login(String email) throws Exception {
        var client = HttpClient.newBuilder().cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL)).build();
        var response = post(client, "/auth/login", encode(Map.of("email", email, "password", PASSWORD)), json(get(client, "/auth/csrf")));
        assertEquals(200, response.statusCode(), "Synthetic login");
        return client;
    }

    protected String createTerm(School school, String code) {
        String year = code.substring(0, 4);
        return termManagement.create(school.actor(), key(), input(encode(Map.of(
            "schoolOrgId", school.org(), "termCode", code, "startDate", year + "-01-01",
            "endDate", year + "-06-30", "expectedMandateVersion", school.mandate())), "TermInput")).get("id").toString();
    }

    protected static Map<String, Object> major(String code) {
        return Map.of("kind", "MAJOR", "code", code, "name", "QA " + code, "majorCodes", List.of(), "status", "ACTIVE");
    }

    protected JsonNode readCatalog(School school, String term) throws Exception {
        var response = get(school.session(), "/school/terms/" + term + "/academic-catalog");
        assertEquals(200, response.statusCode(), "Read catalog");
        return json(response);
    }

    protected JsonNode replace(School school, String term, String version, List<Map<String, Object>> entries, int status) throws Exception {
        var body = new LinkedHashMap<String, Object>();
        body.put("expectedCatalogVersion", version);
        body.put("expectedTermVersion", 1);
        body.put("expectedMandateVersion", school.mandate());
        body.put("entries", entries);
        JsonNode csrf = json(get(school.session(), "/auth/csrf"));
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/school/terms/" + term + "/academic-catalog"))
            .header("Content-Type", "application/json").header("Idempotency-Key", key())
            .header(csrf.get("headerName").asString(), csrf.get("token").asString())
            .PUT(HttpRequest.BodyPublishers.ofString(encode(body))).build();
        var response = school.session().send(request, HttpResponse.BodyHandlers.ofString());
        assertEquals(status, response.statusCode(), () -> "Catalog replace: " + response.body());
        return json(response);
    }

    protected void runBrowser(String suite, Map<String, String> fixture) throws Exception {
        runBrowser(port, suite, fixture);
    }

    static void runBrowser(int serverPort, String suite, Map<String, String> fixture) throws Exception {
        String browserPort;
        try (var socket = new ServerSocket(0)) {
            browserPort = Integer.toString(socket.getLocalPort());
        }
        var args = new java.util.ArrayList<String>();
        if (System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win")) {
            args.addAll(List.of("cmd.exe", "/c", "npx.cmd"));
        } else {
            args.add("npx");
        }
        args.addAll(List.of("--no-install", "playwright", "test", "--config", "playwright.qa-batch-one.config.ts", suite + ".spec.ts"));
        var target = Path.of("target").toAbsolutePath();
        Files.createDirectories(target);
        var builder = new ProcessBuilder(args).directory(Path.of("web-demo").toFile());
        builder.redirectErrorStream(true).redirectOutput(target.resolve("qa-qa01-" + suite + "-browser.log").toFile());
        builder.environment().putAll(Map.of("E2E_PORT", browserPort, "MEETING_CLOUD_E2E", "false",
            "API_PROXY_TARGET", "http://127.0.0.1:" + serverPort, "E2E_REPORT_FILE", "../target/qa-qa01-" + suite + "-browser.xml",
            "QA_BATCH_FIXTURE", encode(fixture), "QA_BATCH_PASSWORD", PASSWORD));
        Process process = builder.start();
        try {
            assertTrue(process.waitFor(300, TimeUnit.SECONDS), "Chromium harness timed out");
        } finally {
            if (process.isAlive()) {
                process.descendants().forEach(ProcessHandle::destroyForcibly);
                process.destroyForcibly();
            }
        }
        assertEquals(0, process.exitValue(), "Inspect target/qa-qa01-" + suite + "-browser.log and XML");
    }
}
