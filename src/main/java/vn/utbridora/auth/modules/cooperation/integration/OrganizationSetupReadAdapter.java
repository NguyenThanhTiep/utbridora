package vn.utbridora.auth.modules.cooperation.integration;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.contracts.onboarding.OrganizationSetupReadPort;
import vn.utbridora.auth.modules.student.application.AcademicCatalogManagement;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
@Component public class OrganizationSetupReadAdapter implements OrganizationSetupReadPort {
    private final JdbcTemplate jdbc;private final AcademicCatalogManagement catalog;private final SchoolDelegationAccess delegations;
    public OrganizationSetupReadAdapter(JdbcTemplate jdbc,AcademicCatalogManagement catalog,SchoolDelegationAccess delegations){this.jdbc=jdbc;this.catalog=catalog;this.delegations=delegations;}
    @Transactional(propagation=Propagation.MANDATORY) public List<String> missing(String org,String type){var missing=new ArrayList<String>();if(type.equals("ENTERPRISE")){if(jdbc.queryForObject("SELECT COUNT(*) FROM enterprise_verifications WHERE enterprise_org_id=? AND state='APPROVED'",Long.class,org)==0)missing.add("SCHOOL_VERIFICATION_MISSING");return missing;}var terms=jdbc.queryForList("SELECT id FROM terms WHERE school_org_id=? AND status='ACTIVE' ORDER BY id FOR SHARE",String.class,org);if(terms.isEmpty()){missing.add("TERM_MISSING");missing.add("CATALOG_MISSING");missing.add("DELEGATION_MISSING");return missing;}if(terms.stream().noneMatch(catalog::activatable))missing.add("CATALOG_MISSING");boolean delegated=false;for(var d:jdbc.queryForList("SELECT d.id,d.user_id,d.term_id,p.permission_code FROM school_delegations d JOIN terms t ON t.id=d.term_id JOIN school_delegation_permissions p ON p.assignment_id=d.id WHERE d.school_org_id=? AND d.active=true AND t.status='ACTIVE' ORDER BY d.id,p.permission_code LIMIT 5000",org))if(delegations.currentAssignment(d.get("id").toString(),d.get("user_id").toString(),org,d.get("term_id").toString(),d.get("permission_code").toString())){delegated=true;break;}if(!delegated)missing.add("DELEGATION_MISSING");return missing;}
}
