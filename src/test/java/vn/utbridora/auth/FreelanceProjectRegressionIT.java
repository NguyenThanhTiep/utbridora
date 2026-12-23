package vn.utbridora.auth;

import java.net.ServerSocket;
import java.net.URLEncoder;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.utbridora.auth.freelance.WorkspaceMailTransport;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static vn.utbridora.auth.FreelanceIT.id;
import static vn.utbridora.auth.FreelanceIT.key;
import static vn.utbridora.auth.freelance.FreelanceStore.object;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Project workflow coverage against real HTTP and disposable MySQL. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class FreelanceProjectRegressionIT {
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        ScreeningIT.database(registry, false);
        for (String property : FreelanceIT.class.getAnnotation(SpringBootTest.class).properties()) {
            var entry = property.split("=", 2);
            registry.add(entry[0], () -> entry[1]);
        }
    }

    @Autowired ApplicationContext context;
    @Autowired Environment environment;
    @LocalServerPort int port;
    @MockitoBean(name = "placementClock") Clock clock;
    private FreelanceIT fixture;

    @BeforeAll
    void setup() throws Exception {
        fixture = new FreelanceIT();
        context.getAutowireCapableBeanFactory().autowireBean(fixture);
        fixture.port = port;
        fixture.placementClock = clock;
        fixture.smtp = mock(WorkspaceMailTransport.class);
        fixture.setup();
    }

    @BeforeEach
    void prepareCooperation() {
        fixture.fixture();
    }

    @AfterEach
    void clearFixtureContext() {
        fixture.cleanup();
    }

    @Test
    void titleLimitUsesCodePointsAndRejectsWriteAboveLimit() throws Exception {
        String title = "\uD83D\uDEE0".repeat(160);
        var project = create("title", title);
        assertEquals(title, termsOf(draft(project)).get("title"));
        assertEquals(160, fixture.f.jdbc.queryForObject("""
            SELECT CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(terms_json,'$.title')))
            FROM freelance_project_revisions WHERE project_id=? AND revision=1
            """, Integer.class, project));
        assertError(400, "SCHEMA_VALIDATION", postProject(terms("title", title + "X"), key()));
        assertEquals(1, projectCount());
    }

    @Test
    void skillsMadeEqualByTrimmingAreRejected() throws Exception {
        assertError(400, "SCHEMA_VALIDATION", postProject(terms("skills", List.of("SQL", " SQL ")), key()));
        assertEquals(0, projectCount());
    }

    @Test
    void concurrentCreateReplayReturnsSameDraftAndChangedPayloadConflicts() throws Exception {
        var terms = terms("title", "Concurrent creation regression");
        String command = key();
        var responses = concurrently(() -> postProject(terms, command), () -> postProject(terms, command));
        String first = fixture.ok(responses.getFirst(), 201).get("id").toString();
        assertEquals(first, fixture.ok(responses.getLast(), 201).get("id"));
        assertError(409, "IDEMPOTENCY_KEY_REUSED",
            postProject(terms("title", "Different project under same request key"), command));
        assertEquals(1, projectCount());
        assertEquals(1, eventCount(first, "CREATED"));
    }

    @Test
    void twoEditorsOfSameVersionCannotOverwriteWinningDraft() throws Exception {
        String project = create("title", "Concurrent editing regression");
        var responses = concurrently(
            () -> updateDraft(project, 1, "First editor"),
            () -> updateDraft(project, 1, "Second editor"));
        HttpResponse<String> winner = responses.getFirst().statusCode() == 200 ? responses.getFirst() : responses.getLast();
        HttpResponse<String> rejected = winner == responses.getFirst() ? responses.getLast() : responses.getFirst();
        var result = fixture.ok(winner, 200);
        assertError(409, "VERSION_CONFLICT", rejected);
        assertEquals(termsOf(result).get("title"), termsOf(draft(project)).get("title"));
        assertEquals(2, fixture.v("freelance_projects", project));
        assertEquals(1, eventCount(project, "DRAFT_UPDATED"));
    }

    @Test
    void smallProjectPagesReturnEveryDraftOnceAndRejectInvalidLimit() throws Exception {
        var created = Set.of(create("title", "Paging first"), create("title", "Paging second"),
            create("title", "Paging third"));
        assertError(400, "INVALID_PAGINATION", fixture.call(fixture.manager, "GET", "/me/projects?limit=0", null, null));
        assertError(400, "INVALID_PAGINATION", fixture.call(fixture.manager, "GET", "/me/projects?limit=101", null, null));
        var found = new HashSet<String>();
        var cursors = new HashSet<>();
        Object cursor = null;
        do {
            String query = "/me/projects?limit=2";
            if (cursor != null) {
                assertTrue(cursors.add(cursor), "Cursor must progress");
                assertTrue(cursors.size() < 30, "Disposable fixture must finish pagination promptly");
                query += "&cursor=" + URLEncoder.encode(cursor.toString(), StandardCharsets.UTF_8);
            }
            var page = fixture.ok(fixture.call(fixture.manager, "GET", query, null, null), 200);
            assertTrue(((List<?>) page.get("content")).size() <= 2);
            for (String id : ids(page)) {
                assertTrue(found.add(id), "Project must appear on only one page");
            }
            cursor = page.get("nextCursor");
        } while (cursor != null);
        assertTrue(found.containsAll(created), "All three test drafts must appear");
    }

    @Test
    void cancellingDraftKeepsItsRevisionAndRejectsFurtherEdits() throws Exception {
        String project = create("title", "Retain the cancelled revision");
        var cancelled = fixture.ok(fixture.call(fixture.manager, "POST", "/projects/" + project + "/cancel",
            fixture.reason(1), key()), 200);
        assertEquals("CANCELLED", cancelled.get("state"));
        var history = fixture.ok(fixture.call(fixture.manager, "GET", "/projects/" + project + "/revisions",
            null, null), 200);
        var revisions = (List<?>) history.get("content");
        assertEquals(1, revisions.size());
        assertEquals("CANCELLED", ((Map<?, ?>) revisions.getFirst()).get("state"));
        assertEquals("Retain the cancelled revision", termsOf((Map<?, ?>) revisions.getFirst()).get("title"));
        assertError(409, "STATE_CONFLICT", updateDraft(project, 2, "Unexpected write after cancellation"));
        assertEquals(1, eventCount(project, "CANCELLED"));
    }

    @Test
    void reviewerQueueTracksSubmissionAndDecision() throws Exception {
        String project = create("title", "Review queue regression");
        assertFalse(reviewQueue().contains(project));
        fixture.ok(fixture.call(fixture.manager, "POST", "/projects/" + project + "/submit", fixture.reason(1), key()), 200);
        assertTrue(reviewQueue().contains(project));
        fixture.project = project;
        fixture.review("APPROVE");
        assertFalse(reviewQueue().contains(project));
        assertEquals("APPROVED", draft(project).get("state"));
    }

    @Test
    void projectDraftBrowserCasesUseRealHttp() throws Exception {
        String saved = create("title", "Browser saved draft");
        String discard = create("title", "Browser discard draft");
        String browserPort;
        try (var socket = new ServerSocket(0)) {
            browserPort = String.valueOf(socket.getLocalPort());
        }
        List<String> command = new ArrayList<>();
        if (System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win")) {
            command.addAll(List.of("cmd.exe", "/c", "npx.cmd"));
        } else {
            command.add("npx");
        }
        command.addAll(List.of("--no-install", "playwright", "test", "--config", "playwright.freelance-project.config.ts"));
        Path output = Files.createDirectories(Path.of("target"));
        var runner = new ProcessBuilder(command).directory(Path.of("web-demo").toFile())
            .redirectErrorStream(true).redirectOutput(output.resolve("freelance-project-browser.log").toFile());
        var env = runner.environment();
        env.put("MEETING_CLOUD_E2E", "false");
        env.put("API_PROXY_TARGET", "http://127.0.0.1:" + port);
        env.put("E2E_PORT", browserPort);
        env.put("E2E_REPORT_FILE", "../target/freelance-project-browser.xml");
        env.put("FREELANCE_PASSWORD", environment.getRequiredProperty("DEMO_PASSWORD"));
        env.put("QA_SAVED_DRAFT_ID", saved);
        env.put("QA_DISCARD_DRAFT_ID", discard);
        Process browser = runner.start();
        try {
            assertTrue(browser.waitFor(180, TimeUnit.SECONDS), "Freelance project browser harness timed out");
            assertEquals(0, browser.exitValue(), "See target/freelance-project-browser.xml and browser log");
        } finally {
            if (browser.isAlive()) {
                browser.descendants().forEach(ProcessHandle::destroyForcibly);
                browser.destroyForcibly();
            }
        }
    }

    private static List<HttpResponse<String>> concurrently(Callable<HttpResponse<String>> first,
                                                            Callable<HttpResponse<String>> second) throws Exception {
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var tasks = List.of(first, second).stream().map(task -> pool.submit(() -> {
                ready.countDown();
                assertTrue(start.await(10, TimeUnit.SECONDS), "Both simulated editors must be ready");
                return task.call();
            })).toList();
            try {
                assertTrue(ready.await(10, TimeUnit.SECONDS));
            } finally {
                start.countDown();
            }
            return List.of(tasks.getFirst().get(25, TimeUnit.SECONDS), tasks.getLast().get(25, TimeUnit.SECONDS));
        }
    }

    private HttpResponse<String> postProject(Map<String, Object> terms, String command) throws Exception {
        var input = object("enterpriseOrgId", id(12), "cooperationId", fixture.f.f.cooperation().cooperationId(),
            "terms", terms);
        return fixture.call(fixture.manager, "POST", "/projects", input, command);
    }

    private String create(String field, Object value) throws Exception {
        return fixture.ok(postProject(terms(field, value), key()), 201).get("id").toString();
    }

    private HttpResponse<String> updateDraft(String project, int version, String title) throws Exception {
        return fixture.call(fixture.manager, "PUT", "/projects/" + project + "/draft",
            object("expectedVersion", version, "terms", terms("title", title)), key());
    }

    private Map<String, Object> draft(String project) throws Exception {
        return fixture.ok(fixture.call(fixture.manager, "GET", "/projects/" + project + "/draft", null, null), 200);
    }

    private List<String> reviewQueue() throws Exception {
        return ids(fixture.ok(fixture.call(fixture.reviewer, "GET", "/review-queue?limit=100", null, null), 200));
    }

    private int projectCount() {
        return fixture.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_projects WHERE cooperation_id=?",
            Integer.class, fixture.f.f.cooperation().cooperationId());
    }

    private int eventCount(String project, String type) {
        return fixture.f.jdbc.queryForObject(
            "SELECT COUNT(*) FROM freelance_events WHERE project_id=? AND event_type=?", Integer.class, project, type);
    }

    private Map<String, Object> terms(String field, Object value) {
        var terms = fixture.terms(1);
        terms.put(field, value);
        return terms;
    }

    private static Map<?, ?> termsOf(Map<?, ?> project) {
        return (Map<?, ?>) project.get("terms");
    }

    private static List<String> ids(Map<String, Object> page) {
        return ((List<?>) page.get("content")).stream().map(row -> ((Map<?, ?>) row).get("id").toString()).toList();
    }

    private static void assertError(int status, String code, HttpResponse<String> response) {
        assertEquals(status, response.statusCode(), response.body());
        assertEquals(code, JSON.readTree(response.body()).path("errorCode").asText(), response.body());
    }
}
