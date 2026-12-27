package vn.utbridora.auth.partner;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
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
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AssistantV02SandboxTest {
 static final String USER="fixture-user",ORG="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",CONV="00000000-0000-4000-8000-000000000081";
 final AppPrincipal principal=new AppPrincipal(USER,"fixture@example.test",null,3,List.of());
 final JdbcTemplate jdbc=mock(JdbcTemplate.class);
 final ObjectMapper json=new ObjectMapper();
 Process python;
 BufferedReader output;
 @AfterEach void cleanup(){SecurityContextHolder.clearContext(); if(python!=null)python.destroyForcibly();}
 ApplicationContextRunner runner(){return new ApplicationContextRunner().withUserConfiguration(AssistantV02SandboxBridge.class);}
 ApplicationContextRunner opt(int port,String grants){return runner().withPropertyValues("spring.profiles.active=local-ai-sandbox","app.ai.external-llm-enabled=false","app.ai.assistant.v02.enabled=true",
 "app.ai.assistant.v02.port="+port,"app.ai.assistant.v02.token=trial-local-token","app.ai.assistant.v02.fixture.user="+USER,"app.ai.assistant.v02.fixture.organization="+ORG,"app.ai.assistant.v02.fixture.security-version=3","app.ai.assistant.v02.fixture.grants="+grants);}
 @Test void disabledByDefault(){runner().run(c->{assertNull(c.getStartupFailure());assertTrue(c.getBeansOfType(AssistantV02SandboxBridge.class).isEmpty());});}
 @Test void rejectsNonSandbox(){opt(12345,"TRIAL-PDF@1").withPropertyValues("spring.profiles.active=prod").run(c->assertNotNull(c.getStartupFailure()));}
 @Test void rejectsSharedV01(){opt(12345,"TRIAL-PDF@1").withPropertyValues("app.ai.assistant.fixture.enabled=true").run(c->assertNotNull(c.getStartupFailure()));}
 @Test void rejectsWrongVersionConfig(){opt(12345,"TRIAL-PDF@999").run(c->assertNotNull(c.getStartupFailure()));}
 @Test void emptyNoHttp(){
  opt(12345,"").run(c->{assertNull(c.getStartupFailure());var mvc=mvc(c.getBean(AssistantV02SandboxBridge.class),true);
   mvc.perform(request("TRIAL_QUERY_PDF")).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ASSISTANT_SCOPE_REVOKED"));
  });
 }
 @Test void revokedMembershipNoHttp(){
  opt(12345,"TRIAL-PDF@1").run(c->{assertNull(c.getStartupFailure());var mvc=mvc(c.getBean(AssistantV02SandboxBridge.class),false);
   mvc.perform(request("TRIAL_QUERY_PDF")).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ASSISTANT_SCOPE_REVOKED"));
  });
 }
 @Test @EnabledIfSystemProperty(named="assistant.v02.loopback.test",matches="true")
 void pdfAcrossActualPythonHttp()throws Exception{real("pdf","TRIAL-PDF@1","TRIAL_QUERY_PDF",true);}
 @Test @EnabledIfSystemProperty(named="assistant.v02.loopback.test",matches="true")
 void docxAcrossActualPythonHttp()throws Exception{real("docx","TRIAL-DOCX@2","TRIAL_QUERY_DOCX",true);}
 @Test @EnabledIfSystemProperty(named="assistant.v02.loopback.test",matches="true")
 void txtAcrossActualPythonHttp()throws Exception{real("txt","TRIAL-TXT@1","TRIAL_QUERY_TXT",true);}
 @Test @EnabledIfSystemProperty(named="assistant.v02.loopback.test",matches="true")
 void noEvidenceAcrossActualPythonHttp()throws Exception{real("insufficient","TRIAL-PDF@1","TRIAL_QUERY_NONE",false);}
 @Test @EnabledIfSystemProperty(named="assistant.v02.loopback.test",matches="true")
 void pythonRevokedAcrossActualHttp()throws Exception{
   int port=server("revoked");
   opt(port,"TRIAL-PDF@1").run(c->{assertNull(c.getStartupFailure());var mvc=mvc(c.getBean(AssistantV02SandboxBridge.class),true);
    mvc.perform(request("TRIAL_QUERY_PDF")).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ASSISTANT_SCOPE_REVOKED"));
   });
   assertEquals("REQUEST 403",readLine());
 }
 private void real(String scenario,String grants,String message,boolean present)throws Exception{
   int port=server(scenario);
   opt(port,grants).run(c->{assertNull(c.getStartupFailure());var mvc=mvc(c.getBean(AssistantV02SandboxBridge.class),true);
    var response=mvc.perform(request(message)).andExpect(status().isOk()).andExpect(jsonPath("$.v02.contractVersion").value("0.2"))
        .andExpect(jsonPath("$.v02.modelMode").value("MOCK")).andExpect(jsonPath("$.v02.resetContext").value(true))
        .andExpect(jsonPath("$.v02.sources.length()").value(present?1:0)).andReturn().getResponse().getContentAsString();
    assertFalse(response.contains("TRIAL-CHUNK"));assertFalse(response.contains("synthetic page marker"));assertFalse(response.contains("synthetic section marker"));
    var body=json.readTree(response);assertEquals(present?"ok":"insufficient_context",body.path("v02").path("status").asText());
    if(present){var source=body.path("v02").path("sources").get(0);assertTrue(source.has("page")^source.has("section"));if(scenario.equals("pdf"))assertEquals(2,source.path("page").asInt());if(scenario.equals("docx")||scenario.equals("txt"))assertTrue(source.path("section").isTextual());}
   });
   assertEquals("REQUEST 200",readLine());
 }
 private org.springframework.test.web.servlet.MockMvc mvc(AssistantV02SandboxBridge bridge,boolean allowed){
   when(jdbc.queryForList(contains("m.organization_id=?"),eq(String.class),eq(USER),eq(3L),eq(ORG))).thenReturn(allowed?List.of("ENTERPRISE"):List.of());
   var controller=new AssistantController(new AssistantKnowledge(jdbc),mock(LocalAssistantEngine.class),jdbc,null,null,false,Optional.empty(),Optional.of(bridge));
   SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal,null,List.of()));
   return MockMvcBuilders.standaloneSetup(controller).setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
      .setControllerAdvice(new OperationErrors(mock(AuditService.class))).build();
 }
 private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(String message)throws Exception{
   return post("/api/v1/assistant/chat").session(new MockHttpSession()).header("X-Assistant-Conversation",CONV).header("X-Organization-Id",ORG)
       .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("message",message,"history",List.of(Map.of("role","assistant","content","STALE SOURCE")),"currentPath","/enterprise/overview","currentScreen","fixture")));
 }
 private int server(String scenario)throws Exception{
  python=new ProcessBuilder(System.getProperty("assistant.v02.python"),"-B",System.getProperty("assistant.v02.server"),
     "--contract-dir",System.getProperty("assistant.v02.contract-dir"),"--scenario",scenario,"--conversation",CONV).redirectError(ProcessBuilder.Redirect.INHERIT).start();
  output=new BufferedReader(new InputStreamReader(python.getInputStream()));
  String ready=readLine();assertNotNull(ready);assertTrue(ready.startsWith("PORT "),ready);
  return Integer.parseInt(ready.substring(5));
 }
 private String readLine()throws Exception{
  try(var executor=Executors.newVirtualThreadPerTaskExecutor()){var task=executor.submit(output::readLine);try{return task.get(15,TimeUnit.SECONDS);}catch(TimeoutException ex){python.destroyForcibly();task.cancel(true);throw ex;}}
 }
}
