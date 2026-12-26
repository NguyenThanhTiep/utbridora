package vn.utbridora.auth.onboarding;

import java.time.Instant;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.*;
import vn.utbridora.auth.files.FileContracts.*;

@Component
public class ApplicationFilePolicy implements FileResourcePolicy {
    private final vn.utbridora.auth.authorization.AuthorizationPolicy permissions;
    private final JdbcTemplate jdbc;
    public ApplicationFilePolicy(JdbcTemplate jdbc,@org.springframework.context.annotation.Lazy vn.utbridora.auth.authorization.AuthorizationPolicy permissions) {this.jdbc=jdbc;this.permissions=permissions;}
    public ResourceType resourceType() {return ResourceType.ORGANIZATION_APPLICATION;}
    public Grant check(ActorContext actor,ResourceRef resource,FilePurpose purpose,Action action,Instant now) {
        if(purpose!=FilePurpose.VERIFICATION)return Grant.deny();
        var rows=jdbc.queryForList("SELECT version,state FROM organization_applications WHERE id=? AND owner_user_id=? FOR SHARE",resource.resourceId(),actor.actorId());
        if(rows.isEmpty()) {
            if(action==Action.UPLOAD || !reviewer(actor,resource.resourceId()))return Grant.deny();
            return Grant.owner(jdbc.queryForObject("SELECT version FROM organization_applications WHERE id=?",Long.class,resource.resourceId()),null,true);
        }
        var r=rows.getFirst();
        if(action==Action.UPLOAD && !java.util.Set.of("DRAFT","NEEDS_CHANGES").contains(r.get("state")))return Grant.deny();
        if(action==Action.UPLOAD && jdbc.queryForObject("SELECT COUNT(*) FROM org_email_proofs p JOIN users u ON u.id=p.user_id AND u.email=p.email_canonical WHERE u.id=?",Long.class,actor.actorId())==0)return Grant.deny();
        return Grant.owner(((Number)r.get("version")).longValue(),null,false);
    }
    private boolean reviewer(ActorContext actor,String application){return permissions!=null&&permissions.hasGlobal(actor.authentication(),"organization:admin:review")&&jdbc.queryForObject("SELECT COUNT(*) FROM organization_applications a WHERE a.id=? AND a.submission_no>0 AND a.owner_user_id<>? AND (a.nominee_user_id IS NULL OR a.nominee_user_id<>?) AND NOT EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=? AND m.organization_id=a.target_organization_id AND m.active=true)",Long.class,application,actor.actorId(),actor.actorId(),actor.actorId())==1;}
    @Override public boolean mayReadFile(ActorContext actor,String file,String owner,ResourceRef resource,FilePurpose purpose){return actor.actorId().equals(owner)||reviewer(actor,resource.resourceId())&&jdbc.queryForObject("SELECT COUNT(*) FROM org_submission_evidence e JOIN files f ON f.id=e.file_id WHERE e.application_id=? AND e.file_id=? AND f.scan_status='CLEAN' AND f.deleted_at IS NULL",Long.class,resource.resourceId(),file)>0;}
}
