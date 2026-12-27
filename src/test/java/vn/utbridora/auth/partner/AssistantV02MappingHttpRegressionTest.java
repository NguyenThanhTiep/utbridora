package vn.utbridora.auth.partner;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.http.MediaType;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.operations.OperationErrors;
import vn.utbridora.auth.audit.AuditService;
import tools.jackson.databind.ObjectMapper;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AssistantV02MappingHttpRegressionTest {
    static final String USER="fixture-user",ORG="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",CONV="00000000-0000-4000-8000-000000000081";
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final ObjectMapper json=new ObjectMapper();
    final AtomicBoolean membership=new AtomicBoolean(true);
    final AtomicInteger calls=new AtomicInteger();
    final AtomicReference<String> mode=new AtomicReference<>("positive");
    final AtomicReference<Throwable> serverError=new AtomicReference<>();
    HttpServer server;
    @AfterEach void cleanup(){SecurityContextHolder.clearContext();if(server!=null)server.stop(0);}
    @Test void portalDenialsDoNotReturnEvidenceAndRevokedScopeDoesNotCallAgain() throws Exception {
        server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/internal/v1/chat",ex->{
            try {
                calls.incrementAndGet();
                assertEquals("POST",ex.getRequestMethod());
                var request=new String(ex.getRequestBody().readAllBytes(),StandardCharsets.UTF_8);
                var node=json.readTree(request);
                assertTrue(node.path("history").isEmpty());
                assertEquals(2,node.path("context").path("document_grants").size());
                var response=AssistantV02MappingRegressionTest.response(request);
                if(mode.get().equals("swapped")) Collections.swap(AssistantV02MappingRegressionTest.entries(response,"evidence"),0,1);
                if(mode.get().equals("revoke")) membership.set(false);
                var data=json.writeValueAsBytes(response);
                ex.getResponseHeaders().set("Content-Type","application/json");
                ex.sendResponseHeaders(200,data.length);
                ex.getResponseBody().write(data);
            } catch(Throwable t) {serverError.set(t);ex.sendResponseHeaders(500,-1);}
            finally {ex.close();}
        });
        server.start();
        new ApplicationContextRunner().withUserConfiguration(AssistantV02SandboxBridge.class)
          .withPropertyValues("spring.profiles.active=local-ai-sandbox","app.ai.external-llm-enabled=false",
           "app.ai.assistant.v02.enabled=true","app.ai.assistant.v02.port="+server.getAddress().getPort(),
           "app.ai.assistant.v02.token=trial-local-token","app.ai.assistant.v02.fixture.user="+USER,
           "app.ai.assistant.v02.fixture.organization="+ORG,"app.ai.assistant.v02.fixture.security-version=3",
           "app.ai.assistant.v02.fixture.grants=TRIAL-PDF@1,TRIAL-DOCX@2").run(c->{
            assertNull(c.getStartupFailure());
            when(jdbc.queryForList(contains("m.organization_id=?"),eq(String.class),eq(USER),eq(3L),eq(ORG)))
              .thenAnswer(inv->membership.get()?List.of("ENTERPRISE"):List.of());
            var principal=new AppPrincipal(USER,"fixture@example.test",null,3,List.of());
            SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal,null,List.of()));
            var controller=new AssistantController(new AssistantKnowledge(jdbc),mock(LocalAssistantEngine.class),jdbc,null,null,false,Optional.empty(),Optional.of(c.getBean(AssistantV02SandboxBridge.class)));
            var mvc=MockMvcBuilders.standaloneSetup(controller).setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new OperationErrors(mock(AuditService.class))).build();
            var session=new MockHttpSession();
            var reply=mvc.perform(request(session)).andExpect(status().isOk()).andExpect(jsonPath("$.v02.sources.length()").value(2))
                .andExpect(jsonPath("$.v02.sources[0].page").value(2))
                .andExpect(jsonPath("$.v02.sources[1].section").value("Section A")).andReturn().getResponse().getContentAsString();
            assertFalse(reply.contains("synthetic excerpt"));assertFalse(reply.contains("fixture-chunk"));
            mode.set("swapped");
            var denied=mvc.perform(request(session)).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.errorCode").value("ASSISTANT_FIXTURE_INVALID")).andReturn().getResponse().getContentAsString();
            noPrivateEvidence(denied);
            mode.set("revoke");
            var revoked=mvc.perform(request(session)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ASSISTANT_SCOPE_REVOKED")).andReturn().getResponse().getContentAsString();
            noPrivateEvidence(revoked);
            var again=mvc.perform(request(session)).andExpect(status().isForbidden()).andReturn().getResponse().getContentAsString();
            noPrivateEvidence(again);assertEquals(3,calls.get());assertNull(serverError.get());
        });
    }
    private void noPrivateEvidence(String body)throws Exception{
        assertFalse(body.contains("synthetic excerpt"));assertFalse(body.contains("fixture-chunk"));assertFalse(body.contains("TRIAL-PDF"));
        assertFalse(json.readTree(body).has("v02"));assertFalse(json.readTree(body).has("sources"));assertFalse(json.readTree(body).has("evidence"));
    }
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(MockHttpSession session)throws Exception{
        return post("/api/v1/assistant/chat").session(session).header("X-Assistant-Conversation",CONV).header("X-Organization-Id",ORG)
            .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("message","fixture query",
            "history",List.of(Map.of("role","assistant","content","STALE SOURCE")),"currentPath","/enterprise/overview","currentScreen","fixture")));
    }
}
