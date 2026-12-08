package vn.utbridora.auth.modules.cooperation.application;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.modules.cooperation.port.*;
import vn.utbridora.auth.modules.student.port.StudentConsentPort;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** T5-owned eligibility only. Reuses the existing purpose/consent lineage and current sharing policy. */
@Component
public class ScreeningSourceAdapter implements ScreeningSourcePort {
    private final ProposalService proposals;private final JdbcTemplate jdbc;private final StudentConsentPort consents;private final SchoolSharingPolicyPort policies;
    public ScreeningSourceAdapter(ProposalService proposals,JdbcTemplate jdbc,StudentConsentPort consents,SchoolSharingPolicyPort policies){this.proposals=proposals;this.jdbc=jdbc;this.consents=consents;this.policies=policies;}
    @Transactional(propagation=Propagation.MANDATORY,noRollbackFor=vn.utbridora.auth.operations.OperationFailure.class) public Source require(Authentication auth,String proposal){
        var c=proposals.cooperationForItem(uuid(proposal));var i=proposals.item(proposal);Instant now=Instant.now();
        if(!"APPROVED".equals(c.state())||!"SHARED".equals(i.state())||i.placementId()!=null||!now.isBefore(i.reservationUntil())||i.shareId()==null||i.invitationId()==null)throw failure(409,"SCREENING_SOURCE_INVALID");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM internship_invitations WHERE id=? AND student_user_id=? AND state='ACCEPTED'",Integer.class,i.invitationId(),i.studentUserId())!=1)throw failure(409,"SCREENING_SOURCE_INVALID");
        var term=jdbc.queryForMap("SELECT status,end_date FROM terms WHERE id=? FOR SHARE",c.termId());if(!"ACTIVE".equals(term.get("status")))throw failure(409,"SCREENING_SOURCE_INVALID");
        var share=jdbc.query("SELECT data_json FROM profile_shares WHERE id=? AND proposal_item_id=? FOR SHARE",(r,n)->JSON.readValue(r.getString(1),ProfileShareService.Share.class),i.shareId(),proposal).stream().findFirst().orElseThrow(()->failure(409,"SCREENING_SOURCE_INVALID"));
        if(!share.proposalItemId().equals(proposal)||!share.studentUserId().equals(i.studentUserId())||!share.schoolOrgId().equals(c.schoolOrgId())||!share.termId().equals(c.termId())||!share.recipientOrgId().equals(c.enterpriseOrgId())||!"INTERNSHIP_SELECTION".equals(share.purpose())||share.revokedAt()!=null||now.isBefore(share.validFrom())||!now.isBefore(share.expiresAt()))throw failure(409,"SCREENING_SOURCE_INVALID");
        var fields=share.fieldWhitelist().stream().filter(policies.current(c.schoolOrgId(),c.termId()).allowedFields()::contains).toList();if(fields.isEmpty())throw failure(409,"SCREENING_SOURCE_INVALID");
        var grant=consents.lockAndCheckForShare(ActorContext.fromAuthenticatedWorkflow(auth,c.enterpriseOrgId()),new StudentConsentPort.GrantCheck(share.consentId(),share.consentVersion(),share.shareId(),i.studentUserId(),c.schoolOrgId(),c.termId(),c.enterpriseOrgId(),"INTERNSHIP_SELECTION",fields));if(!grant.valid())throw failure(409,"SCREENING_SOURCE_INVALID");
        Instant termEnd=((java.sql.Date)term.get("end_date")).toLocalDate().plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();Instant until=List.of(i.reservationUntil(),share.expiresAt(),grant.validUntil(),termEnd).stream().min(Comparator.naturalOrder()).orElseThrow();
        String stamp=OperationLedger.payloadHash(List.of(proposal,i.version(),share.shareId(),share.shareVersion(),share.consentId(),share.consentVersion()));
        return new Source(c.cooperationId(),c.enterpriseOrgId(),c.schoolOrgId(),c.termId(),i.studentUserId(),i.version(),until,stamp);
    }
}
