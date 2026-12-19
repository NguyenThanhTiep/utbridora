package vn.utbridora.auth.modules.internship.infrastructure;

import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.operations.OperationFailure;

/** Minimal picker labels: current case authority first, existing profile-field policy second. */
@Service
public class CaseLabels {
    public record Label(UUID caseId,String displayName,String studentCode,String enterpriseName,String termCode,String state) {}
    private record Source(UUID caseId,String student,String enterprise,String term,String share,String enterpriseName,String termCode,String state) {}
    private final WorkspaceRuntime workspace;
    private final NamedParameterJdbcTemplate jdbc;
    private final PlacementCandidateIdentity identities;
    private final InternshipNameSharing nameSharing;
    private final OperationsAccess operationsAccess;
    public CaseLabels(WorkspaceRuntime workspace,NamedParameterJdbcTemplate jdbc,PlacementCandidateIdentity identities,
            InternshipNameSharing nameSharing,OperationsAccess operationsAccess) {
        this.workspace=workspace;this.jdbc=jdbc;this.identities=identities;
        this.nameSharing=nameSharing;this.operationsAccess=operationsAccess;
    }
    @Transactional(readOnly=true)
    public List<Label> read(Authentication actor,List<UUID> caseIds) {
        if(caseIds==null || caseIds.isEmpty() || caseIds.size()>50 || caseIds.stream().anyMatch(Objects::isNull))
            throw new IllegalArgumentException("Select 1 to 50 cases");
        var ids=caseIds.stream().distinct().toList();
        // Revalidate the whole selected HR/Mentor chain (or school/self scope), not client-provided IDs.
        var cases=new HashMap<UUID,CaseRuntime.CaseRef>();
        for(var id:ids) cases.put(id,workspace.caseRef(actor,id));
        var sources=jdbc.query("""
            SELECT c.id,c.student_user_id,c.enterprise_org_id,c.term_id,c.state,e.name enterprise_name,t.term_code,pi.share_id
            FROM internship_cases c JOIN organizations e ON e.id=c.enterprise_org_id
            JOIN terms t ON t.id=c.term_id AND t.school_org_id=c.school_org_id
            LEFT JOIN placements p ON p.id=c.placement_id
            LEFT JOIN proposal_batches pb ON pb.cooperation_id=p.cooperation_id
            LEFT JOIN proposal_items pi ON pi.batch_id=pb.id AND pi.id=p.proposal_item_id AND pi.student_user_id=c.student_user_id
            WHERE c.id IN (:ids) ORDER BY c.id
            """,Map.of("ids",ids.stream().map(UUID::toString).toList()),(r,n)->new Source(UUID.fromString(r.getString("id")),
                r.getString("student_user_id"),r.getString("enterprise_org_id"),r.getString("term_id"),r.getString("share_id"),
                r.getString("enterprise_name"),r.getString("term_code"),r.getString("state")));
        var result=new ArrayList<Label>();
        for(var s:sources) {
            var identity=PlacementCandidateIdentity.Identity.hidden();
            if(s.share()!=null) try {identity=identities.read(actor,s.enterprise(),s.student(),s.term(),s.share());}
            catch(OperationFailure denied) {
                if(!(denied.status==403 && denied.code.equals("ACCESS_DENIED") || denied.status==404 && denied.code.equals("RESOURCE_NOT_FOUND"))) throw denied;
            }
            var name=identity.allowedFields().contains("displayName")?identity.displayName():null;
            var c=cases.get(s.caseId());
            if(operationsAccess.canReadEnterpriseCase(actor,c)) {
                name=nameSharing.workspaceName(s.student(),c.schoolOrgId().toString(),s.enterprise(),s.term(),name);
            }
            result.add(new Label(s.caseId(),name,
                identity.allowedFields().contains("studentCode")?identity.studentCode():null,s.enterpriseName(),s.termCode(),s.state()));
        }
        return List.copyOf(result);
    }
}
