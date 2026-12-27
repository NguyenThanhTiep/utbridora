package vn.utbridora.auth.partner;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import vn.utbridora.auth.security.AppPrincipal;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;

class AssistantFixtureClientTest {
    private static final Path EXAMPLES = Path.of("ai-local-assistant/contracts/examples");
    private static final String DRAFT = """
            {"request_id":"demo-draft","status":"needs_clarification","intent":"create_internship_draft",
            "answer":"Bạn muốn tuyển sinh viên trường nào và trong học kỳ nào?","sources":[],
            "draft":{"quantity":5,"skill_candidates":["Java"]},"missing_fields":["schoolOrgId","termId"],
            "requires_confirmation":true,"model_version":"mock-v0.1","error":null}
            """;
    private static final String QUESTION = """
            {"request_id":"demo-question","status":"ok","intent":"document_qa","answer":"Hạn nộp là 14/05/2027.",
            "sources":[{"document_id":"DEMO-001","version":"synthetic-v1","page":2}],"draft":null,
            "requires_confirmation":false,"model_version":"mock-v0.1","error":null}
            """;
    private static final String ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String OTHER_ORG = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    private final AtomicReference<Request> request = new AtomicReference<>();
    private HttpServer server;
    private AssistantFixtureConversation conversation;
    private final FixtureClock clock = new FixtureClock();

    @BeforeEach void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var client = new AssistantFixtureClient(JsonMapper.builder().build(), EXAMPLES, server.getAddress().getPort());
        conversation = new AssistantFixtureConversation(client, clock);
        server.start();
    }

    @AfterEach void stop() {
        if (server != null) server.stop(0);
    }

    @Test void usesUnmodifiedFixtureAndMapsToPortalAnswer() throws IOException {
        respond(200, DRAFT);
        var answer = stateless("Tuyển 5 thực tập sinh Java", "ENTERPRISE").orElseThrow();
        assertEquals("Bạn muốn tuyển sinh viên trường nào và trong học kỳ nào?", answer.reply());
        assertEquals("mock", answer.mode());
        assertEquals("mock-v0.1", answer.fixture().modelVersion());
        assertEquals(new AssistantController.DraftPreview(5, List.of("Java")), answer.fixture().draft());
        assertTrue(answer.actions().isEmpty());
        assertEquals("demo-only", request.get().token());
        assertArrayEquals(Files.readAllBytes(EXAMPLES.resolve("draft.json")), request.get().body());
    }

    @Test void leavesUnmatchedChatToExistingEngineAndRejectsDraftOutsideEnterprise() {
        assertTrue(stateless("Tuyển 6 thực tập sinh Java", "ENTERPRISE").isEmpty());
        var denied = assertThrows(OperationFailure.class,
                () -> stateless("Tuyển 5 thực tập sinh Java", "STUDENT"));
        assertEquals(403, denied.status);
        assertNull(request.get());
    }

    @Test void rejectsInvalidJsonOrUnconfirmedDraft() {
        respond(200, "invalid");
        assertEquals(502, assertThrows(OperationFailure.class, () -> stateless("Tuyển 5 thực tập sinh Java", "ENTERPRISE")).status);
        server.removeContext("/internal/v1/chat");
        respond(200, DRAFT.replace("\"requires_confirmation\":true", "\"requires_confirmation\":false"));
        assertEquals(502, assertThrows(OperationFailure.class, () -> stateless("Tuyển 5 thực tập sinh Java", "ENTERPRISE")).status);
    }

    @Test void mapsBusyAndForbiddenWithoutExposingProviderText() {
        respond(503, """
                {"request_id":"demo-busy","model_version":"mock-v0.1","status":"unavailable"}
                """);
        var busy = assertThrows(OperationFailure.class, () -> stateless("Thử model bận", "ENTERPRISE"));
        assertEquals("ASSISTANT_FIXTURE_BUSY", busy.code);
        assertEquals(503, busy.status);
        server.removeContext("/internal/v1/chat");
        respond(403, """
                {"request_id":"demo-forbidden","model_version":"mock-v0.1","status":"forbidden"}
                """);
        var denied = assertThrows(OperationFailure.class, () -> stateless("Thử khác phạm vi", "ENTERPRISE"));
        assertEquals("ASSISTANT_FIXTURE_FORBIDDEN", denied.code);
        assertEquals(403, denied.status);
    }

    @Test void retainsDraftWhenTheFixtureServerStops() {
        respond(200, DRAFT);
        var key = key("session-a", "user-a", UUID.randomUUID());
        ask(key, ORG, "Tuyển 5 thực tập sinh Java");
        ask(key, ORG, "Sửa số lượng thành 7");
        server.stop(0);
        server = null;

        var failure = assertThrows(OperationFailure.class, () -> ask(key, ORG, "Thử model bận"));
        assertEquals(503, failure.status);
        assertEquals("ASSISTANT_FIXTURE_UNAVAILABLE", failure.code);
        assertEquals(7, ask(key, ORG, "Nhắc lại số lượng").fixture().draft().quantity());
    }

    @Test void remembersDraftCorrectionAndClearsOnTopicChange() {
        respond(200, DRAFT);
        var key = key("session-a", "user-a", UUID.randomUUID());
        assertEquals(5, ask(key, ORG, "Muốn tuyển 5 thực tập sinh Java").fixture().draft().quantity());
        var correction = ask(key, ORG, "Sửa số lượng thành 7");
        assertEquals("rule", correction.mode());
        assertEquals("create_internship_draft", correction.intent());
        assertEquals(new AssistantController.DraftPreview(7, List.of("Java")), correction.fixture().draft());
        assertTrue(ask(key, ORG, "Sửa thành 0").reply().contains("5.000"));
        assertEquals(7, ask(key, ORG, "Nhắc lại số lượng").fixture().draft().quantity());
        assertTrue(conversation.answer("Tôi đổi mật khẩu ở đâu?", context("ENTERPRISE"), key, scope(ORG)).isEmpty());
        assertNull(ask(key, ORG, "Nhắc lại số lượng").fixture().draft());
    }

    @Test void citesOnlyTheActiveFixtureDocumentAndDistinguishesSummary() throws IOException {
        respond(200, QUESTION);
        var key = key("session-a", "user-a", UUID.randomUUID());
        assertNull(ask(key, ORG, "Còn hạn nộp?").fixture().source());
        assertNull(request.get());
        ask(key, ORG, "Chọn tài liệu DEMO-001");
        var followUp = ask(key, ORG, "Còn hạn nộp?");
        assertEquals(new AssistantController.Source("DEMO-001", "synthetic-v1", 2), followUp.fixture().source());
        assertArrayEquals(Files.readAllBytes(EXAMPLES.resolve("question.json")), request.get().body());
        request.set(null);
        assertNull(ask(key, ORG, "Hạn nộp của DEMO-002?").fixture().source());
        assertNull(ask(key, ORG, "Hạn nộp là ngày nào?").fixture().source());
        var summary = ask(key, ORG, "Tóm tắt tài liệu này");
        assertEquals("document_summary", summary.intent());
        assertTrue(summary.reply().contains("DEMO-002"));
        assertNull(summary.fixture().source());
        assertNull(request.get(), "DEMO-002 must not be sent as the DEMO-001 fixture");

        ask(key, ORG, "Đổi sang DEMO-001");
        assertNotNull(ask(key, ORG, "Còn hạn nộp?").fixture().source());
    }

    @Test void mapsR01DevelopmentContextAndExactVersionWithoutCallingModel() {
        var key = key("session-a", "user-a", UUID.randomUUID());
        ask(key, ORG, "Chọn tài liệu R01-1 phiên bản 0.1");
        var answer = ask(key, ORG, "Hạn nộp hồ sơ là ngày nào?");
        assertEquals("Hạn nộp hồ sơ là ngày 14/05/2027.", answer.reply());
        assertEquals(new AssistantController.Source("R01-1", "0.1", 2), answer.fixture().source());
        assertEquals("mock", answer.mode());
        assertTrue(answer.actions().isEmpty());

        ask(key, ORG, "Đổi sang R01-3");
        assertNull(ask(key, ORG, "Còn hạn nộp?").fixture().source());
        ask(key, ORG, "Đổi sang R01-1 phiên bản 0.2");
        assertNull(ask(key, ORG, "Còn hạn nộp?").fixture().source());
        ask(key, ORG, "Đổi sang R01-1 phiên bản 0.1");
        assertNotNull(ask(key, ORG, "Còn hạn nộp?").fixture().source());
        assertNull(ask(key, OTHER_ORG, "Còn hạn nộp?").fixture().source());
        assertNull(request.get(), "R01 is replayed locally, without the Python mock or model");
    }

    @Test void rejectsR01EvidenceWhenRecordedScopeOrExactPairDoesNotPermitIt() throws IOException {
        var fixture = new AssistantR01Fixture(JsonMapper.builder().build(), EXAMPLES.resolve("r01"));
        assertTrue(fixture.find("allowed", "R01-1", "0.1").isPresent());
        assertTrue(fixture.find("allowed", "R01-1", "0.2").isEmpty());
        assertTrue(fixture.find("different_document", "R01-3", "0.1").isEmpty());
        assertTrue(fixture.find("wrong_version", "R01-1", "0.2").isEmpty());
        for (String scenario : List.of("cross_pair", "empty", "wrong_scope", "revoked")) {
            assertTrue(fixture.find(scenario, "R01-1", "0.1").isEmpty(), scenario);
        }
    }

    @Test void rechecksR01EvidenceAfterSimulatedDocumentGrantIsRevokedInSameConversation() throws IOException {
        var fixture = new AssistantR01Fixture(JsonMapper.builder().build(), EXAMPLES.resolve("r01"));
        var client = mock(AssistantFixtureClient.class);
        when(client.r01Evidence("R01-1", "0.1")).thenReturn(
                fixture.find("allowed", "R01-1", "0.1"),
                fixture.find("revoked", "R01-1", "0.1"));
        var session = new AssistantFixtureConversation(client, clock);
        var key = key("session-a", "user-a", UUID.randomUUID());
        session.answer("Chọn tài liệu R01-1 phiên bản 0.1", context("ENTERPRISE"), key, scope(ORG));
        var first = session.answer("Còn hạn nộp?", context("ENTERPRISE"), key, scope(ORG)).orElseThrow();
        assertNotNull(first.fixture().source());
        var afterRevocation = session.answer("Còn hạn nộp?", context("ENTERPRISE"), key, scope(ORG)).orElseThrow();
        assertNull(afterRevocation.fixture().source());
        assertFalse(afterRevocation.reply().contains("14/05/2027"));
        org.mockito.Mockito.verify(client, org.mockito.Mockito.times(2)).r01Evidence("R01-1", "0.1");
    }

    @Test void revocationClearsR01SelectionEvenWhenClientResendsHistory() {
        var jdbc = mock(JdbcTemplate.class);
        var principal = new AppPrincipal("user-a", "fixture@example.test", null, 3, List.of());
        when(jdbc.queryForList(contains("m.organization_id=?"), eq(String.class), eq("user-a"), eq(3L), eq(ORG)))
                .thenReturn(List.of("ENTERPRISE"), List.of("ENTERPRISE"), List.of(), List.of("ENTERPRISE"));
        var controller = new AssistantController(new AssistantKnowledge(jdbc), null, jdbc, null, null, false,
                Optional.of(conversation));
        var request = new MockHttpServletRequest();
        request.setSession(new MockHttpSession());
        UUID id = UUID.randomUUID();
        UUID orgId = UUID.fromString(ORG);
        controller.portalChat(chat("Chọn tài liệu R01-1 phiên bản 0.1"), principal, request, id, orgId);
        var answer = controller.portalChat(chat("Còn hạn nộp?"), principal, request, id, orgId).getBody();
        assertEquals(new AssistantController.Source("R01-1", "0.1", 2), answer.fixture().source());
        var revoked = assertThrows(OperationFailure.class, () ->
                controller.portalChat(chat("Còn hạn nộp?"), principal, request, id, orgId));
        assertEquals(403, revoked.status);
        assertEquals("ASSISTANT_SCOPE_REVOKED", revoked.code);
        var history = new AssistantController.Chat("Còn hạn nộp?",
                List.of(new AssistantController.Turn("assistant", answer.reply())), null, "/enterprise/overview", "demands");
        var restored = controller.portalChat(history, principal, request, id, orgId).getBody();
        assertNull(restored.fixture().source());
        assertFalse(restored.reply().contains("14/05/2027"));
        assertNull(this.request.get());
    }

    @Test void isolatesDraftByUserSessionOrganizationAndConversationAndExpires() {
        respond(200, DRAFT);
        UUID id = UUID.randomUUID();
        var original = key("session-a", "user-a", id);
        ask(original, ORG, "Tuyển 5 thực tập sinh Java");
        assertNull(ask(key("session-a", "user-b", id), ORG, "Nhắc lại số lượng").fixture().draft());
        assertNull(ask(key("session-b", "user-a", id), ORG, "Nhắc lại số lượng").fixture().draft());
        assertNull(ask(key("session-a", "user-a", UUID.randomUUID()), ORG, "Nhắc lại số lượng").fixture().draft());
        assertNull(ask(original, OTHER_ORG, "Nhắc lại số lượng").fixture().draft());
        assertNull(ask(original, ORG, "Nhắc lại số lượng").fixture().draft());
        ask(original, ORG, "Tuyển 5 thực tập sinh Java");
        clock.now = clock.now.plusSeconds(901);
        assertNull(ask(original, ORG, "Nhắc lại số lượng").fixture().draft());
    }

    @Test void isolatesR01EvidenceAcrossAccountsAndFreshSessionsEvenWithReusedConversationId() {
        UUID id = UUID.randomUUID();
        var original = key("session-a", "user-a", id);
        ask(original, ORG, "Chọn tài liệu R01-1 phiên bản 0.1");
        assertNotNull(ask(original, ORG, "Còn hạn nộp?").fixture().source());

        var otherAccount = ask(key("session-a", "user-b", id), ORG, "Còn hạn nộp?");
        assertNull(otherAccount.fixture().source());
        assertFalse(otherAccount.reply().contains("14/05/2027"));
        var newSession = ask(key("session-b", "user-a", id), ORG, "Còn hạn nộp?");
        assertNull(newSession.fixture().source());
        assertFalse(newSession.reply().contains("14/05/2027"));
        assertNull(request.get());
    }

    @Test void checksCurrentOrganizationMembershipBeforeReadingConversation() {
        respond(200, DRAFT);
        var jdbc = mock(JdbcTemplate.class);
        var principal = new AppPrincipal("user-a", "fixture@example.test", null, 3, List.of());
        when(jdbc.queryForList(contains("m.organization_id=?"), eq(String.class), eq("user-a"), eq(3L), eq(ORG)))
                .thenReturn(List.of("ENTERPRISE"), List.of(), List.of("ENTERPRISE"));
        var controller = new AssistantController(new AssistantKnowledge(jdbc), null, jdbc, null, null, false,
                Optional.of(conversation));
        var request = new MockHttpServletRequest();
        request.setSession(new MockHttpSession());
        UUID id = UUID.randomUUID();
        UUID orgId = UUID.fromString(ORG);
        assertEquals(5, controller.portalChat(chat("Tuyển 5 thực tập sinh Java"), principal, request, id, orgId)
                .getBody().fixture().draft().quantity());
        var revoked = assertThrows(OperationFailure.class, () ->
                controller.portalChat(chat("Nhắc lại số lượng"), principal, request, id, orgId));
        assertEquals(403, revoked.status);
        assertEquals("ASSISTANT_SCOPE_REVOKED", revoked.code);
        var forgedHistory = new AssistantController.Chat("Nhắc lại số lượng",
                List.of(new AssistantController.Turn("assistant", "Bản xem trước có 5 vị trí Java")), null, "/enterprise/overview", "demands");
        assertNull(controller.portalChat(forgedHistory, principal, request, id, orgId).getBody().fixture().draft());
    }

    private Optional<AssistantController.Answer> stateless(String message, String role) {
        return conversation.answer(message, context(role), null, null);
    }

    private AssistantController.Answer ask(AssistantFixtureConversation.Key key, String org, String message) {
        return conversation.answer(message, context("ENTERPRISE"), key, scope(org)).orElseThrow();
    }

    private static AssistantFixtureConversation.Key key(String session, String user, UUID id) {
        return new AssistantFixtureConversation.Key(session, user, id);
    }

    private static AssistantFixtureConversation.Scope scope(String org) {
        return new AssistantFixtureConversation.Scope(org, 3, Set.of("ENTERPRISE"), null);
    }

    private static final class FixtureClock extends Clock {
        Instant now = Instant.parse("2026-12-23T12:00:00Z");
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(now, zone); }
        @Override public Instant instant() { return now; }
    }

    private void respond(int status, String body) {
        server.createContext("/internal/v1/chat", exchange -> {
            try (exchange) {
                request.set(new Request(exchange.getRequestHeaders().getFirst("X-AI-Token"),
                        exchange.getRequestBody().readAllBytes()));
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(status, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
    }

    private static AssistantKnowledge.Context context(String role) {
        return new AssistantKnowledge(mock(org.springframework.jdbc.core.JdbcTemplate.class))
                .portalContext(Set.of(role), role.equals("STUDENT") ? "/tong-quan" : "/enterprise/overview", "demands");
    }

    private static AssistantController.Chat chat(String message) {
        return new AssistantController.Chat(message, List.of(new AssistantController.Turn("user", "Nội dung không chuyển tới mock")),
                null, "/enterprise/overview", "demands");
    }

    private record Request(String token, byte[] body) {}
}
