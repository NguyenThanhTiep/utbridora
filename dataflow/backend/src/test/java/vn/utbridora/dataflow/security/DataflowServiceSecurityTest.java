package vn.utbridora.dataflow.security;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.FilterChainProxy;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.dataflow.DataflowApplication;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.security.ServiceOperation.*;

class DataflowServiceSecurityTest {
    private static final Instant NOW = Instant.parse("2026-12-24T14:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private static final UUID SUBJECT = id(1), CASE = id(2), TERM = id(3), SCHOOL = id(4), ENTERPRISE = id(5);
    private static final UUID CONNECTION = id(6), CORRELATION = id(7), SNAPSHOT = id(8);
    private static final String GATEWAY = "synthetic-gateway-token-0000000001";
    private static final String NIFI = "synthetic-ingestion-token-000000001";
    private static final String OLD = "synthetic-rotated-token-0000000001";
    private static final String EXPIRED = "synthetic-expired-token-0000000001";
    private static final String DISABLED = "synthetic-disabled-token-000000001";
    private static final String PREVIEW = "/internal/v1/work-previews";
    private static final String INGEST = "/internal/v1/ingest-chunks";
    private static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder(4);
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final ServiceSecurityProperties PROPERTIES = new ServiceSecurityProperties(
            Duration.ofSeconds(30), Duration.ofSeconds(5), List.of(
            new ServiceSecurityProperties.Client("gateway", PrincipalKind.GATEWAY, true,
                    Set.of(WORK_PREVIEW, CONFIRMED_SNAPSHOT, CONFIRMATION, REPORT_OBSERVATION),
                    Set.of(CASE), Set.of(), List.of(
                    key("new", GATEWAY, true, NOW.plusSeconds(60)),
                    key("old", OLD, false, NOW.plusSeconds(60)),
                    key("expired", EXPIRED, true, NOW))),
            new ServiceSecurityProperties.Client("nifi", PrincipalKind.NIFI, true,
                    Set.of(RAW_PREPARE, INGEST_CHUNK), Set.of(), Set.of(CONNECTION),
                    List.of(key("nifi", NIFI, true, NOW.plusSeconds(60)))),
            new ServiceSecurityProperties.Client("disabled", PrincipalKind.GATEWAY, false,
                    Set.of(WORK_PREVIEW), Set.of(CASE), Set.of(),
                    List.of(key("disabled", DISABLED, true, NOW.plusSeconds(60))))));

    @ParameterizedTest
    @CsvSource({
            "GET,/internal/v1/work-previews,WORK_PREVIEW",
            "GET,/internal/v1/confirmed-snapshots/00000000-0000-0000-0000-000000000008,CONFIRMED_SNAPSHOT",
            "POST,/internal/v1/confirmations,CONFIRMATION",
            "POST,/internal/v1/report-observations,REPORT_OBSERVATION",
            "POST,/internal/v1/raw-files:prepare,RAW_PREPARE",
            "POST,/internal/v1/ingest-chunks,INGEST_CHUNK"
    })
    void passesOnlyVerifiedAuthenticationToHandler(String method, String path, ServiceOperation operation)
            throws Exception {
        var calls = new AtomicInteger();
        var request = request(method, path, operation.kind() == PrincipalKind.GATEWAY ? GATEWAY : NIFI);
        if (operation == CONFIRMATION) {
            // G5 binds the current gateway scope to the bounded request body before dispatch.
            request.setContentType("application/json");
            request.setContent(("{\"caseId\":\"" + CASE + "\",\"weekStart\":\"2026-12-21\"}")
                    .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        filter(verified -> {
            assertEquals(operation, verified.target().operation());
            assertEquals(CORRELATION, verified.correlationId());
            if (operation == CONFIRMED_SNAPSHOT) assertEquals(SNAPSHOT, verified.target().snapshotId());
            return true;
        }).doFilter(request, new MockHttpServletResponse(), (req, res) -> {
            assertInstanceOf(CurrentServiceGrants.VerifiedRequest.class,
                    SecurityContextHolder.getContext().getAuthentication().getPrincipal());
            assertNull(SecurityContextHolder.getContext().getAuthentication().getCredentials());
            calls.incrementAndGet();
        });
        assertEquals(1, calls.get());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @ParameterizedTest
    @ValueSource(strings = {"missing", "wrong", "expired", "old", "disabled", "duplicate", "plain", "cookie"})
    void rejectsCredentialsBeforeGrantOrHandler(String reason) throws Exception {
        String token = switch (reason) {
            case "missing", "cookie" -> null;
            case "wrong" -> "synthetic-unconfigured-token-0000001";
            case "expired" -> EXPIRED;
            case "old" -> OLD;
            case "disabled" -> DISABLED;
            default -> GATEWAY;
        };
        var request = request("GET", PREVIEW, token);
        if (reason.equals("duplicate")) request.addHeader("Authorization", "Bearer " + NIFI);
        if (reason.equals("cookie")) request.addHeader("Cookie", "SESSION=synthetic");
        if (reason.equals("plain")) request.setSecure(false);
        deny(request, 401, "DF_SERVICE_AUTH", unexpectedGrant());
    }

    @ParameterizedTest
    @CsvSource({
            "POST,/internal/v1/ingest-chunks,gateway",
            "GET,/internal/v1/confirmed-snapshots/00000000-0000-0000-0000-000000000008,nifi",
            "POST,/internal/v1/work-previews,gateway",
            "GET,/internal/v1/work-previews/,gateway",
            "GET,/internal/v1/work-previews;v=1,gateway",
            "GET,/internal/v1/%77ork-previews,gateway",
            "GET,/internal/v1/confirmed-snapshots/1-1-1-1-1,gateway",
            "GET,/internal/v1/private-unknown,gateway"
    })
    void rejectsCrossPrincipalUnknownOrNonCanonicalRoute(String method, String path, String role) throws Exception {
        deny(request(method, path, role.equals("gateway") ? GATEWAY : NIFI),
                403, "DF_PERMISSION_DENIED", unexpectedGrant());
    }

    @ParameterizedTest
    @ValueSource(strings = {"missing", "bad", "old", "future", "duplicate", "correlation",
            "case", "query-case", "week", "duplicate-query"})
    void rejectsInvalidGatewayContext(String reason) throws Exception {
        var request = request("GET", PREVIEW, GATEWAY);
        switch (reason) {
            case "missing" -> request.removeHeader("X-School-Id");
            case "bad" -> replace(request, "X-Term-Id", "1-1-1-1-1");
            case "old" -> replace(request, "X-Context-Observed-At", NOW.minusSeconds(31).toString());
            case "future" -> replace(request, "X-Context-Observed-At", NOW.plusSeconds(6).toString());
            case "duplicate" -> request.addHeader("X-Subject-Id", id(10).toString());
            case "correlation" -> request.addHeader("X-Correlation-Id", id(10).toString());
            case "case" -> replace(request, "X-Case-Id", id(10).toString());
            case "query-case" -> request.setParameter("caseId", id(10).toString());
            case "week" -> request.setParameter("weekStart", "2026-12-22");
            case "duplicate-query" -> request.addParameter("caseId", CASE.toString());
        }
        deny(request, 403, "DF_PERMISSION_DENIED", unexpectedGrant());
    }

    @ParameterizedTest
    @ValueSource(strings = {"connection", "duplicate", "subject", "role"})
    void rejectsNifiOutsideConnectionOrWithActorHints(String reason) throws Exception {
        var request = request("POST", INGEST, NIFI);
        switch (reason) {
            case "connection" -> replace(request, "X-Connection-Id", id(10).toString());
            case "duplicate" -> request.addHeader("X-Connection-Id", CONNECTION.toString());
            case "subject" -> request.addHeader("X-Subject-Id", SUBJECT.toString());
            case "role" -> request.addHeader("X-Role", "ADMIN");
        }
        deny(request, 403, "DF_PERMISSION_DENIED", unexpectedGrant());
    }

    @Test
    void deniesUnknownGrantAndProviderFailureWithoutRetry() throws Exception {
        var request = request("GET", PREVIEW, GATEWAY);
        deny(request, 403, "DF_PERMISSION_DENIED", scope -> false);
        var checks = new AtomicInteger();
        // G4-FINAL §3/§4 supersede the old collapse of provider outages into permission denials.
        deny(request, 503, "DF_DEPENDENCY_UNAVAILABLE", scope -> {
            checks.incrementAndGet();
            throw new IllegalStateException("sensitive-provider-detail");
        });
        assertEquals(1, checks.get());
        replace(request, "X-School-Id", id(10).toString());
        deny(request, 403, "DF_PERMISSION_DENIED", access ->
                access.scope() instanceof CurrentServiceGrants.GatewayScope asserted && asserted.schoolId().equals(SCHOOL));
    }

    @Test
    void g4AuthorityOutageIs503WithoutHandlerOrSensitiveDetail()throws Exception{
        var response=new MockHttpServletResponse();var checks=new AtomicInteger();
        filter(verified->{checks.incrementAndGet();throw new IllegalStateException("sensitive-provider-detail");})
                .doFilter(request("GET",PREVIEW,GATEWAY),response,(req,res)->fail("G4 handler must not run without current authority"));
        assertEquals(503,response.getStatus());assertEquals("DF_DEPENDENCY_UNAVAILABLE",JSON.readTree(response.getContentAsString()).path("error").path("code").asText());assertEquals(1,checks.get());assertFalse(response.getContentAsString().contains("sensitive-provider-detail"));assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void emptyConfigurationCannotAuthenticate() throws Exception {
        var empty = new ServiceSecurityProperties(Duration.ofSeconds(30), Duration.ofSeconds(5), List.of());
        var response = new MockHttpServletResponse();
        new ServiceRequestFilter(new ServiceCredentialAuthentication(empty, CLOCK), unexpectedGrant(), empty, CLOCK, JSON)
                .doFilter(request("GET", PREVIEW, GATEWAY), response, (req, res) -> fail("handler"));
        assertEquals(401, response.getStatus());
    }

    @Test
    void bootRegistersStatelessChainAndFailsClosedWithoutGrantProvider() {
        gatewayContext()
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    var request = request("GET", PREVIEW, GATEWAY);
                    var response = new MockHttpServletResponse();
                    context.getBean(FilterChainProxy.class)
                            .doFilter(request, response, (req, res) -> fail("no current grant provider"));
                    assertEquals(403, response.getStatus());
                    assertNull(request.getSession(false));
                });
    }

    @Test
    void bootChainPassesVerifiedPreviewButRejectsOperationOutsideConfiguredSubset() {
        var grantCalls = new AtomicInteger();
        var handlerCalls = new AtomicInteger();
        gatewayContext().withBean(CurrentServiceGrants.class, () -> access -> {
            grantCalls.incrementAndGet();
            return access.scope() instanceof CurrentServiceGrants.GatewayScope scope && scope.caseId().equals(CASE);
        }).run(context -> {
            assertNull(context.getStartupFailure());
            var chain = context.getBean(FilterChainProxy.class);
            var allowed = new MockHttpServletResponse();
            chain.doFilter(request("GET", PREVIEW, GATEWAY), allowed, (req, res) -> handlerCalls.incrementAndGet());
            assertEquals(1, handlerCalls.get());
            var denied = new MockHttpServletResponse();
            chain.doFilter(request("POST", "/internal/v1/confirmations", GATEWAY), denied,
                    (req, res) -> fail("operation absent from configured allowlist"));
            assertEquals(403, denied.getStatus());
            assertEquals(1, grantCalls.get());
        });
    }

    private static WebApplicationContextRunner gatewayContext() {
        return new WebApplicationContextRunner()
                .withUserConfiguration(DataflowApplication.class)
                .withBean("g2aTestClock", Clock.class, () -> CLOCK, definition -> definition.setPrimary(true))
                .withPropertyValues("dataflow.runtime.mode=local-demo", "dataflow.runtime.http-port=18089",
                        "dataflow.runtime.utb-origin=http://127.0.0.1:18088",
                        "dataflow.service-security.clients[0].client-id=synthetic-gateway",
                        "dataflow.service-security.clients[0].kind=GATEWAY",
                        "dataflow.service-security.clients[0].enabled=true",
                        "dataflow.service-security.clients[0].operations[0]=WORK_PREVIEW",
                        "dataflow.service-security.clients[0].case-ids[0]=" + CASE,
                        "dataflow.service-security.clients[0].credentials[0].credential-id=test-key",
                        "dataflow.service-security.clients[0].credentials[0].enabled=true",
                        "dataflow.service-security.clients[0].credentials[0].expires-at=" + NOW.plusSeconds(120),
                        "dataflow.service-security.clients[0].credentials[0].verifier=" + ENCODER.encode(GATEWAY));
    }

    private static ServiceRequestFilter filter(CurrentServiceGrants grants) {
        return new ServiceRequestFilter(new ServiceCredentialAuthentication(PROPERTIES, CLOCK),
                grants, PROPERTIES, CLOCK, JSON);
    }

    private static void deny(MockHttpServletRequest request, int status, String code,
                             CurrentServiceGrants grants) throws Exception {
        var response = new MockHttpServletResponse();
        filter(grants).doFilter(request, response, (req, res) -> fail("business handler or receipt path reached"));
        assertEquals(status, response.getStatus());
        var body = JSON.readTree(response.getContentAsString()).path("error");
        assertEquals(code, body.path("code").asText());
        assertFalse(body.path("retryable").asBoolean());
        assertNotNull(UUID.fromString(response.getHeader("X-Correlation-Id")));
        for (String forbidden : List.of(GATEWAY, NIFI, EXPIRED, OLD, DISABLED, "sensitive-provider-detail")) {
            assertFalse(response.getContentAsString().contains(forbidden));
        }
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    private static CurrentServiceGrants unexpectedGrant() {
        return request -> fail("current grant should not have been queried");
    }

    private static MockHttpServletRequest request(String method, String path, String token) {
        var request = new MockHttpServletRequest(method, path);
        request.setSecure(true);
        if (token != null) request.addHeader("Authorization", "Bearer " + token);
        request.addHeader("X-Correlation-Id", CORRELATION.toString());
        if (NIFI.equals(token)) {
            request.addHeader("X-Connection-Id", CONNECTION.toString());
        } else {
            request.addHeader("X-Subject-Id", SUBJECT.toString());
            request.addHeader("X-Case-Id", CASE.toString());
            request.addHeader("X-Term-Id", TERM.toString());
            request.addHeader("X-School-Id", SCHOOL.toString());
            request.addHeader("X-Enterprise-Id", ENTERPRISE.toString());
            request.addHeader("X-Context-Observed-At", NOW.toString());
        }
        if (PREVIEW.equals(path)) {
            request.addParameter("caseId", CASE.toString());
            request.addParameter("weekStart", "2026-12-21");
        }
        return request;
    }

    private static void replace(MockHttpServletRequest request, String name, String value) {
        request.removeHeader(name);
        request.addHeader(name, value);
    }

    private static ServiceSecurityProperties.Credential key(String id, String token, boolean enabled, Instant expiry) {
        return new ServiceSecurityProperties.Credential(id, enabled, expiry, ENCODER.encode(token));
    }

    private static UUID id(long tail) {
        return new UUID(0, tail);
    }
}
