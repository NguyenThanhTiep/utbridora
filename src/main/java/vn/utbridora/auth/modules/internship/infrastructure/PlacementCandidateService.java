package vn.utbridora.auth.modules.internship.infrastructure;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.NOT_FOUND;

/** Bounded scoped discovery only. The existing intake command revalidates every selection at commit. */
@Service
public class PlacementCandidateService {
    public record Candidate(String placementId,String placementState,String caseState,boolean selectable,String reasonCode,
        List<String> allowedIdentityFields,String displayName,String studentCode) {}
    public record Page(long cohortVersion,List<Candidate> content,int page,int size,long totalElements,int totalPages) {}
    private final JdbcWorkspaceSession session;private final WorkspaceAuthority authority;
    private final PlacementReadPort placements;private final JdbcTemplate jdbc;private final PlacementCandidateIdentity identities;
    public PlacementCandidateService(JdbcWorkspaceSession session,WorkspaceAuthority authority,PlacementReadPort placements,
        JdbcTemplate jdbc,PlacementCandidateIdentity identities) {
        this.session=session;this.authority=authority;this.placements=placements;this.jdbc=jdbc;this.identities=identities;
    }
    @Transactional
    public Page list(Authentication actor,UUID cohortId,int page,int size) {
        if(page<0 || page>10000 || size<1 || size>100) throw new IllegalArgumentException("Invalid pagination");
        var cohort=session.cohort(cohortId);if(cohort==null) throw new WorkspaceRuleException(NOT_FOUND);
        var scope=cohort.scope();authority.requireHr(actor,scope,null);
        var source=placements.findIntakeCandidates(scope.schoolOrgId().toString(),scope.enterpriseOrgId().toString(),scope.termId().toString(),page,size);
        var result=new ArrayList<Candidate>();
        for(var row:source.content()) {
            var p=row.placement();
            // Defense against an inconsistent owner adapter; never reveal a foreign placement.
            if(!scope.schoolOrgId().toString().equals(p.schoolOrgId()) || !scope.enterpriseOrgId().toString().equals(p.enterpriseOrgId())
                || !scope.termId().toString().equals(p.termId())) throw new WorkspaceRuleException(NOT_FOUND);
            var cases=jdbc.query("SELECT id,state,student_user_id,school_org_id,enterprise_org_id,term_id FROM internship_cases WHERE placement_id=?",
                (r,n)->new String[]{r.getString("id"),r.getString("state"),r.getString("student_user_id"),r.getString("school_org_id"),r.getString("enterprise_org_id"),r.getString("term_id")},p.placementId());
            String state=null,reason="WAITING_HANDOFF";
            if(!cases.isEmpty()) {
                var c=cases.getFirst();
                if(!p.studentUserId().equals(c[2]) || !p.schoolOrgId().equals(c[3]) || !p.enterpriseOrgId().equals(c[4]) || !p.termId().equals(c[5]))
                    throw new WorkspaceRuleException(NOT_FOUND);
                state=c[1];
                var bound=jdbc.queryForList("SELECT cohort_id FROM internship_cohort_cases WHERE case_id=?",String.class,c[0]);
                reason=!Set.of("WAITING_START","IN_PROGRESS").contains(state)?"PLACEMENT_UNAVAILABLE"
                    :!bound.isEmpty()?(cohortId.toString().equals(bound.getFirst())?"ALREADY_PRESENT":"PLACEMENT_UNAVAILABLE"):"NONE";
            }
            if(!Set.of("APPROVED","ACTIVE").contains(p.state()) || p.approvedAt()==null) reason="PLACEMENT_UNAVAILABLE";
            var identity=PlacementCandidateIdentity.Identity.hidden();
            if(row.shareId()!=null) try {
                identity=identities.read(actor,p.enterpriseOrgId(),p.studentUserId(),p.termId(),row.shareId());
            } catch(OperationFailure denied) {
                if(!(denied.status==403 && denied.code.equals("ACCESS_DENIED") || denied.status==404 && denied.code.equals("RESOURCE_NOT_FOUND"))) throw denied;
            }
            result.add(new Candidate(p.placementId(),p.state(),state,reason.equals("NONE"),reason,
                identity.allowedFields(),identity.displayName(),identity.studentCode()));
        }
        return new Page(cohort.version(),List.copyOf(result),page,size,source.totalElements(),(int)((source.totalElements()+size-1)/size));
    }
}
