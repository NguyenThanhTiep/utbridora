package vn.utbridora.auth.dataflow;
import org.junit.jupiter.api.*;import org.springframework.context.annotation.*;import org.springframework.core.annotation.Order;import org.springframework.core.env.MapPropertySource;import org.springframework.mock.web.*;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;import org.springframework.security.config.annotation.web.builders.HttpSecurity;import org.springframework.security.web.*;import org.springframework.security.web.context.*;import org.springframework.security.web.csrf.*;
import org.springframework.test.web.servlet.*;import org.springframework.test.web.servlet.setup.MockMvcBuilders;import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import vn.utbridora.auth.user.UserRepository;import vn.utbridora.auth.authorization.EmergencyAuthority;import vn.utbridora.auth.audit.AuditService;import vn.utbridora.auth.security.AccountGuardFilter;
import static org.junit.jupiter.api.Assertions.*;import static org.mockito.Mockito.*;import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Anonymous filter-chain regression. No mocked authenticated principal, SQL or native-session runtime claim. */
class DataflowG6SessionSecurityTest {
 AnnotationConfigWebApplicationContext context;MockMvc mvc;
 @Configuration(proxyBeanMethods=false) @EnableWebSecurity @EnableWebMvc @Import(DataflowG6SessionSecurity.class)
 static class Config {
  @Bean SecurityContextRepository contexts(){return new HttpSessionSecurityContextRepository();}@Bean CsrfTokenRepository csrf(){return new HttpSessionCsrfTokenRepository();}
  @Bean UserRepository users(){return mock(UserRepository.class);}@Bean EmergencyAuthority restrictions(){return mock(EmergencyAuthority.class);}@Bean AuditService audit(){return mock(AuditService.class);}
  @Bean @Order(1000) SecurityFilterChain fallback(HttpSecurity http)throws Exception{return http.authorizeHttpRequests(a->a.anyRequest().denyAll()).build();}
 }
 @BeforeEach void setup(){context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("g6-feature",java.util.Map.of("app.dataflow.g6.enabled","true","app.dataflow.g5.enabled","true")));context.register(Config.class);context.refresh();mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();}
 @AfterEach void close(){context.close();}
 @Test void forgedActorHeadersCannotReplaceNativeSession()throws Exception{mvc.perform(get("/api/v1/dataflow/work-preview").header("X-Actor-Id",java.util.UUID.randomUUID()).header("X-Role","ADMIN")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("SESSION_EXPIRED"));}
 @Test void postStillRequiresCsrfBeforeAnyGateway()throws Exception{mvc.perform(post("/api/v1/dataflow/confirmations").contentType("application/json").content("{}")).andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));}
 @Test void scopedChainRetainsNativeGuardAndDoesNotCaptureNativeReports(){var chains=context.getBean(FilterChainProxy.class).getFilterChains();var first=chains.getFirst();var g6=new MockHttpServletRequest("GET","/api/v1/dataflow/work-preview");g6.setServletPath("/api/v1/dataflow/work-preview");assertTrue(first.matches(g6));var nativeRoute=new MockHttpServletRequest("GET","/api/v1/t3/reports");nativeRoute.setServletPath("/api/v1/t3/reports");assertFalse(first.matches(nativeRoute));assertTrue(first.getFilters().stream().anyMatch(f->f instanceof CsrfFilter));assertTrue(first.getFilters().stream().anyMatch(f->f instanceof AccountGuardFilter));}
}
