package vn.utbridora.auth.freelance;
import java.time.Instant;import org.springframework.stereotype.Component;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import vn.utbridora.auth.files.*;import vn.utbridora.auth.files.FileContracts.*;import vn.utbridora.auth.contracts.ActorContext;
import static vn.utbridora.auth.meetings.MeetingData.*;
@Component @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceDeliveryFilePolicy implements FileResourcePolicy {
 final FreelanceStore s;final FreelanceAgreementPolicy policy;
 public FreelanceDeliveryFilePolicy(FreelanceStore s,FreelanceAgreementPolicy p){this.s=s;policy=p;}
 public ResourceType resourceType(){return ResourceType.FREELANCE_AGREEMENT;}
 public Grant check(ActorContext u,ResourceRef ref,FilePurpose purpose,Action action,Instant now){if(purpose!=FilePurpose.FREELANCE_DELIVERY)return Grant.deny();var p=s.forAgreement(ref.resourceId());var g=s.row("freelance_agreements",ref.resourceId());String side=policy.party(u.authentication(),p,g);if(action==Action.UPLOAD&&(!side.equals("STUDENT")||!java.util.Set.of("ACTIVE","REVISION_REQUIRED").contains(g.get("state"))||!policy.writable(g)))return Grant.deny();return Grant.owner(num(g,"version"),str(p,"school_org_id"),true);}
 public boolean mayReadFile(ActorContext u,String file,String uploader,ResourceRef ref,FilePurpose purpose){return u.actorId().equals(uploader)||s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_delivery_files f JOIN freelance_deliveries d ON d.id=f.delivery_id WHERE d.agreement_id=? AND f.file_id=?",Integer.class,ref.resourceId(),file)>0;}
}
