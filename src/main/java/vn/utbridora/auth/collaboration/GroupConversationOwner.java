package vn.utbridora.auth.collaboration;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Current owner authority, not a room membership copy. Requires a surrounding TX. */
@Component
public class GroupConversationOwner {
    /** Presentation badges for current duties, not new account roles or permissions. */
    public enum StaffRole { HR, MENTOR, SCREENING_MANAGER, SCREENING_INTERVIEWER, SCREENING_ASSESSOR }
    public record Member(String userId,String displayLabel,boolean canMention,List<StaffRole> staffRoles) {
        public Member(String userId,String displayLabel,boolean canMention) {this(userId,displayLabel,canMention,List.of());}
    }
    public record Access(String groupId,String label,String schoolOrgId,String enterpriseOrgId,String termId,boolean canSend,List<Member> members,String ownerType) {
        public Access(String id,String label,String school,String enterprise,String term,boolean send,List<Member> members){this(id,label,school,enterprise,term,send,members,"GROUP");}
        public String ownerId(){return groupId;}
        public boolean canPin(String userId) {
            return "GROUP".equals(ownerType) && canSend && members.stream()
                .anyMatch(member -> member.userId().equals(userId) && !member.staffRoles().isEmpty());
        }
    }
    private final org.springframework.beans.factory.ObjectProvider<AdditionalConversationOwner> additional;
    private final JdbcTemplate jdbc;private final AuthorizationPolicy core;private final WorkspaceAuthority authority;
    public GroupConversationOwner(JdbcTemplate jdbc,AuthorizationPolicy core,WorkspaceAuthority authority,org.springframework.beans.factory.ObjectProvider<AdditionalConversationOwner> additional) {this.jdbc=jdbc;this.core=core;this.authority=authority;this.additional=additional;}
    public void requireSubject(Authentication auth) {if(!core.isSelf(auth,actor(auth)))throw failure(401,"SESSION_EXPIRED");}
    public AdditionalConversationOwner adapter(String type){return additional.orderedStream().filter(p->p.ownerType().equals(type)).findFirst().orElseThrow(()->failure(503,"DEPENDENCY_UNAVAILABLE"));}
    public Access require(Authentication auth,String type,String id){requireSubject(auth);return type.equals("GROUP")?require(auth,id):adapter(type).require(auth,id);}
    public void lockBoundary(String type,String id){if(!"GROUP".equals(type))adapter(type).lockBoundary(id);}
    public void lockReadBatchRoots(Set<String> keys){for(var port:additional.orderedStream().toList()){String prefix=port.ownerType()+"|";port.lockReadBatchRoots(keys.stream().filter(k->k.startsWith(prefix)).map(k->k.substring(prefix.length())).toList());}}
    public List<String> additionalCandidates(Authentication auth){var keys=new ArrayList<String>();for(var port:additional.orderedStream().toList())for(String id:port.candidates(auth))keys.add(port.ownerType()+"|"+id);return keys;}
    public Access require(Authentication auth,String groupId) {
        requireSubject(auth);var access=resolve(groupId);
        if(access.members().stream().noneMatch(m->m.userId().equals(actor(auth))))throw failure(404,"RESOURCE_NOT_FOUND");
        return access;
    }
    public Access resolve(String groupId) {
        // Match membership mutations: cohort -> group -> membership/case rows.
        // Do not let a join optimizer choose the opposite lock acquisition order.
        var parents=jdbc.queryForList("SELECT cohort_id FROM internship_groups WHERE id=?",String.class,groupId);
        if(parents.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");
        if(jdbc.queryForList("SELECT id FROM internship_cohorts WHERE id=? FOR SHARE",String.class,parents.getFirst()).isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");
        var groups=jdbc.queryForList("SELECT g.id,g.code,c.enterprise_org_id,c.school_org_id,c.term_id,t.status AS term_status FROM internship_groups g JOIN internship_cohorts c ON c.id=g.cohort_id JOIN terms t ON t.id=c.term_id WHERE g.id=? FOR SHARE",groupId);
        if(groups.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");var g=groups.getFirst();
        String school=g.get("school_org_id").toString(),enterprise=g.get("enterprise_org_id").toString(),term=g.get("term_id").toString();
        var members=new TreeMap<String,Member>();
        var students=jdbc.queryForList("SELECT c.student_user_id FROM internship_cohort_cases b JOIN internship_cases c ON c.id=b.case_id WHERE b.group_id=? AND c.school_org_id=? AND c.enterprise_org_id=? AND c.term_id=? AND c.state IN ('WAITING_START','IN_PROGRESS') ORDER BY c.student_user_id FOR SHARE",String.class,groupId,school,enterprise,term);
        for(String user:students) {
            var subject=core.currentSubject(user).orElse(null);
            if(core.holdOrganization(subject,school,Role.STUDENT,"t3:workspace:read"))members.put(user,new Member(user,null,true));
        }
        var candidates=jdbc.queryForList("SELECT DISTINCT user_id FROM internship_context_assignments WHERE enterprise_org_id=? AND school_org_id=? AND term_id=? AND active=true AND case_id IS NULL AND ((kind='HR' AND group_id IS NULL) OR (kind='MENTOR' AND group_id=?)) ORDER BY user_id",String.class,enterprise,school,term,groupId);
        for(String user:candidates) {
            var subject=core.currentSubject(user).orElse(null);if(subject==null)continue;
            var roles=authority.assignments(subject).stream()
                .filter(a->a.scope().schoolOrgId().equals(school)&&a.scope().enterpriseOrgId().equals(enterprise)&&a.scope().termId().equals(term)
                    &&a.scope().caseId()==null&&(a.kind().equals("HR")&&a.scope().groupId()==null||a.kind().equals("MENTOR")&&groupId.equals(a.scope().groupId())))
                .map(a->StaffRole.valueOf(a.kind())).distinct().sorted().toList();
            if(!roles.isEmpty())members.put(user,new Member(user,null,true,roles));
        }
        // The chat API resolves display names from this current roster on read.
        return new Access(groupId,g.get("code").toString(),school,enterprise,term,"ACTIVE".equals(g.get("term_status"))&&!students.isEmpty(),List.copyOf(members.values()));
    }
    public List<String> candidateGroups(Authentication auth) {
        return candidateGroups(auth,null,101);
    }
    public List<String> candidateGroups(Authentication auth,String after,int limit) {
        requireSubject(auth);String user=actor(auth);
        return jdbc.queryForList("SELECT g.id FROM internship_groups g JOIN internship_cohorts c ON c.id=g.cohort_id WHERE (? IS NULL OR g.id>?) AND (EXISTS(SELECT 1 FROM internship_cohort_cases b JOIN internship_cases k ON k.id=b.case_id WHERE b.group_id=g.id AND k.student_user_id=?) OR EXISTS(SELECT 1 FROM internship_context_assignments a WHERE a.user_id=? AND a.active=true AND a.enterprise_org_id=c.enterprise_org_id AND a.school_org_id=c.school_org_id AND a.term_id=c.term_id AND a.case_id IS NULL AND ((a.kind='HR' AND a.group_id IS NULL) OR (a.kind='MENTOR' AND a.group_id=g.id)))) ORDER BY g.id LIMIT ?",String.class,after,after,user,user,limit);
    }
}
