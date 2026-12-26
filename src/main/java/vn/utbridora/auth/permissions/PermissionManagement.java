package vn.utbridora.auth.permissions;

import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.screening.ScreeningAuthority;
import vn.utbridora.auth.freelance.FreelanceAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/**
 * Navigation and staff metadata only. A role catalogue is never an effective grant.
 * Every row is either the caller's own source or authorized by the source's current manager gate.
 * No commands, student profiles, evidence, credentials or global people lookup are exposed here.
 */
@Service
@Transactional
public class PermissionManagement {
    static final Set<String> KINDS=Set.of("MEMBERSHIP","MANDATE","SCHOOL_DELEGATION","CONTEXT_ASSIGNMENT","SCREENING_ASSIGNMENT","FREELANCE_ASSIGNMENT");
    private final JdbcTemplate jdbc;
    private final AuthorizationPolicy core;
    private final OrganizationAuthority organizations;
    private final SchoolDelegationAccess schools;
    private final SchoolDelegationService schoolRows;
    private final WorkspaceAuthority workspace;
    private final ObjectProvider<ScreeningAuthority> screening;
    private final ObjectProvider<FreelanceAuthority> freelance;
    public PermissionManagement(JdbcTemplate jdbc,AuthorizationPolicy core,OrganizationAuthority organizations,
        SchoolDelegationAccess schools,SchoolDelegationService schoolRows,WorkspaceAuthority workspace,
        ObjectProvider<ScreeningAuthority> screening,ObjectProvider<FreelanceAuthority> freelance) {
        this.jdbc=jdbc;this.core=core;this.organizations=organizations;this.schools=schools;
        this.schoolRows=schoolRows;this.workspace=workspace;this.screening=screening;this.freelance=freelance;
    }
    private String self(Authentication auth) {
        String user=actor(auth);if(!core.isSelf(auth,user))throw failure(401,"SESSION_EXPIRED");return user;
    }
    public Map<String,Object> overview(Authentication auth) {
        self(auth);var received=rows(auth,false);var issued=rows(auth,true);
        return object("received",received.stream().limit(100).toList(),"issued",issued.stream().limit(100).toList(),
            "receivedTotal",received.size(),"issuedTotal",issued.size(),"routes",routes(auth),
            "catalog",catalog(),"asOf",Instant.now().toString());
    }
    public Map<String,Object> grants(Authentication auth,String view,String kind,String search,String state,String org,int page,int size) {
        self(auth);bounds(page,size);
        if(!Set.of("received","issued").contains(view)||kind!=null&&!KINDS.contains(kind)
            ||state!=null&&!Set.of("effective","inactive","scheduled","blocked").contains(state)
            ||search!=null&&search.codePointCount(0,search.length())>150)throw failure(400,"SCHEMA_VALIDATION");
        if(org!=null)uuid(org);
        String q=search==null?"":search.strip().toLowerCase(Locale.ROOT);
        var labels=new HashMap<String,String>();catalog().forEach(r->labels.put((String)r.get("code"),(String)r.get("label")));
        var visible=rows(auth,view.equals("issued")).stream()
            .filter(r->kind==null||kind.equals(r.get("kind")))
            .filter(r->org==null||org.equals(r.get("organizationId")))
            .filter(r->state==null||state.equals(state(r)))
            .filter(r->q.isEmpty()||List.of("displayName","email","organizationName","scopeLabel","grantorName").stream()
                .anyMatch(k->String.valueOf(r.get(k)).toLowerCase(Locale.ROOT).contains(q))
                ||strings(r.get("permissionCodes")).stream().anyMatch(c->(c+" "+labels.getOrDefault(c,"")).toLowerCase(Locale.ROOT).contains(q))).toList();
        return page(visible,page,size);
    }
    private static final String HISTORY_FILTER=" FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE a.resource_id=? AND a.result='SUCCESS' AND a.action IN ('CAPABILITY_GRANTED','CAPABILITY_REVOKED','CAPABILITY_AMENDED','ORG_ROOT_ISSUED','MEMBERSHIP_GRANTED','MEMBERSHIP_REVOKED','ORG_MANDATE_GRANTED','ORG_MANDATE_REVOKED','ORG_MANDATE_PERMISSIONS_ADDED','ORG_MANDATE_PERMISSIONS_AMENDED','SCREENING_ASSIGNMENT_CHANGED','FREELANCE_ASSIGNMENT_CHANGED')";
    public Map<String,Object> history(Authentication auth,String kind,String id,int page,int size) {
        self(auth);uuid(id);bounds(page,size);if(!KINDS.contains(kind))throw failure(400,"SCHEMA_VALIDATION");
        boolean own=rows(auth,false).stream().anyMatch(r->id.equals(r.get("id"))&&kind.equals(r.get("kind")));
        if(!own&&!rows(auth,true).stream().anyMatch(r->id.equals(r.get("id"))&&kind.equals(r.get("kind"))))throw failure(404,"RESOURCE_NOT_FOUND");
        // Explicit action allowlist. Never return raw metadata, IPs, email payloads or arbitrary audit events.
        long total=jdbc.queryForObject("SELECT COUNT(*)"+HISTORY_FILTER,Long.class,id);
        var content=jdbc.query("SELECT a.id,a.action,a.created_at,u.display_name,a.reason_code"+HISTORY_FILTER+" ORDER BY a.created_at DESC,a.id LIMIT ? OFFSET ?",
            (r,n)->object("id",r.getString(1),"action",r.getString(2),"occurredAt",instant(r,"created_at").toString(),
                "actorName",r.getString(4)==null?"Hệ thống":r.getString(4),"reasonCode",r.getString(5)),id,size,(long)page*size);
        return object("content",content,"page",page,"size",size,"totalElements",total,"totalPages",(total+size-1)/size);
    }
    private List<Map<String,Object>> rows(Authentication auth,boolean issued) {
        String user=self(auth);var result=new ArrayList<Map<String,Object>>();
        if(!issued)memberships(auth,user,result);
        mandates(auth,user,issued,result);school(auth,user,issued,result);contexts(auth,user,issued,result);
        screening(auth,user,issued,result);freelance(auth,user,issued,result);
        if(!issued)for(var row:result)row.put("managePath","/workspace/permissions?area="+switch((String)row.get("kind")) {
            case "MANDATE"->"organization";case "SCHOOL_DELEGATION"->"school";case "CONTEXT_ASSIGNMENT"->"internship";
            case "SCREENING_ASSIGNMENT"->"screening";case "FREELANCE_ASSIGNMENT"->"freelance";default->"general";
        });
        result.sort(Comparator.comparing((Map<String,Object> r)->String.valueOf(r.get("organizationName")))
            .thenComparing(r->String.valueOf(r.get("displayName"))).thenComparing(r->String.valueOf(r.get("kind"))).thenComparing(r->String.valueOf(r.get("id"))));
        return List.copyOf(result);
    }
    private void memberships(Authentication auth,String user,List<Map<String,Object>> out) {
        for(var r:jdbc.queryForList("SELECT m.*,u.display_name,u.email,o.name AS org_name,o.status AS org_status FROM memberships m JOIN users u ON u.id=m.user_id LEFT JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=?",user)) {
            String org=string(r,"organization_id"),role=string(r,"role");
            var row=base(r,"MEMBERSHIP",user,org,org==null?"Hệ thống":string(r,"org_name"),"Vai trò nền: "+roleLabel(role),null,
                null,null,bool(r,"active"),bool(r,"active")&&(org==null||"VERIFIED".equals(r.get("org_status"))),1,List.of(role),List.of(),"/tai-khoan",
                "Vai trò nền xác định tư cách thành viên; từng nghiệp vụ vẫn kiểm tra ủy nhiệm/phân công hiện hành. Đây không phải danh sách quyền thực thi.");
            out.add(row);
        }
    }
    private void mandates(Authentication auth,String user,boolean issued,List<Map<String,Object>> out) {
        boolean admin=issued&&(core.hasGlobal(auth,"school:mandate:admin:manage")||core.hasGlobal(auth,"organization:mandate:admin:manage"));
        if(issued&&!admin)return;
        var mandateRows=issued
            ? jdbc.queryForList("SELECT d.*,o.name AS org_name,o.type AS org_type FROM organization_mandates d JOIN organizations o ON o.id=d.organization_id")
            : jdbc.queryForList("SELECT d.*,o.name AS org_name,o.type AS org_type FROM organization_mandates d JOIN organizations o ON o.id=d.organization_id WHERE d.subject_user_id=?",user);
        for(var r:mandateRows) {
            String org=string(r,"organization_id");
            if(issued) {
                String cap="UNIVERSITY".equals(r.get("org_type"))?"school:mandate:admin:manage":"organization:mandate:admin:manage";
                if(!core.hasGlobal(auth,cap)||!independent(user,org))continue;
            }
            var codes=strings(r.get("permission_ceiling_json"));boolean effective=organizations.effective(r);
            var mandateRow=base(r,"MANDATE",string(r,"subject_user_id"),org,string(r,"org_name"),"Ủy nhiệm đại diện chính",string(r,"granted_by"),
                time(r,"valid_from"),time(r,"valid_until"),"ACTIVE".equals(r.get("state")),effective,number(r,"version"),codes,
                List.of(),issued?(r.get("source_application_id")==null?"/admin/organizations/"+org+"/lifecycle":"/admin/organization-applications/"+string(r,"source_application_id")):"/organizations/"+org+"/members",
                "Quyền được giao tiếp: "+codes.size()+". Quyền trực tiếp do Admin phê duyệt: "+strings(r.get("direct_permissions_json")).size()+". Quyền trực tiếp theo kỳ được liệt kê riêng bên dưới; tuyển chọn/Freelance vẫn cần nguồn nghiệp vụ hợp lệ. Điều chỉnh qua hai Admin độc lập.");
            mandateRow.put("directPermissionCodes",strings(r.get("direct_permissions_json")));mandateRow.put("delegablePermissionCodes",codes);mandateRow.put("directScope",r.get("direct_scope"));mandateRow.put("directConfigured",bool(r,"direct_configured"));out.add(mandateRow);
        }
    }
    private boolean independent(String user,String org) {
        try{organizations.noInterest(user,org);return true;}catch(OperationFailure denied){if(denied.status==403)return false;throw denied;}
    }
    private void school(Authentication auth,String user,boolean issued,List<Map<String,Object>> out) {
        for(var r:jdbc.queryForList("SELECT d.*,o.name AS org_name,t.term_code FROM school_delegations d JOIN organizations o ON o.id=d.school_org_id JOIN terms t ON t.id=d.term_id WHERE "+(issued?"d.granted_by=?":"d.user_id=?"),user)) {
            String id=string(r,"id"),org=string(r,"school_org_id"),term=string(r,"term_id");
            boolean manage=r.get("execution_mandate_id")==null&&canSchoolManage(auth,r);if(issued&&!manage)continue;
            var d=schoolRows.read(id);var codes=d.permissionCodes();var effective=codes.stream().filter(p->schools.currentAssignment(id,d.userId(),org,term,p)).toList();
            var row=base(r,"SCHOOL_DELEGATION",d.userId(),org,string(r,"org_name"),(r.get("execution_mandate_id")!=null?"Đại diện trực tiếp thực hiện · ":"Nhà trường · ")+string(r,"term_code"),d.grantedBy(),d.validFrom(),d.validUntil(),d.active(),!effective.isEmpty(),d.version(),codes,effective,"/workspace/delegations",
                "Chỉ có hiệu lực trong trường/kỳ và trần của nguồn cấp. Thu hồi/giảm quyền nguồn có thể làm phân công cấp dưới mất hiệu lực; quyền từ nguồn khác vẫn được kiểm riêng.");
            row.put("directExecution",r.get("execution_mandate_id")!=null);
            row.put("profileReadFields",d.profileReadFields());
            row.put("effectiveProfileReadFields",effective.contains("student_profile:school:read")?schools.effectiveProfileFields(id).stream().sorted().toList():List.of());
            if(issued&&d.active()) {
                var parent=schoolParent(auth,r);
                if(parent!=null) {
                    row.put("canAmend",true);row.put("amendment",amendment("/school/delegations/"+id,Map.of(),
                        object("expectedVersion",d.version(),"permissionCodes",codes,"profileReadFields",d.profileReadFields(),"validFrom",d.validFrom(),"validUntil",d.validUntil(),"decisionRef",d.decisionRef()),
                        "permissionCodes",strings(parent.get("codes")),strings(parent.get("fields")),"validFrom","validUntil",(Instant)parent.get("from"),min((Instant)parent.get("until"),termEnd(term))));
                }
                row.put("canRevoke",true);row.put("revocation",object("path","/school/delegations/"+id,"method","DELETE","headers",Map.of(),"values",object("expectedVersion",d.version())));
            }
            out.add(row);
        }
    }
    private boolean canSchoolManage(Authentication auth,Map<String,Object> r) {
        if(!actor(auth).equals(r.get("granted_by"))||actor(auth).equals(r.get("user_id")))return false;
        if("MANDATE".equals(r.get("root_kind"))&&r.get("parent_id")==null) {
            return organizations.findMandate(auth,string(r,"school_org_id"),"school:delegation:root_issue")
                .filter(m->m.get("id").equals(r.get("root_mandate_id"))).isPresent();
        }
        if("LEGACY".equals(r.get("root_kind"))&&r.get("parent_id")==null&&string(r,"decision_ref").startsWith("DEMO-")&&core.hasGlobal(auth,"membership:admin:write"))
            return jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE id=? AND data_mode='LEGACY'",Integer.class,r.get("school_org_id"))==1;
        return schools.currentScopes(auth,"school:delegation:manage").stream().anyMatch(s->s.schoolOrgId().equals(r.get("school_org_id"))&&s.termId().equals(r.get("term_id")));
    }
    private Map<String,Object> schoolParent(Authentication auth,Map<String,Object> r) {
        if(r.get("parent_id")!=null) {
            String parent=string(r,"parent_id");var p=schoolRows.read(parent);
            if(!p.userId().equals(actor(auth))||!schools.currentAssignment(parent,actor(auth),p.schoolOrgId(),p.termId(),"school:delegation:manage"))return null;
            var fields=p.permissionCodes().contains("student_profile:school:read")&&schools.currentAssignment(parent,actor(auth),p.schoolOrgId(),p.termId(),"student_profile:school:read")
                ?schools.effectiveProfileFields(parent).stream().sorted().toList():List.<String>of();
            return object("codes",p.permissionCodes().stream().filter(c->schools.currentAssignment(parent,actor(auth),p.schoolOrgId(),p.termId(),c)).toList(),"fields",fields,"from",p.validFrom(),"until",p.validUntil());
        }
        if("LEGACY".equals(r.get("root_kind"))&&string(r,"decision_ref").startsWith("DEMO-")&&core.hasGlobal(auth,"membership:admin:write")&&canSchoolManage(auth,r))
            return object("codes",jdbc.queryForList("SELECT permission_code FROM role_permissions WHERE role='SCHOOL_STAFF'",String.class),"fields",OrganizationAuthority.FIELDS,"from",time(r,"valid_from"),"until",time(r,"valid_until"));
        var m=organizations.findMandate(auth,string(r,"school_org_id"),"school:delegation:root_issue").orElse(null);
        if(m==null||!Objects.equals(m.get("id"),r.get("root_mandate_id")))return null;
        return object("codes",strings(m.get("permission_ceiling_json")),"fields",strings(m.get("profile_field_ceiling_json")),"from",time(m,"valid_from"),"until",time(m,"valid_until"));
    }
    private void contexts(Authentication auth,String user,boolean issued,List<Map<String,Object>> out) {
        var sources=workspace.assignments(auth);
        for(var r:jdbc.queryForList("SELECT d.*,o.name AS org_name,s.name AS school_name,t.term_code FROM internship_context_assignments d JOIN organizations o ON o.id=d.enterprise_org_id JOIN organizations s ON s.id=d.school_org_id JOIN terms t ON t.id=d.term_id WHERE "+(issued?"d.granted_by=?":"d.user_id=?"),user)) {
            String kind=string(r,"kind"),org=string(r,"enterprise_org_id"),school=string(r,"school_org_id"),term=string(r,"term_id");
            Map<String,String> headers=null;Instant from=null,until=null;
            if(issued) {
                if(kind.equals("COORDINATOR")) {
                    var parent=schools.confirmationScopes(auth).stream().filter(p->p.delegationId().equals(r.get("school_delegation_id"))&&p.schoolOrgId().equals(school)&&p.termId().equals(term)).findFirst().orElse(null);
                    if(parent==null)continue;headers=Map.of();from=parent.validFrom();until=parent.validUntil();
                }else {
                    String expected=kind.equals("HR")?"COORDINATOR":"HR",cap=kind.equals("HR")?"t3:hr:manage":"t3:mentors:manage";
                    var parent=sources.stream().filter(p->p.id().equals(r.get("parent_assignment_id"))&&p.kind().equals(expected)&&p.scope().groupId()==null&&p.scope().caseId()==null&&p.scope().schoolOrgId().equals(school)&&p.scope().enterpriseOrgId().equals(org)&&p.scope().termId().equals(term)&&core.hasOrganization(auth,org,Role.ENTERPRISE,cap)).findFirst().orElse(null);
                    if(parent==null)continue;headers=Map.of("X-Context-Assignment-Id",parent.id());from=parent.validFrom();until=parent.validUntil();
                }
            }
            String id=string(r,"id");boolean active=bool(r,"active"),effective=workspace.effectiveAssignment(id);
            var subject=core.currentSubject(string(r,"user_id")).orElse(null);
            var codes=contextCodes(kind,r.get("group_id")!=null||r.get("case_id")!=null).stream().filter(c->subject!=null&&core.hasOrganization(subject,org,Role.ENTERPRISE,c)).toList();
            var row=base(r,"CONTEXT_ASSIGNMENT",string(r,"user_id"),org,string(r,"org_name"),roleLabel(kind)+" · "+r.get("school_name")+" · "+r.get("term_code")+(r.get("group_id")==null?"":" · Nhóm "+shortId(string(r,"group_id"))),string(r,"granted_by"),time(r,"valid_from"),time(r,"valid_until"),active,effective,number(r,"version"),codes,effective?codes:List.of(),"/workspace/assignments",
                kind.equals("MENTOR")?"Mentor tự chấp thuận lời mời; chỉ được thu hẹp thời gian đã chấp thuận. Đổi nhóm hoặc gia hạn phải mời và chấp thuận lại.":"Phân công trong đúng trường–doanh nghiệp–kỳ. Chọn đúng phạm vi làm việc; chức danh nền không thay thế chuỗi phân công.");
            if(issued&&active) {
                if(kind.equals("MENTOR")){from=max(from,time(r,"valid_from"));until=min(until,time(r,"valid_until"));}
                boolean accepted=!kind.equals("MENTOR")||bool(r,"invitation_accepted")&&r.get("mentor_invitation_id")!=null
                    &&jdbc.queryForObject("SELECT COUNT(*) FROM mentor_invitation_refs WHERE id=? AND state='ACCEPTED'",Integer.class,r.get("mentor_invitation_id"))==1;
                row.put("canAmend",accepted);row.put("canRevoke",true);
                row.put("amendment",amendment("/t3/context-assignments/"+id,headers,object("expectedVersion",number(r,"version"),"validFrom",time(r,"valid_from"),"validUntil",time(r,"valid_until"),"decisionRef",r.get("decision_ref")),null,List.of(),null,"validFrom","validUntil",from,until));
                row.put("revocation",object("path","/t3/context-assignments/"+id,"method","DELETE","headers",headers,"values",object("expectedVersion",number(r,"version"))));
            }
            out.add(row);
        }
    }
    private void screening(Authentication auth,String user,boolean issued,List<Map<String,Object>> out) {
        var gate=screening.getIfAvailable();if(gate==null)return;
        for(var r:jdbc.queryForList("SELECT d.*,p.enterprise_org_id,p.school_org_id,p.closes_at,o.name AS org_name,s.name AS school_name FROM screening_assignments d JOIN screening_plans p ON p.id=d.plan_id JOIN organizations o ON o.id=p.enterprise_org_id JOIN organizations s ON s.id=p.school_org_id WHERE "+(issued?"d.granted_by=?":"d.user_id=?"),user)) {
            String org=string(r,"enterprise_org_id"),id=string(r,"id"),plan=string(r,"plan_id");
            var p=jdbc.queryForMap("SELECT * FROM screening_plans WHERE id=?",plan);
            var root=issued?gate.findMandate(auth,org,string(r,"school_org_id"),"SCREENING_DELEGATE").orElse(null):null;if(issued&&root==null)continue;
            var caps=strings(r.get("capabilities_json"));boolean effective=gate.assignments(p).stream().anyMatch(a->id.equals(a.get("id")));
            var codes=caps.stream().map(c->"SCREENING_"+c).toList();
            var row=base(r,"SCREENING_ASSIGNMENT",string(r,"user_id"),org,string(r,"org_name"),"Tuyển chọn · "+r.get("school_name")+" · Kế hoạch "+shortId(plan),string(r,"granted_by"),time(r,"effective_from"),time(r,"effective_until"),bool(r,"active"),effective,number(r,"version"),codes,effective?codes:List.of(),"/tuyen-chon?recordId="+plan,
                "Quản lý kế hoạch, phỏng vấn và chấm/công bố kết quả là các quyền riêng. Người được phân công không tự cấp tiếp.");
            if(issued&&bool(r,"active")) {
                var allowed=strings(root.get("permission_ceiling_json"));
                row.put("canAmend",Set.of("DRAFT","PUBLISHED").contains(p.get("state")));row.put("canRevoke",true);
                row.put("amendment",amendment("/screening/assignments/"+id,Map.of(),object("expectedVersion",number(r,"version"),"capabilities",caps,"effectiveFrom",time(r,"effective_from"),"effectiveUntil",time(r,"effective_until"),"decisionRef",r.get("decision_ref")),"capabilities",List.of("MANAGE","INTERVIEW","ASSESS").stream().filter(c->allowed.contains("SCREENING_"+c)).toList(),null,"effectiveFrom","effectiveUntil",time(root,"valid_from"),min(time(root,"valid_until"),time(r,"closes_at"))));
                row.put("revocation",object("path","/screening/assignments/"+id+"/revoke","method","POST","headers",Map.of(),"requiresDecisionRef",true,"values",object("expectedVersion",number(r,"version"),"decisionRef",r.get("decision_ref"))));
            }
            out.add(row);
        }
    }
    private void freelance(Authentication auth,String user,boolean issued,List<Map<String,Object>> out) {
        var gate=freelance.getIfAvailable();if(gate==null)return;
        for(var r:jdbc.queryForList("SELECT d.*,p.enterprise_org_id,p.school_org_id,o.name AS org_name,s.name AS school_name FROM freelance_project_assignments d JOIN freelance_projects p ON p.id=d.project_id JOIN organizations o ON o.id=p.enterprise_org_id JOIN organizations s ON s.id=p.school_org_id WHERE "+(issued?"d.granted_by=?":"d.user_id=?"),user)) {
            String org=string(r,"enterprise_org_id"),id=string(r,"id"),project=string(r,"project_id");var p=jdbc.queryForMap("SELECT * FROM freelance_projects WHERE id=?",project);
            Map<String,Object> root=null;
            if(issued) {
                var m=organizations.findMandate(auth,org,"FREELANCE_PROJECT_DELEGATE").filter(a->strings(a.get("permission_ceiling_json")).containsAll(List.of("FREELANCE_PROJECT_MANAGE","FREELANCE_PROJECT_DELEGATE"))).orElse(null);
                if(m==null||!gate.source(p))continue;root=m;
            }
            var subject=core.currentSubject(string(r,"user_id")).orElse(null);
            boolean effective=bool(r,"active")&&current(time(r,"effective_from"),time(r,"effective_until"))&&subject!=null&&gate.source(p)
                &&core.holdOrganization(subject,org,Role.ENTERPRISE,"FREELANCE_PROJECT_MANAGE")&&freelanceSource(r);
            var codes=List.of("FREELANCE_PROJECT_MANAGE");
            var row=base(r,"FREELANCE_ASSIGNMENT",string(r,"user_id"),org,string(r,"org_name"),"Dự án Freelance · "+r.get("school_name")+" · "+shortId(project),string(r,"granted_by"),time(r,"effective_from"),time(r,"effective_until"),bool(r,"active"),effective,number(r,"version"),codes,effective?codes:List.of(),"/freelance?recordId="+project+"&resourceType=PROJECT",
                "Quản lý một dự án, không tự cấp lại quyền. Hợp tác và kỳ phải còn hợp lệ; không kèm quyền duyệt dự án của nhà trường.");
            if(issued&&bool(r,"active")) {
                row.put("canAmend",true);row.put("canRevoke",true);
                row.put("amendment",amendment("/freelance/assignments/"+id,Map.of(),object("expectedVersion",number(r,"version"),"effectiveFrom",time(r,"effective_from"),"effectiveUntil",time(r,"effective_until"),"decisionRef",r.get("decision_ref")),null,List.of(),null,"effectiveFrom","effectiveUntil",time(root,"valid_from"),time(root,"valid_until")));
                row.put("revocation",object("path","/freelance/assignments/"+id+"/revoke","method","POST","headers",Map.of(),"requiresDecisionRef",true,"values",object("expectedVersion",number(r,"version"),"decisionRef",r.get("decision_ref"))));
            }
            out.add(row);
        }
    }
    private Map<String,Object> base(Map<String,Object> r,String kind,String user,String org,String orgName,String scope,String grantor,Instant from,Instant until,boolean active,boolean effective,long version,List<String> codes,List<String> effectiveCodes,String path,String explanation) {
        var person=jdbc.queryForMap("SELECT display_name,email FROM users WHERE id=?",user);
        String name=grantor==null?"Theo tài khoản/thành viên":jdbc.queryForList("SELECT display_name FROM users WHERE id=?",String.class,grantor).stream().findFirst().orElse("Người cấp trước đây");
        return object("id",r.get("id"),"kind",kind,"userId",user,"displayName",person.get("display_name"),"email",person.get("email"),"organizationId",org,"organizationName",orgName,"scopeLabel",scope,"permissionCodes",codes,"effectivePermissionCodes",effectiveCodes,"validFrom",from,"validUntil",until,"active",active,"effective",effective,"version",version,"grantedBy",grantor,"grantorName",name,"canAmend",false,"canRevoke",false,"managePath",path,"explanation",explanation);
    }
    private boolean freelanceSource(Map<String,Object> grant) {
        var rows=jdbc.queryForList("SELECT * FROM organization_mandates WHERE id=?",grant.get("root_mandate_id"));
        if(rows.size()!=1)return false;var root=rows.getFirst();
        return Objects.equals(root.get("organization_id"),grant.get("enterprise_org_id"))&&Objects.equals(root.get("subject_user_id"),grant.get("granted_by"))
            &&organizations.effective(root)&&strings(root.get("permission_ceiling_json")).containsAll(List.of("FREELANCE_PROJECT_MANAGE","FREELANCE_PROJECT_DELEGATE"))
            &&!time(grant,"effective_from").isBefore(time(root,"valid_from"))&&!time(grant,"effective_until").isAfter(time(root,"valid_until"));
    }
    private Instant termEnd(String term) {
        return jdbc.queryForObject("SELECT end_date FROM terms WHERE id=?",java.sql.Date.class,term).toLocalDate().plusDays(1).atStartOfDay(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
    }
    private Map<String,Object> amendment(String path,Map<String,String> headers,Map<String,Object> values,String field,List<String> allowed,List<String> fields,String fromField,String untilField,Instant from,Instant until) {
        return object("path",path,"headers",headers,"values",values,"permissionField",field,"allowedPermissionCodes",allowed,"allowedProfileReadFields",fields,"validFromField",fromField,"validUntilField",untilField,"minValidFrom",from,"maxValidUntil",until);
    }
    static String state(Map<String,Object> r) {
        if(!Boolean.TRUE.equals(r.get("active")))return "inactive";
        Instant from=(Instant)r.get("validFrom"),until=(Instant)r.get("validUntil");
        if(until!=null&&!Instant.now().isBefore(until))return "inactive";
        if(from!=null&&Instant.now().isBefore(from))return "scheduled";
        return Boolean.TRUE.equals(r.get("effective"))?"effective":"blocked";
    }
    private static List<String> contextCodes(String kind,boolean limited) {
        return switch(kind) {
            case "COORDINATOR"->List.of("t3:workspace:read","t3:hr:manage");
            case "HR"->limited?List.of("t3:grade_visibility:manage"):List.of("t3:workspace:read","t3:cohorts:manage","t3:mentor:invite","t3:mentors:manage","t3:grade_visibility:manage");
            default->List.of("t3:workspace:read","internship:enterprise:task_write","internship:enterprise:evaluate");
        };
    }
    private static void bounds(int page,int size){if(page<0||page>10000||size<1||size>100)throw failure(400,"INVALID_PAGINATION");}
    private static Map<String,Object> page(List<Map<String,Object>> rows,int page,int size){int from=Math.min(page*size,rows.size());return object("content",rows.subList(from,Math.min(from+size,rows.size())),"page",page,"size",size,"totalElements",rows.size(),"totalPages",(rows.size()+size-1)/size);}
    static Map<String,Object> object(Object... pairs){var out=new LinkedHashMap<String,Object>();for(int i=0;i<pairs.length;i+=2)out.put((String)pairs[i],pairs[i+1]);return out;}
    private static String string(Map<String,Object> r,String k){return r.get(k)==null?null:r.get(k).toString();}
    private static long number(Map<String,Object> r,String k){return ((Number)r.get(k)).longValue();}
    private static boolean bool(Map<String,Object> r,String k){return Boolean.TRUE.equals(r.get(k))||r.get(k) instanceof Number n&&n.intValue()!=0;}
    private static Instant time(Map<String,Object> r,String k){return vn.utbridora.auth.onboarding.OnboardingIdentity.time(r.get(k));}
    private static List<String> strings(Object value){if(value==null)return List.of();if(value instanceof Collection<?> c)return c.stream().map(Object::toString).sorted().toList();return Arrays.stream(JSON.readValue(value.toString(),String[].class)).sorted().toList();}
    private static boolean current(Instant from,Instant until){return !Instant.now().isBefore(from)&&Instant.now().isBefore(until);}
    private static Instant min(Instant a,Instant b){return a.isBefore(b)?a:b;}
    private static Instant max(Instant a,Instant b){return a.isAfter(b)?a:b;}
    private static String shortId(String id){return id.substring(Math.max(0,id.length()-8));}
    private static String roleLabel(String role){return switch(role){case "ADMIN"->"Quản trị hệ thống";case "SCHOOL_STAFF"->"Cán bộ nhà trường";case "ENTERPRISE"->"Thành viên doanh nghiệp";case "STUDENT"->"Sinh viên";case "COORDINATOR"->"Điều phối doanh nghiệp";case "HR"->"Nhân sự (HR)";default->"Người hướng dẫn (Mentor)";};}
    private List<Map<String,Object>> catalog(){return PermissionManagementHelp.catalog(jdbc);}
    private List<Map<String,Object>> routes(Authentication auth){return PermissionManagementHelp.routes(auth,jdbc,core,organizations,schools,workspace);}
    @SuppressWarnings("unchecked") public Map<String,Object> help(Authentication auth,String area){
        self(auth);var help=PermissionManagementHelp.help(area);var allowed=new HashSet<String>();routes(auth).forEach(r->allowed.add((String)r.get("path")));
        allowed.addAll(List.of("/workspace/permissions","/onboarding","/tai-khoan"));if(core.hasGlobal(auth,"organization:admin:review"))allowed.add("/admin/organizations");
        for(var step:(List<Map<String,Object>>)help.get("steps"))step.put("canOpen",allowed.contains(step.get("path")));
        return help;
    }
}
