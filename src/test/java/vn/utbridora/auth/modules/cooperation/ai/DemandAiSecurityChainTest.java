package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import vn.utbridora.auth.ai.AiConnection;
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

/** Runs the production HTTP allowlist, CSRF and live-account filter, not only standalone MVC. */
class DemandAiSecurityChainTest {
    static final String USER="11111111-1111-4111-8111-111111111111";
    static final String ORG="22222222-2222-4222-8222-222222222222";
    static final String ROOT="/api/v1/enterprise/demands/ai-draft";
    static final String BODY="{\"scope\":{\"schoolOrgId\":\"33333333-3333-4333-8333-333333333333\",\"termId\":\"44444444-4444-4444-8444-444444444444\",\"academicCatalogVersion\":\"v1\",\"taxonomyVersion\":\"v1\",\"demandId\":null,\"expectedVersion\":null},\"description\":\"Cần tuyển 20 sinh viên thực tập Backend Java trong 12 tuần.\"}";
    AnnotationConfigWebApplicationContext context; MockMvc mvc;
    DemandDraftAccess access; AiConnection connection; UserRepository users; Authentication actor;

    @Configuration @EnableWebSecurity @EnableWebMvc
    static class Config {
        @Bean UserRepository users(){return mock(UserRepository.class);}
        @Bean AuditService audit(){return mock(AuditService.class);}
        @Bean EmergencyAuthority restrictions(){return mock(EmergencyAuthority.class);}
        @Bean UserDetailsService details(){return mock(UserDetailsService.class);}
        @Bean DemandDraftAccess access(){return mock(DemandDraftAccess.class);}
        @Bean AiConnection connection(){return mock(AiConnection.class);}
        @Bean DemandDraftService drafts(DemandDraftAccess a,AiConnection c){return new DemandDraftService(a,c);}
        @Bean DemandAiController controller(DemandDraftService s,DemandDraftAccess a){return new DemandAiController(s,a);}
        @Bean DemandErrorHandler errors(){return new DemandErrorHandler();}
    }
    @BeforeEach void setup(){
        context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());
        context.register(Config.class,SecurityConfig.class);context.refresh();
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        access=context.getBean(DemandDraftAccess.class);connection=context.getBean(AiConnection.class);users=context.getBean(UserRepository.class);
        var u=new UserAccount();u.id=USER;u.status=AccountStatus.ACTIVE;u.securityVersion=0;
        when(users.findById(USER)).thenReturn(Optional.of(u));
        var p=new AppPrincipal(USER,"actor@example.test","unused",0,List.of(new SimpleGrantedAuthority("ROLE_ENTERPRISE")));
        actor=UsernamePasswordAuthenticationToken.authenticated(p,null,p.getAuthorities());
        when(access.load(any(),eq(ORG),any())).thenReturn(new DemandDraftAccess.Snapshot(USER,"context",List.of(),List.of(),true));
        when(connection.generate(any(),anyString(),anyString(),anyString(),any(),any(),any())).thenAnswer(inv->{((Runnable)inv.getArgument(4)).run();return new AiConnection.Result(null,"java",null,"DISABLED");});
    }
    @AfterEach void close(){context.close();}
    MockHttpServletRequestBuilder preview(){return post(ROOT).servletPath(ROOT).with(authentication(actor)).with(csrf()).header("X-Organization-Id",ORG).contentType("application/json").content(BODY);}
    String checkBody(){return BODY.substring(0,BODY.lastIndexOf(",\"description\""))+",\"contextVersion\":\"context\"}";}

    @Test void authenticatedPreviewReachesBusinessGuardThroughProductionChain()throws Exception{
        mvc.perform(preview()).andExpect(status().isOk()).andExpect(jsonPath("$.mode").value("local-java"));
        verify(access,times(3)).load(any(),eq(ORG),any());verify(connection).generate(any(),anyString(),anyString(),anyString(),any(),any(),any());
    }
    @Test void authenticatedContextValidationReachesGuard()throws Exception{
        mvc.perform(post(ROOT+"/validate-context").servletPath(ROOT+"/validate-context").with(authentication(actor)).with(csrf()).header("X-Organization-Id",ORG).contentType("application/json").content(checkBody())).andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(true));
        verify(access).check(any(),eq(ORG),any());verifyNoInteractions(connection);
    }
    @Test void anonymousPreviewRemainsUnauthorized()throws Exception{
        mvc.perform(post(ROOT).servletPath(ROOT).with(csrf()).header("X-Organization-Id",ORG).contentType("application/json").content(BODY)).andExpect(status().isUnauthorized());verifyNoInteractions(access,connection);
    }
    @Test void csrfRemainsMandatory()throws Exception{
        mvc.perform(post(ROOT).servletPath(ROOT).with(authentication(actor)).header("X-Organization-Id",ORG).contentType("application/json").content(BODY)).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("CSRF_INVALID"));verifyNoInteractions(access,connection);
    }
    @Test void businessDenialNeverCallsProviderOrFallback()throws Exception{
        when(access.load(any(),eq(ORG),any())).thenThrow(new DemandFailure(403,"ACCESS_DENIED","Sai quyền doanh nghiệp"));
        mvc.perform(preview()).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));verify(access).load(any(),eq(ORG),any());verifyNoInteractions(connection);
    }
    @Test void revokedAccountNeverReachesBusinessGuard()throws Exception{
        when(users.findById(USER)).thenReturn(Optional.empty());mvc.perform(preview()).andExpect(status().isUnauthorized());verifyNoInteractions(access,connection);
    }
    @Test void unknownSubrouteRemainsDenied()throws Exception{
        mvc.perform(post(ROOT+"/unregistered").servletPath(ROOT+"/unregistered").with(authentication(actor)).with(csrf()).header("X-Organization-Id",ORG).contentType("application/json").content(BODY)).andExpect(status().isForbidden());verifyNoInteractions(access,connection);
    }
    @Test void wrongMethodIsNotOpened()throws Exception{
        mvc.perform(get(ROOT).servletPath(ROOT).with(authentication(actor))).andExpect(status().isForbidden());verifyNoInteractions(access,connection);
    }
}
