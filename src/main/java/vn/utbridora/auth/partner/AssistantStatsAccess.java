package vn.utbridora.auth.partner;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.partner.AssistantController.*;

/** Frontend IDs select a filter. Core, term links and the current assignment chain grant access. */
@Component
public class AssistantStatsAccess {
    public record Scope(String role,String kind,String organization,String school,String term,String group,String caseId) {
        public String label(){return switch(role){case "STUDENT"->"hồ sơ cá nhân và kỳ đã chọn";case "SCHOOL_STAFF"->"trường và kỳ được ủy quyền";case "ENTERPRISE"->"MENTOR".equals(kind)?"phân công Mentor đang chọn":"doanh nghiệp đã chọn"+(term==null?", tất cả kỳ":", kỳ đã chọn");default->"quyền quản trị hiện hành";};}
    }
    public static final class SelectionRequired extends RuntimeException {}
    private final JdbcTemplate jdbc;private final AuthorizationPolicy core;private final SchoolDelegationAccess schools;
    private final WorkspaceAuthority authority;private final StudentTermScopePort studentTerms;private final TermReferencePort terms;
    public AssistantStatsAccess(JdbcTemplate jdbc,AuthorizationPolicy core,SchoolDelegationAccess schools,WorkspaceAuthority authority,StudentTermScopePort studentTerms,TermReferencePort terms){this.jdbc=jdbc;this.core=core;this.schools=schools;this.authority=authority;this.studentTerms=studentTerms;this.terms=terms;}
    private Authentication auth(AppPrincipal p){return UsernamePasswordAuthenticationToken.authenticated(p,null,p.getAuthorities());}
    public Scope resolve(AppPrincipal p,AssistantKnowledge.Context context,Chat chat) {
        var a=auth(p);if(!core.isSelf(a,p.userId()))throw denied();var s=chat.scope();
        if(s!=null && s.role()!=null && !s.role().equals(context.role()))throw denied();
        String org=id(s==null?null:s.organizationId()),school=id(s==null?null:s.schoolId()),term=id(s==null?null:s.termId()),caseId=id(s==null?null:s.caseId());
        if("ADMIN".equals(context.role())){if(org!=null||school!=null||term!=null||caseId!=null||s!=null&&s.contextId()!=null)throw new SelectionRequired();if(!core.hasGlobal(a,"organization:admin:review"))throw denied();return new Scope("ADMIN",null,null,null,null,null,null);}
        if("ENTERPRISE".equals(context.role()) && (context.isMentor() || s!=null&&s.contextId()!=null || caseId!=null || chat.currentPath()!=null&&chat.currentPath().startsWith("/workspace/internship/"))) {
            var selected=authority.selected(a);var actual=selected.scope();
            if(!Set.of("HR","MENTOR").contains(selected.kind()) || s!=null&&s.contextId()!=null&&!selected.id().equals(id(s.contextId()))
                || chat.subRole()!=null&&!chat.subRole().equals(selected.kind()))throw denied();
            same(org,actual.enterpriseOrgId());same(school,actual.schoolOrgId());same(term,actual.termId());
            if(caseId!=null && actual.caseId()!=null&&!caseId.equals(actual.caseId()))throw denied();
            if(!core.hasOrganization(a,actual.enterpriseOrgId(),Role.ENTERPRISE,"t3:workspace:read"))throw denied();
            if(caseId!=null && (jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases WHERE id=? AND enterprise_org_id=? AND school_org_id=? AND term_id=?",Long.class,caseId,actual.enterpriseOrgId(),actual.schoolOrgId(),actual.termId())!=1L
                || "MENTOR".equals(selected.kind())&&!authority.canReadTaskGroup(a,new WorkspaceScope(UUID.fromString(actual.enterpriseOrgId()),UUID.fromString(actual.schoolOrgId()),UUID.fromString(actual.termId())),UUID.fromString(actual.groupId()),UUID.fromString(caseId))))throw denied();
            return new Scope("ENTERPRISE",selected.kind(),actual.enterpriseOrgId(),actual.schoolOrgId(),actual.termId(),actual.groupId(),actual.caseId()==null?caseId:actual.caseId());
        }
        if("STUDENT".equals(context.role())) {
            if(term==null)throw new SelectionRequired();
            String linked=studentTerms.schoolOfLinkedTerm(p.userId(),term).orElseThrow(AssistantStatsAccess::denied);same(school,linked);same(org,linked);
            if(!core.hasOrganization(a,linked,Role.STUDENT,"student_profile:self:read"))throw denied();
            if(caseId!=null && jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases WHERE id=? AND student_user_id=? AND school_org_id=? AND term_id=?",Long.class,caseId,p.userId(),linked,term)!=1L)throw denied();
            return new Scope("STUDENT",null,null,linked,term,null,caseId);
        }
        if("SCHOOL_STAFF".equals(context.role())) {
            if(school==null)school=org;if(school==null||term==null)throw new SelectionRequired();same(org,school);validateTerm(school,term);
            if(!core.hasOrganization(a,school,Role.SCHOOL_STAFF,"t3:workspace:read"))throw denied();
            // Each metric below also checks its exact delegated permission; this is only the coarse scope gate.
            if(caseId!=null&&jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases WHERE id=? AND school_org_id=? AND term_id=?",Long.class,caseId,school,term)!=1L)throw denied();
            return new Scope("SCHOOL_STAFF",null,null,school,term,null,caseId);
        }
        if("ENTERPRISE".equals(context.role())) {
            if(org==null){var options=jdbc.queryForList("SELECT DISTINCT organization_id FROM memberships WHERE user_id=? AND role='ENTERPRISE' AND active=TRUE AND organization_id IS NOT NULL",String.class,p.userId()).stream().filter(value->core.hasOrganization(a,value,Role.ENTERPRISE,"cooperation:enterprise:create")).distinct().toList();if(options.size()!=1)throw new SelectionRequired();org=options.getFirst();}
            if(!core.hasOrganization(a,org,Role.ENTERPRISE,"cooperation:enterprise:create"))throw denied();
            if(term!=null){String actualSchool=terms.findById(term).orElseThrow(AssistantStatsAccess::denied).schoolOrgId();same(school,actualSchool);school=actualSchool;}
            return new Scope("ENTERPRISE","HR",org,school,term,null,null);
        }
        throw denied();
    }
    private void validateTerm(String school,String term){if(!terms.findById(term).map(t->t.schoolOrgId().equals(school)).orElse(false))throw denied();}
    public boolean metric(AppPrincipal p,Scope scope,String permission) {
        var a=auth(p);
        if("ADMIN".equals(scope.role()))return core.hasGlobal(a,permission);
        if("SCHOOL_STAFF".equals(scope.role())) {
            try{schools.require(a,scope.school(),permission.startsWith("enterprise_verification:")?null:scope.term(),permission);return true;}
            catch(OperationFailure denied){if(denied.status==403||denied.status==404)return false;throw denied;}
        }
        return core.hasOrganization(a,"STUDENT".equals(scope.role())?scope.school():scope.organization(),Role.valueOf(scope.role()),permission);
    }
    public boolean task(AppPrincipal p,Scope scope,String taskGroup,String caseId) {
        if(!"ENTERPRISE".equals(scope.role()))return true;
        return authority.canReadTaskGroup(auth(p),new WorkspaceScope(UUID.fromString(scope.organization()),UUID.fromString(scope.school()),UUID.fromString(scope.term())),UUID.fromString(taskGroup),UUID.fromString(caseId));
    }
    public boolean assignedHr(AppPrincipal p,Scope scope) {
        // Unlike a browser subRole label, this list has passed the existing authority-chain validator.
        return authority.assignments(auth(p)).stream().anyMatch(a->"HR".equals(a.kind())&&a.scope().groupId()==null&&a.scope().caseId()==null
            &&scope.organization().equals(a.scope().enterpriseOrgId())&&scope.school().equals(a.scope().schoolOrgId())&&scope.term().equals(a.scope().termId()));
    }
    private static void same(String requested,String actual){if(requested!=null&&!requested.equals(actual))throw denied();}
    private static String id(String value){if(value==null)return null;if(!value.matches("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"))throw denied();return UUID.fromString(value).toString();}
    private static OperationFailure denied(){return new OperationFailure(403,"AI_STATS_SCOPE_DENIED","Không đọc thống kê ngoài phạm vi được xác nhận.",null);}
}
