package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.EmergencyAuthority;
import vn.utbridora.auth.modules.cooperation.api.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.security.*;
import vn.utbridora.auth.user.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Production allowlist/live account/error boundary; owner policies are covered separately. */
class CooperationNextStepsSecurityChainTest {
    static final String USER="11111111-1111-4111-8111-111111111111",ORG="22222222-2222-4222-8222-222222222222",ID="33333333-3333-4333-8333-333333333333";
    AnnotationConfigWebApplicationContext context;MockMvc mvc;CooperationNextSteps steps;UserRepository users;Authentication actor;
    @Configuration @EnableWebSecurity @EnableWebMvc static class Config {
        @Bean UserRepository users(){return mock(UserRepository.class);}
        @Bean AuditService audit(){return mock(AuditService.class);}
        @Bean EmergencyAuthority restrictions(){return mock(EmergencyAuthority.class);}
        @Bean UserDetailsService details(){return mock(UserDetailsService.class);}
        @Bean CooperationNextSteps steps(){return mock(CooperationNextSteps.class);}
        @Bean CooperationNextStepsController controller(CooperationNextSteps s){return new CooperationNextStepsController(s);}
        @Bean DemandErrorHandler errors(){return new DemandErrorHandler();}
    }
    @BeforeEach void setup(){
        context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());context.register(Config.class,SecurityConfig.class);context.refresh();
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();steps=context.getBean(CooperationNextSteps.class);users=context.getBean(UserRepository.class);
        var u=new UserAccount();u.id=USER;u.status=AccountStatus.ACTIVE;u.securityVersion=0;when(users.findById(USER)).thenReturn(Optional.of(u));
        var principal=new AppPrincipal(USER,"synthetic@example.test","unused",0,List.of(new SimpleGrantedAuthority("ROLE_ENTERPRISE")));
        actor=UsernamePasswordAuthenticationToken.authenticated(principal,null,principal.getAuthorities());
        var waiting=new CooperationNextSteps.Advice("java","Đang chờ nhà trường xét duyệt.",List.of());
        when(steps.demand(any(),eq(ORG),eq(ID),eq(1L))).thenReturn(waiting);when(steps.cooperation(any(),eq(ORG),eq(ID),anyBoolean(),eq(1L))).thenReturn(waiting);
    }
    @AfterEach void close(){context.close();}
    String url(String route){return "/api/v1/"+route+"/"+ID+"/next-steps";}
    @ParameterizedTest @ValueSource(strings={"enterprise/demands","enterprise/cooperations","school/cooperations"})
    void currentAccountCanReachExactReadRoute(String route)throws Exception{
        String p=url(route);mvc.perform(get(p).servletPath(p).param("version","1").header("X-Organization-Id",ORG).with(authentication(actor)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.source").value("java")).andExpect(jsonPath("$.actions").isEmpty());
        if(route.endsWith("demands"))verify(steps).demand(any(),eq(ORG),eq(ID),eq(1L));else verify(steps).cooperation(any(),eq(ORG),eq(ID),eq(route.startsWith("school")),eq(1L));
    }
    @ParameterizedTest @ValueSource(strings={"enterprise/demands","enterprise/cooperations","school/cooperations"})
    void anonymousCannotRead(String route)throws Exception{String p=url(route);mvc.perform(get(p).servletPath(p).param("version","1").header("X-Organization-Id",ORG)).andExpect(status().isUnauthorized());verifyNoInteractions(steps);}
    @Test void ownerDenialIsNotConvertedToAdvice()throws Exception{
        when(steps.cooperation(any(),anyString(),anyString(),anyBoolean(),anyLong())).thenThrow(new DemandFailure(404,"RESOURCE_NOT_FOUND","Không có hồ sơ được phép."));
        String p=url("enterprise/cooperations");mvc.perform(get(p).servletPath(p).param("version","1").header("X-Organization-Id",ORG).with(authentication(actor))).andExpect(status().isNotFound());
    }
    @Test void revokedAccountDoesNotReachOwner()throws Exception{when(users.findById(USER)).thenReturn(Optional.empty());String p=url("enterprise/cooperations");mvc.perform(get(p).servletPath(p).param("version","1").header("X-Organization-Id",ORG).with(authentication(actor))).andExpect(status().isUnauthorized());verifyNoInteractions(steps);}
    @Test void writeMethodRemainsDenied()throws Exception{String p=url("enterprise/cooperations");mvc.perform(post(p).servletPath(p).with(csrf()).with(authentication(actor))).andExpect(status().isForbidden());verifyNoInteractions(steps);}
    @Test void unknownChildRemainsDenied()throws Exception{String p=url("enterprise/cooperations")+"/unexpected";mvc.perform(get(p).servletPath(p).with(authentication(actor))).andExpect(status().isForbidden());verifyNoInteractions(steps);}
    @Test void missingVersionIsRejectedByController()throws Exception{String p=url("enterprise/cooperations");mvc.perform(get(p).servletPath(p).header("X-Organization-Id",ORG).with(authentication(actor))).andExpect(status().isBadRequest());verifyNoInteractions(steps);}
}
