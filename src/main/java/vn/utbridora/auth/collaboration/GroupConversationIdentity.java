package vn.utbridora.auth.collaboration;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.infrastructure.InternshipNameSharing;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.actor;

@Component
public class GroupConversationIdentity {
    private final JdbcTemplate jdbc;private final AuthorizationPolicy core;private final ConversationIdentityProjection projection;
    private final InternshipNameSharing internshipNames;
    private final org.springframework.beans.factory.ObjectProvider<GroupConversationOwner> owners;
    public GroupConversationIdentity(JdbcTemplate jdbc,AuthorizationPolicy core,ConversationIdentityProjection projection,InternshipNameSharing internshipNames,org.springframework.beans.factory.ObjectProvider<GroupConversationOwner> owners){this.jdbc=jdbc;this.core=core;this.projection=projection;this.internshipNames=internshipNames;this.owners=owners;}
    public Map<String,String> labels(Authentication auth,GroupConversationOwner.Access access,Set<String> requested){
        var labels=new HashMap<String,String>();
        if(!access.ownerType().equals("GROUP"))return owners.getObject().adapter(access.ownerType()).labels(auth,access,requested);
        // Duy's staff badges/names use the current owner roster, whose HR/Mentor chain was revalidated.
        // Student names below still require the existing explicit profile-field release.
        for(var member:access.members())if(requested.contains(member.userId())&&!member.staffRoles().isEmpty()) {
            String name=jdbc.queryForObject("SELECT display_name FROM users WHERE id=?",String.class,member.userId());
            if(name!=null&&!name.isBlank())labels.put(member.userId(),name.strip());
        }
        // Room membership alone never releases another student's name; explicit consent is still required.
        if (core.hasOrganization(auth, access.enterpriseOrgId(), Role.ENTERPRISE, "student_profile:shared:read")) {
            var allowed = access.members().stream().map(GroupConversationOwner.Member::userId).collect(java.util.stream.Collectors.toSet());
            var rows = jdbc.queryForList("SELECT c.student_user_id,i.share_id FROM internship_cohort_cases b JOIN internship_cases c ON c.id=b.case_id JOIN placements p ON p.id=c.placement_id JOIN proposal_items i ON i.id=p.proposal_item_id WHERE b.group_id=? AND c.school_org_id=? AND c.enterprise_org_id=? AND c.term_id=?", access.groupId(), access.schoolOrgId(), access.enterpriseOrgId(), access.termId());
            for (var row : rows) {
                String student = row.get("student_user_id").toString();
                if (!requested.contains(student) || !allowed.contains(student) || row.get("share_id") == null) continue;
                try {
                    labels.put(student, projection.read(auth, access.enterpriseOrgId(), student, access.termId(), row.get("share_id").toString()));
                } catch (OperationFailure denied) {
                    if (!(denied.status == 403 && denied.code.equals("ACCESS_DENIED") || denied.status == 404 && denied.code.equals("RESOURCE_NOT_FOUND"))) throw denied;
                }
            }
        }
        applySharedStudentNames(auth, access, requested, labels);
        return labels;
    }

    public Map<String,String> meetingLabels(Authentication auth, GroupConversationOwner.Access access, Set<String> requested) {
        return labels(auth, access, requested);
    }

    private void applySharedStudentNames(Authentication auth, GroupConversationOwner.Access access, Set<String> requested, Map<String, String> labels) {
        String viewer = actor(auth);
        boolean isMember = access.members().stream().anyMatch(member -> member.userId().equals(viewer));
        if (!isMember) return;
        for (var member : access.members()) {
            if (!member.staffRoles().isEmpty() || !requested.contains(member.userId())) continue;
            String name = internshipNames.workspaceName(member.userId(), access.schoolOrgId(), access.enterpriseOrgId(),
                access.termId(), labels.get(member.userId()));
            if (name == null || name.isBlank()) labels.remove(member.userId());
            else labels.put(member.userId(), name);
        }
    }
}
