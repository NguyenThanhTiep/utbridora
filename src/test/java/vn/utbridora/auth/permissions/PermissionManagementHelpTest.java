package vn.utbridora.auth.permissions;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PermissionManagementHelpTest {
    @Test void delegationDestinationsRequireTheNativeManageAndDelegatePair() {
        var auth=mock(Authentication.class);var jdbc=mock(JdbcTemplate.class);var core=mock(AuthorizationPolicy.class);
        var orgs=mock(OrganizationAuthority.class);var schools=mock(SchoolDelegationAccess.class);var workspace=mock(WorkspaceAuthority.class);
        String org="00000000-0000-4000-8000-000000000012";
        when(orgs.effectivePrimaryOrganizations(auth)).thenReturn(Set.of(org));
        when(jdbc.queryForObject("SELECT name FROM organizations WHERE id=?",String.class,org)).thenReturn("Synthetic enterprise");
        for(String prefix:List.of("SCREENING","FREELANCE_PROJECT")) {
            String delegated=prefix+"_DELEGATE",managed=prefix+"_MANAGE";
            when(orgs.findMandate(auth,org,delegated)).thenReturn(Optional.of(Map.of("permission_ceiling_json","[\""+delegated+"\"]")));
            assertFalse(PermissionManagementHelp.routes(auth,jdbc,core,orgs,schools,workspace).stream().anyMatch(r->String.valueOf(r.get("id")).startsWith(prefix.equals("SCREENING")?"screening-":"freelance-")));
            when(orgs.findMandate(auth,org,delegated)).thenReturn(Optional.of(Map.of("permission_ceiling_json","[\""+delegated+"\",\""+managed+"\"]")));
            assertTrue(PermissionManagementHelp.routes(auth,jdbc,core,orgs,schools,workspace).stream().anyMatch(r->String.valueOf(r.get("id")).startsWith(prefix.equals("SCREENING")?"screening-":"freelance-")));
        }
    }
}
