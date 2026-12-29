package vn.utbridora.auth;

import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.organization.Membership;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "app.bootstrap.admin.email=", "app.bootstrap.admin.password=",
    "app.t5.placement-delivery.enabled=false", "app.t3.week3.http.enabled=true",
    "app.t3.case-closure-delivery.enabled=false", "app.notification-center.enabled=true",
    "app.notification-center.worker-enabled=false", "app.notification-center.mail-enabled=false",
    "app.onboarding.mail.worker-enabled=false"
})
abstract class Qa01Dec29Fixture {
    @Autowired ApplicationContext context;
    @LocalServerPort int port;
    T3OperationsIT f;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry registry) {
        T3OperationsIT.db(registry);
    }

    @BeforeEach
    void seed() {
        f = new T3OperationsIT();
        context.getAutowireCapableBeanFactory().autowireBean(f);
        f.port = port;
        f.hash();
        f.fixture();
    }

    HttpResponse<String> get(T3OperationsIT.Browser browser, String path, String organization) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path))
            .timeout(Duration.ofSeconds(20));
        if (organization != null) request.header("X-Organization-Id", organization);
        if (browser.assignment != null) request.header("X-Context-Assignment-Id", browser.assignment);
        return browser.client.send(request.GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    JsonNode expect(HttpResponse<String> response, int status) {
        return f.json.readTree(f.ok(response, status));
    }

    void rejection(HttpResponse<String> response, int status, String code) {
        assertEquals(code, expect(response, status).get("errorCode").asString());
    }

    static List<String> values(JsonNode items, String field) {
        List<String> result = new ArrayList<>();
        for (var item : items) result.add(item.get(field).asString());
        return result;
    }

    String term(String school, String state, int startMonth, int creationDay) {
        String id = T3OperationsIT.id();
        f.jdbc.update("""
            INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at)
            VALUES(?,?,?,?,?,?,2,?,UTC_TIMESTAMP(6))
            """, id, school, "QA29-" + id, java.time.LocalDate.of(2027,startMonth,1),
            java.time.LocalDate.of(2027,12,31), state, java.time.LocalDateTime.of(2026,12,creationDay,0,0));
        return id;
    }

    Membership member(String user, String organization, Role role) {
        var membership = new Membership();
        membership.userId = user;
        membership.organizationId = organization;
        membership.role = role;
        return f.memberships.saveAndFlush(membership);
    }
}
