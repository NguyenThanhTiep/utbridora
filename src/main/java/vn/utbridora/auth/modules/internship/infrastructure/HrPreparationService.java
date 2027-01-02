package vn.utbridora.auth.modules.internship.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.CohortDto;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.tokens.MentorInvitationService;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;

/** Read-only HR preparation. SELECT fences follow the canonical workspace guards; no command or AI dependency. */
@Service @Transactional
public class HrPreparationService {
    public record Student(int position,UUID caseId,String label,String status,String reason,long version,LocalDate startDate,LocalDate endDate) {}
    public record Mentor(String userId,String label,int currentGroups,int pending,String note) {}
    public record Group(UUID groupId,String label,long version,int members,List<String> mentorIds) {}
    public record Invitation(String id,long version,String state,List<String> groupIds,Instant expiresAt,String recipientUserId) {}
    public record Action(String key,String label,String reason,String owner,List<String> missing,boolean allowed,String target,String targetId) {}
    public record Context(String source,String version,CohortDto cohort,List<Student> students,long totalStudents,boolean complete,
        List<Mentor> mentors,List<Group> groups,List<Invitation> invitations,List<Action> actions,List<String> warnings) {}
    public record Selection(List<UUID> caseIds,Long expectedCohortVersion,Integer groupCount,String reviewVersion) {
        public Selection {if(caseIds==null || caseIds.size()>1000 || caseIds.stream().anyMatch(Objects::isNull) || expectedCohortVersion==null || expectedCohortVersion<1 || expectedCohortVersion>9_007_199_254_740_991L || groupCount==null || groupCount<1 || groupCount>1000)throw new IllegalArgumentException("Invalid selection");caseIds=List.copyOf(caseIds);}
    }
    public record Summary(int selected,int valid,int excluded,int duplicate,int alreadyGrouped,int groups) {}
    public record Draft(Context context,String version,Summary summary,List<Student> students,List<List<UUID>> groups,List<String> mentorIds,List<HrPreparationRules.Milestone> schedule,List<String> warnings) {}
    private final JdbcTemplate jdbc;private final JdbcWorkspaceSession session;private final WorkspaceAuthority authority;
    private final CaseRuntime cases;private final PlacementReadPort placements;private final TermReferencePort terms;
    private final AuthorizationPolicy core;private final EnterpriseMemberReferencePort names;private final InternshipNameSharing sharing;private final MentorInvitationService invites;
    private final JsonMapper json=JsonMapper.builder().build();
    public HrPreparationService(JdbcTemplate jdbc,JdbcWorkspaceSession session,WorkspaceAuthority authority,CaseRuntime cases,PlacementReadPort placements,
        TermReferencePort terms,AuthorizationPolicy core,EnterpriseMemberReferencePort names,InternshipNameSharing sharing,MentorInvitationService invites) {
        this.jdbc=jdbc;this.session=session;this.authority=authority;this.cases=cases;this.placements=placements;this.terms=terms;this.core=core;this.names=names;this.sharing=sharing;this.invites=invites;
    }
    private Cohort access(Authentication actor,UUID id) {
        var a=authority.selected(actor);if(!a.kind().equals("HR"))throw new WorkspaceRuleException(DENIED);
        var c=session.cohort(id);if(c==null)throw new WorkspaceRuleException(NOT_FOUND);
        authority.requireHr(actor,c.scope(),null);
        if(!CohortGroupPolicy.matchesScope(c.toDto(),UUID.fromString(a.scope().schoolOrgId()),UUID.fromString(a.scope().enterpriseOrgId()),UUID.fromString(a.scope().termId())))throw new WorkspaceRuleException(SCOPE_MISMATCH);
        return c;
    }
    public Context read(Authentication actor,UUID id,UUID planId) {
        var c=access(actor,id);var scope=c.scope();var a=authority.selected(actor);
        var term=terms.findById(scope.termId().toString()).orElseThrow(()->new WorkspaceRuleException(NOT_FOUND));
        if(!term.schoolOrgId().equals(scope.schoolOrgId().toString()) || term.status()!=TermReferencePort.Status.ACTIVE || term.endDate()==null || !Instant.now().isBefore(term.endDate().plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant()))throw new WorkspaceRuleException(STATE_CONFLICT);
        var rows=jdbc.queryForList("SELECT i.id,i.student_user_id,b.group_id FROM internship_cohort_cases b JOIN internship_cases i ON i.id=b.case_id WHERE b.cohort_id=? AND i.school_org_id=? AND i.enterprise_org_id=? AND i.term_id=? ORDER BY i.id LIMIT 1001",id.toString(),scope.schoolOrgId().toString(),scope.enterpriseOrgId().toString(),scope.termId().toString());
        long total=jdbc.queryForObject("SELECT COUNT(*) FROM internship_cohort_cases b JOIN internship_cases i ON i.id=b.case_id WHERE b.cohort_id=? AND i.school_org_id=? AND i.enterprise_org_id=? AND i.term_id=?",Long.class,id.toString(),scope.schoolOrgId().toString(),scope.enterpriseOrgId().toString(),scope.termId().toString());
        var students=new ArrayList<Student>();var placementVersions=new TreeMap<String,Long>();
        for(var row:rows.subList(0,Math.min(1000,rows.size()))) {
            UUID caseId=UUID.fromString(row.get("id").toString());var ref=cases.read(caseId);String status="VALID",reason="Đủ điều kiện chia nhóm theo kiểm tra hiện hành.";LocalDate start=null,end=null;
            if(row.get("group_id")!=null){status="GROUPED";reason="Hồ sơ đã thuộc nhóm; không đổi nhóm hiện có.";}
            else try {
                cases.requireMembership(actor,c,caseId,ref.version());
                var p=placements.readCurrentForGuard(ref.placementId().toString()).orElseThrow(()->new WorkspaceRuleException(UNAVAILABLE));placementVersions.put(p.placementId(),p.version());start=p.startDate();end=p.endDate();
            }catch(WorkspaceRuleException invalid){status="INVALID";reason="Trạng thái, nguồn tiếp nhận hoặc hiệu lực hồ sơ không còn đáp ứng quy định. Cần kiểm tra hồ sơ chuẩn.";}
            String name=sharing.workspaceName(ref.studentUserId().toString(),scope.schoolOrgId().toString(),scope.enterpriseOrgId().toString(),scope.termId().toString(),null);
            students.add(new Student(students.size()+1,caseId,name==null||name.isBlank()?"Hồ sơ "+(students.size()+1):name,status,reason,ref.version(),start,end));
        }
        boolean canMentor=core.hasOrganization(actor,scope.enterpriseOrgId().toString(),Role.ENTERPRISE,"t3:mentor:invite");
        var invitationRows=new ArrayList<Invitation>();boolean invitationsComplete=true;
        if(canMentor) {
            for(int page=0;page<100;page++) {
                var result=invites.sent(actor,scope.enterpriseOrgId().toString(),scope.termId().toString(),page,100);
                for(var item:result.content()){var i=item.invitation();invitationRows.add(new Invitation(i.invitationId(),i.version(),i.state(),i.groupIds(),i.expiresAt(),item.recipientUserId()));}
                if(page+1>=result.totalPages())break;if(page==99)invitationsComplete=false;
            }
        }
        var mentorAssignments=new TreeMap<String,List<WorkspaceAuthority.Assignment>>();
        for(String user:jdbc.queryForList("SELECT DISTINCT user_id FROM internship_context_assignments WHERE enterprise_org_id=? AND school_org_id=? AND term_id=? AND kind='MENTOR' AND active=true ORDER BY user_id",String.class,scope.enterpriseOrgId().toString(),scope.schoolOrgId().toString(),scope.termId().toString())) {
            var subject=core.currentSubject(user).orElse(null);if(subject==null)continue;
            var effective=authority.assignments(subject).stream().filter(x->x.kind().equals("MENTOR") && x.scope().caseId()==null && x.scope().groupId()!=null && x.scope().schoolOrgId().equals(scope.schoolOrgId().toString()) && x.scope().enterpriseOrgId().equals(scope.enterpriseOrgId().toString()) && x.scope().termId().equals(scope.termId().toString())).toList();
            if(!effective.isEmpty())mentorAssignments.put(user,effective);
        }
        var mentorNames=names.names(scope.enterpriseOrgId().toString(),mentorAssignments.keySet());var mentors=new ArrayList<Mentor>();
        for(var entry:mentorAssignments.entrySet())if(canMentor && invitationsComplete)mentors.add(new Mentor(entry.getKey(),mentorNames.getOrDefault(entry.getKey(),"Mentor "+(mentors.size()+1)),(int)entry.getValue().stream().map(x->x.scope().groupId()).distinct().count(),(int)invitationRows.stream().filter(i->entry.getKey().equals(i.recipientUserId())&&pending(i)).count(),"Chuyên môn chưa có dữ liệu được kiểm chứng; cân bằng theo số nhóm và lời mời đang chờ. Đề xuất chưa phải phân công."));
        var groups=new ArrayList<Group>();
        for(var row:jdbc.queryForList("SELECT id,name,code,version FROM internship_groups WHERE cohort_id=? ORDER BY id",id.toString())) {
            String group=row.get("id").toString();groups.add(new Group(UUID.fromString(group),row.get("name")==null?"Nhóm "+(groups.size()+1):row.get("name").toString(),((Number)row.get("version")).longValue(),jdbc.queryForObject("SELECT COUNT(*) FROM internship_cohort_cases WHERE group_id=?",Integer.class,group),mentorAssignments.entrySet().stream().filter(e->e.getValue().stream().anyMatch(x->group.equals(x.scope().groupId()))).map(Map.Entry::getKey).toList()));
        }
        var warnings=new ArrayList<String>();warnings.add("Chỉ kiểm tra hồ sơ đã tiếp nhận vào đợt. Hồ sơ mới được nhận qua chức năng tiếp nhận chuẩn; không cân bằng kỹ năng khi chưa có dữ liệu tin cậy.");
        if(total>students.size())warnings.add("Đã kiểm tra "+students.size()+"/"+total+" hồ sơ; chọn tối đa 1.000 hồ sơ trong tập đang hiển thị, không kết luận toàn bộ đợt.");
        if(!invitationsComplete)warnings.add("Chưa đọc hết lời mời; tạm ngừng đề xuất Mentor để tránh trùng.");
        if(!canMentor)warnings.add("Cần quyền mời Mentor để xem và xử lý đề xuất/lời mời. Phân nhóm hợp lệ vẫn có thể tiếp tục độc lập.");
        var actions=new ArrayList<Action>();
        if(students.stream().anyMatch(s->s.status().equals("VALID")))actions.add(action("GROUP","Tiếp tục phân nhóm","Có hồ sơ hợp lệ chưa thuộc nhóm.",true,"GROUP",id.toString(),List.of()));
        else actions.add(action("INTAKE","Xem hồ sơ tiếp nhận","Không có hồ sơ hợp lệ chưa xếp nhóm trong tập đã kiểm tra.",true,"INTAKE",id.toString(),List.of()));
        String planStamp="";
        if(planId!=null) {
            var plans=jdbc.queryForList("SELECT cohort_version,expires_at FROM internship_grouping_plans WHERE id=? AND cohort_id=?",planId.toString(),id.toString());
            boolean live=!plans.isEmpty() && ((Number)plans.getFirst().get("cohort_version")).longValue()==c.version() && instant(plans.getFirst().get("expires_at")).isAfter(Instant.now());
            planStamp=plans.isEmpty()?"missing":plans.toString();actions.add(action(live?"REVIEW":"REFRESH",live?"Xem phương án phân nhóm":"Cập nhật dữ liệu",live?"Phương án đang còn hạn; kiểm tra trước khi xác nhận.":"Phương án đã hết hạn hoặc dữ liệu nguồn thay đổi.",true,live?"REVIEW":"REFRESH",id.toString(),List.of()));
        }
        for(var g:groups)if(g.mentorIds().isEmpty())actions.add(action("MENTOR:"+g.groupId(),"Mời Mentor cho "+g.label(),g.label()+" chưa có Mentor chính còn hiệu lực. Chỉ mở luồng chuẩn, cần Mentor chấp thuận.",canMentor,"GROUP_DETAIL",g.groupId().toString(),canMentor?List.of():List.of("Cần HR có quyền mời Mentor")));
        if(invitationRows.stream().anyMatch(HrPreparationService::pending))actions.add(action("INVITES","Xem lời mời","Có lời mời Mentor đang chờ xử lý.",canMentor,"INVITATIONS",id.toString(),List.of()));
        if(invitationRows.stream().anyMatch(i->!pending(i)&&!i.state().equals("ACCEPTED")))actions.add(action("INVITES_OLD","Xử lý lời mời cũ","Có lời mời hết hạn, bị từ chối, thu hồi hoặc cần kiểm tra; xem trạng thái chuẩn trước khi mời lại.",canMentor,"INVITATIONS",id.toString(),List.of()));
        if(!groups.isEmpty() && groups.stream().allMatch(g->!g.mentorIds().isEmpty()) && students.stream().noneMatch(s->s.status().equals("VALID")) && invitationRows.stream().noneMatch(HrPreparationService::pending) && total==students.size() && invitationsComplete && canMentor)actions.add(action("COMPLETE","Xem các nhóm thực tập","Các bước phân nhóm và Mentor trong đợt đã có dữ liệu hoàn tất; theo dõi công việc qua luồng chuẩn.",true,"GROUPS",id.toString(),List.of()));
        String version=hash(List.of(a.id(),a.version(),c.version(),term.version(),students,placementVersions,mentorAssignments,groups,invitationRows,actions,planStamp));
        authority.requireHr(actor,scope,null);
        return new Context("internal",version,c.toDto(),List.copyOf(students),total,total==students.size(),List.copyOf(mentors),List.copyOf(groups),List.copyOf(invitationRows),List.copyOf(actions),List.copyOf(warnings));
    }
    public Draft check(Authentication actor,UUID id,Selection input) {
        var context=read(actor,id,null);if(context.cohort().version()!=input.expectedCohortVersion())throw new WorkspaceRuleException(VERSION_CONFLICT);
        var byId=new HashMap<UUID,Student>();context.students().forEach(s->byId.put(s.caseId(),s));var seen=new HashSet<UUID>();var selected=new ArrayList<Student>();
        for(var selectedId:input.caseIds()) {
            var value=byId.get(selectedId);int position=selected.size()+1;
            if(value==null)selected.add(new Student(position,null,"Hồ sơ ngoài tập đã kiểm tra","INVALID","Không thuộc đợt/phạm vi được phép hoặc chưa có trong tập đã kiểm tra.",0,null,null));
            else if(!seen.add(selectedId))selected.add(new Student(position,value.caseId(),value.label(),"DUPLICATE","Hồ sơ bị chọn trùng; chỉ dùng lần xuất hiện đầu tiên.",value.version(),value.startDate(),value.endDate()));
            else selected.add(new Student(position,value.caseId(),value.label(),value.status(),value.reason(),value.version(),value.startDate(),value.endDate()));
        }
        var valid=selected.stream().filter(s->s.status().equals("VALID")).toList();var warnings=new ArrayList<String>();List<List<UUID>> groups=List.of();
        if(!valid.isEmpty() && input.groupCount()<=valid.size())groups=HrPreparationRules.partition(valid.stream().map(Student::caseId).toList(),input.groupCount());
        else warnings.add("Số nhóm phải từ 1 đến số hồ sơ hợp lệ; không tạo nhóm rỗng.");
        LocalDate start=null,end=null;var scope=access(actor,id).scope();var term=terms.findById(scope.termId().toString()).orElseThrow();
        if(!valid.isEmpty() && valid.stream().allMatch(s->s.startDate()!=null&&s.endDate()!=null)) {
            start=valid.stream().map(Student::startDate).max(LocalDate::compareTo).orElseThrow();end=valid.stream().map(Student::endDate).min(LocalDate::compareTo).orElseThrow();
            if(term.startDate()!=null && start.isBefore(term.startDate()))start=term.startDate();if(end.isAfter(term.endDate()))end=term.endDate();
        }
        var schedule=HrPreparationRules.schedule(start,end);if(schedule.isEmpty())warnings.add("Chưa đủ ngày thực tập chung hợp lệ để gợi ý lịch; kiểm tra hồ sơ tiếp nhận, không tự dùng toàn kỳ làm thời gian thực tập.");
        else warnings.add("Lịch chỉ tham khảo theo khoảng thời gian chung của hồ sơ đã chọn và kỳ; chưa lưu, không thay hạn chính thức. Múi giờ Việt Nam.");
        var mentorIds=HrPreparationRules.mentors(context.mentors().stream().map(m->new HrPreparationRules.Load(m.userId(),m.currentGroups(),m.pending())).toList(),groups.size());
        if(mentorIds.size()<groups.size())warnings.add("Còn "+(groups.size()-mentorIds.size())+" nhóm chưa có Mentor đề xuất; có thể phân nhóm trước, mời Mentor qua luồng chuẩn sau.");
        var summary=new Summary(selected.size(),valid.size(),selected.size()-valid.size(),(int)selected.stream().filter(s->s.status().equals("DUPLICATE")).count(),(int)selected.stream().filter(s->s.status().equals("GROUPED")).count(),groups.size());
        String version=hash(List.of(context.version(),input.caseIds(),input.groupCount(),selected,groups,mentorIds,schedule));
        return new Draft(context,version,summary,List.copyOf(selected),groups,mentorIds,schedule,List.copyOf(warnings));
    }
    public void validate(Authentication actor,UUID id,Selection input) {
        if(input.reviewVersion()==null || !input.reviewVersion().equals(check(actor,id,input).version()))throw new WorkspaceRuleException(VERSION_CONFLICT);
    }
    public Action resolve(Authentication actor,UUID id,UUID planId,String key,String version) {
        var context=read(actor,id,planId);if(!context.version().equals(version))throw new WorkspaceRuleException(VERSION_CONFLICT);
        return context.actions().stream().filter(a->a.allowed()&&a.key().equals(key)).findFirst().orElseThrow(()->new WorkspaceRuleException(STATE_CONFLICT));
    }
    private static Action action(String key,String label,String reason,boolean allowed,String target,String id,List<String> missing){return new Action(key,label,reason,"HR phụ trách đợt",missing,allowed,allowed?target:null,allowed?id:null);}
    private static boolean pending(Invitation i){return Set.of("NEW_IDENTITY_PENDING","ACCOUNT_PENDING","MEMBERSHIP_PENDING","PENDING").contains(i.state())&&i.expiresAt()!=null&&i.expiresAt().isAfter(Instant.now());}
    private static Instant instant(Object value){return value instanceof java.sql.Timestamp t?t.toInstant():((LocalDateTime)value).toInstant(ZoneOffset.UTC);}
    private String hash(Object value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsString(value).getBytes(StandardCharsets.UTF_8)));}catch(java.security.NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
}
