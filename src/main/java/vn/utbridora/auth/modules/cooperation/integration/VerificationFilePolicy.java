package vn.utbridora.auth.modules.cooperation.integration;

import java.time.Instant;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.files.FileResourcePolicy;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** T5 current draft guard and school reads bound to the current authorized submitted projection. */
@Component
public class VerificationFilePolicy implements FileResourcePolicy {
    private record Verification(String enterprise,String state,long version) {}
    private final JdbcTemplate jdbc;
    private final AuthorizationPolicy core;
    private final vn.utbridora.auth.modules.cooperation.application.VerificationService verifications;
    public VerificationFilePolicy(JdbcTemplate jdbc,AuthorizationPolicy core,@org.springframework.context.annotation.Lazy vn.utbridora.auth.modules.cooperation.application.VerificationService verifications) {this.jdbc=jdbc;this.core=core;this.verifications=verifications;}
    @Override public ResourceType resourceType() {return ResourceType.ENTERPRISE_VERIFICATION;}
    @Override public Grant check(ActorContext actor,ResourceRef resource,FilePurpose purpose,Action action,Instant now) {
        if(purpose!=FilePurpose.VERIFICATION) return Grant.deny();
        var row=jdbc.query("SELECT enterprise_org_id,state,version FROM enterprise_verifications WHERE id=? FOR SHARE",
            (r,n)->new Verification(r.getString(1),r.getString(2),r.getLong(3)),resource.resourceId()).stream().findFirst().orElse(null);
        if(row==null)return Grant.deny();
        if(actor.organizationId()!=null&&!actor.organizationId().equals(row.enterprise())) {
            if(action==Action.UPLOAD||verifications==null)return Grant.deny();
            var view=verifications.detail(actor.authentication(),actor.organizationId(),resource.resourceId(),true);
            return Grant.owner(view.version(),row.enterprise(),true);
        }
        if(!core.holdOrganization(actor.authentication(),row.enterprise(),Role.ENTERPRISE,"enterprise_verification:enterprise:manage")) return Grant.deny();
        if(action==Action.UPLOAD && !Set.of("DRAFT","NEEDS_CHANGES").contains(row.state())) throw failure(409,"STATE_CONFLICT");
        return Grant.owner(row.version(),row.enterprise(),true);
    }
    @Override public boolean mayReadFile(ActorContext actor,String fileId,String uploadedBy,ResourceRef resource,FilePurpose purpose) {
        if(actor.organizationId()==null||jdbc.queryForObject("SELECT COUNT(*) FROM enterprise_verifications WHERE id=? AND enterprise_org_id=?",Long.class,resource.resourceId(),actor.organizationId())>0)return actor.actorId().equals(uploadedBy);
        var view=verifications.detail(actor.authentication(),actor.organizationId(),resource.resourceId(),true);
        return view.data().evidenceFileIds().contains(fileId)&&jdbc.queryForObject("SELECT COUNT(*) FROM files WHERE id=? AND scan_status='CLEAN' AND deleted_at IS NULL",Long.class,fileId)>0;
    }
}
