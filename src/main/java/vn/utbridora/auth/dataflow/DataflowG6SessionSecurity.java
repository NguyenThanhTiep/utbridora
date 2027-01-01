package vn.utbridora.auth.dataflow;

import java.util.*;import org.springframework.context.annotation.*;import org.springframework.core.annotation.Order;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.SecurityContextRepository;import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.csrf.CsrfTokenRepository;import org.springframework.security.web.csrf.CsrfException;
import vn.utbridora.auth.security.*;import vn.utbridora.auth.user.UserRepository;import vn.utbridora.auth.authorization.EmergencyAuthority;import vn.utbridora.auth.audit.AuditService;

/** Original G6 AUTH-D registration of 001–004. Reuses native guards; shared SecurityConfig and all other routes are unchanged. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name={"app.dataflow.g6.enabled","app.dataflow.g5.enabled"},havingValue="true")
public class DataflowG6SessionSecurity {
 @Bean @Order(0) SecurityFilterChain dataflowG6SessionFilterChain(HttpSecurity http,SecurityContextRepository contexts,CsrfTokenRepository csrf,UserRepository users,EmergencyAuthority restrictions,AuditService audit)throws Exception{
  http.securityMatcher("/api/v1/dataflow/work-preview","/api/v1/dataflow/confirmations","/api/v1/dataflow/handoffs","/api/v1/dataflow/refresh")
   .csrf(c->c.csrfTokenRepository(csrf)).securityContext(c->c.securityContextRepository(contexts)).requestCache(c->c.disable())
   .formLogin(c->c.disable()).httpBasic(c->c.disable()).logout(c->c.disable())
   .authorizeHttpRequests(a->a.requestMatchers(HttpMethod.GET,"/api/v1/dataflow/work-preview").authenticated()
    .requestMatchers(HttpMethod.POST,"/api/v1/dataflow/confirmations","/api/v1/dataflow/handoffs","/api/v1/dataflow/refresh").authenticated().anyRequest().denyAll())
   .exceptionHandling(e->e.authenticationEntryPoint((request,response,failure)->error(response,401,"SESSION_EXPIRED"))
    .accessDeniedHandler((request,response,failure)->{var actor=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();String id=actor!=null&&actor.getPrincipal() instanceof AppPrincipal p?p.userId():null;try{audit.securityDenied(id,"AUTHORIZATION_DENIED");}catch(RuntimeException unavailable){org.slf4j.LoggerFactory.getLogger(DataflowG6SessionSecurity.class).warn("G6 denial audit unavailable; access remains denied");}error(response,403,failure instanceof CsrfException?"CSRF_INVALID":"ACCESS_DENIED");}))
   .addFilterAfter(new AccountGuardFilter(users,restrictions),SecurityContextHolderFilter.class);
  return http.build();
 }
 private static void error(jakarta.servlet.http.HttpServletResponse response,int status,String code)throws java.io.IOException{response.setStatus(status);response.setContentType("application/json");response.setHeader("Cache-Control","no-store");response.getWriter().write(tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(Map.of("error",Map.of("code",code,"message","Session, permission or CSRF validation failed","sourceSystem","UTBRIDORA","fields",List.of(),"correlationId",UUID.randomUUID(),"retryable",false))));}
}
