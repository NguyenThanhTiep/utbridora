package vn.utbridora.auth.onboarding;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.EmergencyAuthority;
import vn.utbridora.auth.contracts.onboarding.OrganizationSetupReadPort;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@Service public class OrganizationReadiness {
    private final JdbcTemplate jdbc;private final OnboardingIdentity identity;private final OrganizationAuthority authority;private final OrganizationSetupReadPort setup;private final EmergencyAuthority restrictions;
    public OrganizationReadiness(JdbcTemplate jdbc,OnboardingIdentity identity,OrganizationAuthority authority,OrganizationSetupReadPort setup,EmergencyAuthority restrictions){this.jdbc=jdbc;this.identity=identity;this.authority=authority;this.setup=setup;this.restrictions=restrictions;}
    @Transactional public Map<String,Object> read(Authentication auth,String org){String user=identity.current(auth);if(jdbc.queryForObject("SELECT COUNT(*) FROM organizations o WHERE o.id=? AND (EXISTS(SELECT 1 FROM memberships m WHERE m.organization_id=o.id AND m.user_id=? AND m.active=true) OR EXISTS(SELECT 1 FROM organization_mandates d WHERE d.organization_id=o.id AND d.subject_user_id=?))",Long.class,uuid(org),user,user)!=1)throw failure(404,"RESOURCE_NOT_FOUND");var o=authority.organization(org,false);var missing=new ArrayList<String>();if(!o.get("status").equals("VERIFIED")||restrictions.denied(user,org,null))missing.add("ORGANIZATION_NOT_VERIFIED");var mandates=jdbc.queryForList("SELECT * FROM organization_mandates WHERE organization_id=? AND subject_user_id=? ORDER BY valid_until DESC",org,user);if(mandates.isEmpty())missing.add("REPRESENTATIVE_MISSING");else if(mandates.stream().noneMatch(authority::effective))missing.add("MANDATE_EXPIRED");missing.addAll(setup.missing(org,o.get("type").toString()));return Map.of("organizationId",org,"operational",missing.isEmpty(),"missing",missing);}
}
