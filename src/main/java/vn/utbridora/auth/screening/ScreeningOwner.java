package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.collaboration.*;
import vn.utbridora.auth.meetings.MeetingInputs;
import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.screening.ScreeningStore.state;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@Component @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningOwner implements AdditionalConversationOwner {
    private final ScreeningStore s;private final AuthorizationPolicy core;
    public ScreeningOwner(ScreeningStore s,AuthorizationPolicy core){this.s=s;this.core=core;}
    public String ownerType(){return "SCREENING_CASE";}
    public void lockBoundary(String id){s.screenCase(id);}
    public GroupConversationOwner.Access require(Authentication auth,String id){var c=s.screenCase(id);var p=s.casePlan(c);s.authority.read(auth,p,c);boolean live=s.isLive(auth,p,c);boolean own=actor(auth).equals(c.get("student_user_id"));if(!live&&!own)throw failure(404,"RESOURCE_NOT_FOUND");var members=new TreeSet<String>();if(live)members.addAll(s.authority.members(p));members.add(str(c,"student_user_id"));return new GroupConversationOwner.Access(id,"Hồ sơ tuyển chọn",str(p,"school_org_id"),str(p,"enterprise_org_id"),str(p,"term_id"),live&&!"INVITED".equals(c.get("state")),members.stream().map(user->new GroupConversationOwner.Member(user,null,true,duties(p,c,user))).toList(),ownerType());}
    private List<GroupConversationOwner.StaffRole> duties(Map<String,Object> p,Map<String,Object> c,String user){
        if(user.equals(c.get("student_user_id")))return List.of();
        var subject=core.currentSubject(user).orElse(null);if(subject==null)return List.of();
        var roles=new ArrayList<GroupConversationOwner.StaffRole>();
        if(s.authority.can(subject,p,"MANAGE"))roles.add(GroupConversationOwner.StaffRole.SCREENING_MANAGER);
        if(s.authority.can(subject,p,"INTERVIEW"))roles.add(GroupConversationOwner.StaffRole.SCREENING_INTERVIEWER);
        if(s.authority.can(subject,p,"ASSESS"))roles.add(GroupConversationOwner.StaffRole.SCREENING_ASSESSOR);
        return List.copyOf(roles);
    }
    @Override public Map<String,String> labels(Authentication auth,GroupConversationOwner.Access access,Set<String> requested){
        // Revalidate the actual owner on every roster/message/mention read. Never
        // use an old message's label or unrestricted users SQL for another student.
        var current=require(auth,access.ownerId());var c=s.screenCase(access.ownerId());var names=new HashMap<String,String>();
        String student=str(c,"student_user_id");
        for(var member:current.members()){
            if(!requested.contains(member.userId()))continue;
            if(member.userId().equals(student)&&!actor(auth).equals(student)){
                if(!core.holdOrganization(auth,current.enterpriseOrgId(),vn.utbridora.auth.user.Role.ENTERPRISE,"student_profile:shared:read"))continue;
                var name=s.source.sharedDisplayName(auth,str(c,"proposal_item_id"));if(name!=null&&!name.isBlank())names.put(student,name.strip());
            }else{
                String name=s.jdbc.queryForObject("SELECT display_name FROM users WHERE id=? AND status='ACTIVE'",String.class,member.userId());
                if(name!=null&&!name.isBlank())names.put(member.userId(),name.strip());
            }
        }
        return names;
    }
    public boolean organize(Authentication auth,GroupConversationOwner.Access a){var c=s.screenCase(a.ownerId());var p=s.casePlan(c);return s.authority.can(auth,p,"MANAGE")&&s.isLive(auth,p,c)&&"INTERVIEW".equals(c.get("method"))&&Set.of("CONFIRMED","IN_PROGRESS").contains(c.get("state"));}
    public Instant mediaUntil(Authentication auth,GroupConversationOwner.Access a){var c=s.screenCase(a.ownerId());var p=s.casePlan(c);s.live(auth,p,c);state(c,"CONFIRMED","IN_PROGRESS");if(!"INTERVIEW".equals(c.get("method")))throw failure(409,"METHOD_MISMATCH");Instant until=min(time(c,"latest_allowed_at"),time(p,"activity_closes_at"));if(actor(auth).equals(c.get("student_user_id")))s.authority.student(auth,p,c);else{s.authority.require(auth,p,"INTERVIEW");Instant grantUntil=s.authority.assignments(p).stream().filter(g->actor(auth).equals(g.get("user_id"))&&ScreeningAuthority.values(g.get("capabilities_json")).contains("INTERVIEW")).map(g->time(g,"effective_until")).max(Comparator.naturalOrder()).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));until=min(until,grantUntil);}return until;}
    public void window(GroupConversationOwner.Access a,Instant start,Instant end){var c=s.screenCase(a.ownerId());var p=s.casePlan(c);var candidate=core.currentSubject(str(c,"student_user_id")).orElseThrow(()->failure(409,"SCREENING_SOURCE_INVALID"));s.live(candidate,p,c);state(c,"CONFIRMED","IN_PROGRESS");if(!"INTERVIEW".equals(c.get("method"))||start.isBefore(time(p,"opens_at"))||end.isAfter(time(p,"activity_closes_at"))||end.plusSeconds(1800).isAfter(time(c,"latest_allowed_at")))throw failure(422,"SOURCE_WINDOW_INVALID");}
    public List<String> interviewMembers(String id){var c=s.screenCase(id);var p=s.casePlan(c);var members=new TreeSet<String>();members.add(str(c,"student_user_id"));for(var g:s.authority.assignments(p))if(ScreeningAuthority.values(g.get("capabilities_json")).contains("INTERVIEW"))members.add(str(g,"user_id"));return List.copyOf(members);}
    public void participants(GroupConversationOwner.Access a,List<MeetingInputs.Participant> people){var c=s.screenCase(a.ownerId());var allowed=interviewMembers(a.ownerId());if(people.stream().anyMatch(p->!allowed.contains(p.userId().toString()))||people.stream().noneMatch(p->p.userId().toString().equals(c.get("student_user_id")))||people.stream().anyMatch(p->p.role().equals("HOST")&&p.userId().toString().equals(c.get("student_user_id"))))throw failure(422,"PARTICIPANT_OUT_OF_SCOPE");}
    public void opened(Authentication host,GroupConversationOwner.Access a){var c=s.screenCase(a.ownerId());var p=s.casePlan(c);s.authority.require(host,p,"INTERVIEW");s.live(host,p,c);state(c,"CONFIRMED","IN_PROGRESS");if("CONFIRMED".equals(c.get("state")))s.transition(host,c,"IN_PROGRESS","INTERVIEW_STARTED",null,null);}
    public List<String> candidates(Authentication auth){var ids=s.jdbc.queryForList("SELECT DISTINCT c.id FROM screening_cases c JOIN screening_plans p ON p.id=c.plan_id WHERE c.student_user_id=? OR EXISTS(SELECT 1 FROM screening_assignments g WHERE g.plan_id=p.id AND g.user_id=? AND g.active=true) OR EXISTS(SELECT 1 FROM organization_mandates m WHERE m.organization_id=p.enterprise_org_id AND m.subject_user_id=? AND m.state='ACTIVE') ORDER BY c.id LIMIT 500",String.class,actor(auth),actor(auth),actor(auth));return ids.stream().filter(id->{try{require(auth,id);return true;}catch(vn.utbridora.auth.operations.OperationFailure denied){if(Set.of(403,404,409).contains(denied.status))return false;throw denied;}}).toList();}
}
