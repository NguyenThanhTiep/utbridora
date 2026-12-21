package vn.utbridora.auth.screening;

import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

/** Exercise the actual capability dispatcher, independently of AI access mocks. */
class ScreeningAiAuthorityTest {
    final String actor=UUID.randomUUID().toString();
    final Authentication auth=mock(Authentication.class);
    final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    final ScreeningAuthority authority=spy(new ScreeningAuthority(mock(JdbcTemplate.class),mock(OrganizationAuthority.class),core));
    final Map<String,Object> plan=Map.of("id",UUID.randomUUID().toString(),"enterprise_org_id",UUID.randomUUID().toString(),"school_org_id",UUID.randomUUID().toString());
    @BeforeEach void init(){when(auth.isAuthenticated()).thenReturn(true);when(auth.getPrincipal()).thenReturn(new AppPrincipal(actor,"synthetic@example.test","",0,List.of()));when(core.isSelf(auth,actor)).thenReturn(true);doReturn(Optional.empty()).when(authority).findMandate(any(),anyString(),anyString(),anyString());doReturn(List.of()).when(authority).assignments(plan);}
    @Test void rootManageIsNotInterviewAssessOrPublishResult(){
        doReturn(Optional.of(Map.of("id","root"))).when(authority).findMandate(eq(auth),anyString(),anyString(),eq("SCREENING_MANAGE"));
        assertTrue(authority.can(auth,plan,"MANAGE"));
        for(String capability:List.of("INTERVIEW","ASSESS","RESULT_PUBLISH"))assertEquals(404,assertThrows(OperationFailure.class,()->authority.require(auth,plan,capability)).status);
    }
    @ParameterizedTest @ValueSource(strings={"MANAGE","INTERVIEW","ASSESS"}) void assignmentDoesNotImplyOtherCapabilities(String capability){
        doReturn(List.of(Map.of("user_id",actor,"capabilities_json","[\""+capability+"\"]"))).when(authority).assignments(plan);
        for(String other:List.of("MANAGE","INTERVIEW","ASSESS"))assertEquals(other.equals(capability),authority.can(auth,plan,other));
    }
    @Test void revokedCurrentIdentityCannotUseOldAssignment(){
        doReturn(List.of(Map.of("user_id",actor,"capabilities_json","[\"INTERVIEW\",\"ASSESS\"]"))).when(authority).assignments(plan);when(core.isSelf(auth,actor)).thenReturn(false);
        assertFalse(authority.can(auth,plan,"INTERVIEW"));assertFalse(authority.can(auth,plan,"ASSESS"));verify(authority,never()).assignments(plan);
    }
}
