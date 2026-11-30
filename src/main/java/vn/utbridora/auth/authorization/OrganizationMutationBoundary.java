package vn.utbridora.auth.authorization;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
/** Legacy administration remains available for legacy data; it cannot bypass managed authority workflows. */
@Component public class OrganizationMutationBoundary {
    private final JdbcTemplate jdbc;public OrganizationMutationBoundary(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public void membership(String user,String org,boolean revoke){if(org==null)return;if(revoke&&jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE organization_id=? AND subject_user_id=? AND state='ACTIVE'",Long.class,org,user)>0)throw failure(409,"SECOND_APPROVAL_REQUIRED");if(jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE id=? AND data_mode<>'LEGACY'",Long.class,org)>0)throw failure(409,"ORGANIZATION_MEMBER_WORKFLOW_REQUIRED");}
    public void legacyRoot(String org){if(jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE id=? AND data_mode<>'LEGACY'",Long.class,org)>0)throw failure(409,"MANDATE_ROOT_REQUIRED");}
    public void demoVerify(String org){if(jdbc.queryForObject("SELECT COUNT(*) FROM organizations o WHERE o.id=? AND (o.data_mode<>'LEGACY' OR o.status='SUSPENDED' OR EXISTS(SELECT 1 FROM network_emergency_restrictions r WHERE r.organization_id=o.id AND r.restriction_state='ACTIVE'))",Long.class,org)>0)throw failure(409,"ORGANIZATION_REVIEW_REQUIRED");}
}
