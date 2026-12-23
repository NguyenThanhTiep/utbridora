package vn.utbridora.auth;

import java.io.File;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
class ExploratoryFreelanceIT {
    private static final String DECIMAL_FEE = "9999999999999999.99";
    private static final String UNICODE_TITLE = "\uD83D\uDEE0".repeat(90);

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        ScreeningIT.database(registry, false);
        var demo = FreelanceBrowserIT.class.getAnnotation(SpringBootTest.class);
        for (String property : demo.properties()) {
            var entry = property.split("=", 2);
            registry.add(entry[0], () -> entry[1]);
        }
    }

    @Autowired ApplicationContext context;
    @Autowired Environment environment;
    @LocalServerPort int port;
    @MockitoBean(name = "placementClock") Clock clock;

    @Test
    void exploratoryBrowserCasesUseRealHttpAndMySql() throws Exception {
        var fixture = new FreelanceIT();
        context.getAutowireCapableBeanFactory().autowireBean(fixture);
        fixture.port = port;
        fixture.placementClock = clock;
        fixture.smtp = mock(vn.utbridora.auth.freelance.WorkspaceMailTransport.class);
        fixture.setup();
        fixture.fixture();
        Process browser = null;
        try {
            String unicodeDraft = draft(fixture, UNICODE_TITLE, "0");
            assertEquals(90, fixture.f.jdbc.queryForObject("""
                SELECT CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(terms_json, '$.title')))
                FROM freelance_project_revisions WHERE project_id=? AND revision=1
                """, Integer.class, unicodeDraft));

            String feeDraft = draft(fixture, "QA exact reference fee", DECIMAL_FEE);
            assertEquals(DECIMAL_FEE, fixture.f.jdbc.queryForObject("""
                SELECT JSON_UNQUOTE(JSON_EXTRACT(terms_json, '$.referenceFee'))
                FROM freelance_project_revisions WHERE project_id=? AND revision=1
                """, String.class, feeDraft));

            // 27 drafts put at least one accessible record beyond the 25-row first page.
            for (int i = 1; i <= 25; i++) draft(fixture, "QA pagination draft " + i, "0");
            var first = fixture.ok(fixture.call(fixture.manager, "GET", "/me/projects", null, null), 200);
            assertEquals(25, ((List<?>) first.get("content")).size());
            String cursor = first.get("nextCursor").toString();
            var second = fixture.ok(fixture.call(fixture.manager, "GET", "/me/projects?cursor=" +
                java.net.URLEncoder.encode(cursor, java.nio.charset.StandardCharsets.UTF_8), null, null), 200);
            var row = (Map<?, ?>) ((List<?>) second.get("content")).getFirst();
            String secondPageId = row.get("id").toString();
            String secondPageTitle = ((Map<?, ?>) row.get("terms")).get("title").toString();
            assertEquals(secondPageId, fixture.ok(fixture.call(fixture.manager, "GET",
                "/projects/" + secondPageId + "/draft", null, null), 200).get("id"));

            boolean windows = System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
            var command = windows
                ? List.of("cmd.exe", "/c", "npx.cmd", "--no-install", "playwright", "test", "--config", "playwright.exploratory.config.ts", "--repeat-each=2")
                : List.of("npx", "--no-install", "playwright", "test", "--config", "playwright.exploratory.config.ts", "--repeat-each=2");
            var runner = new ProcessBuilder(command).directory(new File("web-demo"));
            var env = runner.environment();
            env.put("API_PROXY_TARGET", "http://127.0.0.1:" + port);
            env.put("E2E_PORT", "5188");
            env.put("E2E_REPORT_FILE", "../target/qa-exploratory-browser.xml");
            env.put("FREELANCE_PASSWORD", environment.getRequiredProperty("DEMO_PASSWORD"));
            env.put("QA_FEE_ID", feeDraft);
            env.put("QA_SECOND_PAGE_ID", secondPageId);
            env.put("QA_SECOND_PAGE_TITLE", secondPageTitle);
            runner.redirectErrorStream(true).redirectOutput(new File("target/qa-exploratory-browser.log"));
            browser = runner.start();
            assertTrue(browser.waitFor(240, TimeUnit.SECONDS), "Browser harness timed out");
            assertEquals(0, browser.exitValue(), "See QA Playwright JUnit and screenshots");
        } finally {
            if (browser != null && browser.isAlive()) {
                browser.descendants().forEach(ProcessHandle::destroyForcibly);
                browser.destroyForcibly();
            }
            fixture.cleanup();
        }
    }

    private static String draft(FreelanceIT fixture, String title, String fee) throws Exception {
        var terms = fixture.terms(1);
        terms.put("title", title);
        terms.put("referenceFee", fee);
        var input = Map.of("enterpriseOrgId", FreelanceIT.id(12),
            "cooperationId", fixture.f.f.cooperation().cooperationId(), "terms", terms);
        return fixture.ok(fixture.call(fixture.manager, "POST", "/projects", input, FreelanceIT.key()), 201)
            .get("id").toString();
    }
}
