package vn.utbridora.auth.partner;
import java.time.Instant;import java.util.*;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.stereotype.Component;
import vn.utbridora.auth.contracts.ActorContext;import vn.utbridora.auth.files.*;import vn.utbridora.auth.files.FileContracts.*;import vn.utbridora.auth.onboarding.PartnerAuthority;
import static vn.utbridora.auth.partner.PartnerJson.*;
/** Current publication/release and exact slot guards also protect the old File Service routes. */
@Component
public class PartnerMediaPolicy implements FileResourcePolicy {
    private final JdbcTemplate jdbc;private final PartnerAuthority authority;private final DirectoryReadBudget budget;
    @org.springframework.beans.factory.annotation.Value("${app.partner-directory.enabled:false}") private boolean enabled;
    public PartnerMediaPolicy(JdbcTemplate j,PartnerAuthority a,DirectoryReadBudget b){jdbc=j;authority=a;budget=b;}
    public ResourceType resourceType(){return ResourceType.PARTNER_PROFILE;}
    @Override
    public Grant checkWorkspaceLogo(ActorContext actor,ResourceRef resource,FilePurpose purpose,String fileId){
        if(!enabled||purpose!=FilePurpose.PARTNER_MEDIA||actor.organizationId()==null)return Grant.deny();
        var p=root(resource.resourceId());
        String org=p.get("organization_id").toString();
        if(!org.equals(actor.organizationId())||!released(p,PartnerProfiles.FULL))return Grant.deny();
        authority.requireWorkspaceMember(actor.authentication(),org);
        if(jdbc.queryForList("""
                SELECT file_id FROM partner_publication_files
                WHERE profile_id=? AND publication_version=? AND slot='LOGO' AND file_id=? FOR SHARE
                """,String.class,p.get("id"),p.get("published_version"),fileId).isEmpty())return Grant.deny();
        return Grant.owner(((Number)p.get("published_version")).longValue(),org,true);
    }
    public Grant check(ActorContext actor,ResourceRef resource,FilePurpose purpose,Action action,Instant now){
        if(!enabled)throw vn.utbridora.auth.operations.WorkflowValues.failure(503,"DEPENDENCY_UNAVAILABLE");
        if(purpose!=FilePurpose.PARTNER_MEDIA)return Grant.deny();var p=root(resource.resourceId());String org=p.get("organization_id").toString();authority.legal(org);
        if(actor.organizationId()!=null&&actor.organizationId().equals(org)){try{authority.require(actor.authentication(),org,"partner:profile:manage");return Grant.owner(((Number)p.get("draft_version")).longValue(),org,true);}catch(vn.utbridora.auth.operations.OperationFailure e){if(e.status!=403&&e.status!=404)throw e;}}
        if(action==Action.UPLOAD)return Grant.deny();
        if(actor.organizationId()!=null)authority.require(actor.authentication(),actor.organizationId(),"partner:directory:read");else authority.discovery(actor.authentication());
        if(!released(p,actor.organizationId()==null?"EMAIL_VERIFIED_DISCOVERY":"VERIFIED_PARTNER"))return Grant.deny();
        if(action==Action.READ_METADATA)budget.consume(actor.actorId());return Grant.owner(((Number)p.get("draft_version")).longValue(),org,true);
    }
    public boolean mayReadFile(ActorContext actor,String id,String uploader,ResourceRef resource,FilePurpose purpose){var p=root(resource.resourceId());String org=p.get("organization_id").toString();
        if(org.equals(actor.organizationId()))try{authority.require(actor.authentication(),org,"partner:profile:manage");return true;}catch(vn.utbridora.auth.operations.OperationFailure e){if(e.status!=403&&e.status!=404)throw e;}
        return released(p,actor.organizationId()==null?"EMAIL_VERIFIED_DISCOVERY":"VERIFIED_PARTNER")&&jdbc.queryForObject("SELECT COUNT(*) FROM partner_publication_files b JOIN files f ON f.id=b.file_id WHERE b.profile_id=? AND b.publication_version=? AND b.file_id=? AND f.scan_status='CLEAN' AND f.deleted_at IS NULL",Long.class,p.get("id"),p.get("published_version"),id)>0;
    }
    private Map<String,Object> root(String id){return jdbc.queryForList("SELECT * FROM partner_profiles WHERE id=? FOR SHARE",uuid(id)).stream().findFirst().orElseThrow(()->vn.utbridora.auth.operations.WorkflowValues.failure(404,"RESOURCE_NOT_FOUND"));}
    private boolean released(Map<String,Object> p,String audience){if(p.get("published_version")==null)return false;var entries=jdbc.queryForList("SELECT e.groups_json FROM partner_audience_release_entries e JOIN partner_audience_release_sets s ON s.profile_id=e.profile_id AND s.release_version=e.release_version WHERE e.profile_id=? AND e.release_version=? AND e.audience=? AND s.publication_version=?",p.get("id"),p.get("current_release_version"),audience,p.get("published_version"));return entries.size()==1&&strings(stored(entries.getFirst().get("groups_json"))).contains("CORE");}
}
