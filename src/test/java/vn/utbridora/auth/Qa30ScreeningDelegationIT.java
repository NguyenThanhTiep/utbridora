package vn.utbridora.auth;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;

class Qa30ScreeningDelegationIT extends Qa30Fixture {
    private String plan;
    private String root;
    private T3OperationsIT.Browser manager;

    @BeforeEach void seedPlan() throws Exception {
        String application=id();
        String hash="3".repeat(64);
        String policy=f.jdbc.queryForObject("SELECT policy_version FROM org_verification_policies ORDER BY policy_version LIMIT 1",String.class);
        f.jdbc.update("""
            INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,state,version,submission_no,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at)
            VALUES(?,?,'JOIN_REPRESENTATIVE','ENTERPRISE',?,'APPROVED',3,1,?,'{}',?,'[]',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """,application,f.hr.id,f.enterprise,hash,policy);
        f.jdbc.update("""
            INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at)
            VALUES(?,1,2,'{}',?,?,UTC_TIMESTAMP(6))
            """,application,hash,f.hr.id);
        root=id();
        f.jdbc.update("""
            INSERT INTO organization_mandates(id,organization_id,subject_user_id,kind,state,source_application_id,source_submission_no,granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json)
            VALUES(?,?,?,'ENTERPRISE_PRIMARY','ACTIVE',?,1,?,'QA30 reviewed screening mandate',
            DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY),
            JSON_ARRAY('SCREENING_MANAGE','SCREENING_DELEGATE','SCREENING_ASSESS'),'[]')
            """,root,f.enterprise,f.hr.id,application,f.admin.id);
        plan=id();
        f.jdbc.update("""
            INSERT INTO screening_plans(id,cooperation_id,enterprise_org_id,school_org_id,term_id,creator_id,method,state,
                 opens_at,activity_closes_at,decision_due_at,closes_at,rubric_json,created_at)
            VALUES(?,?,?,?,?,?,'INTERVIEW','DRAFT',UTC_TIMESTAMP(6),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 HOUR),
                 DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 2 HOUR),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 3 HOUR),'[]',UTC_TIMESTAMP(6))
            """,plan,cooperation(),f.enterprise,f.school,f.term,f.hr.id);
        manager=f.login(f.hr,null);
    }

    private String assigned(String user,String maker,boolean active) {
        var id=id();
        f.jdbc.update("""
            INSERT INTO screening_assignments(id,plan_id,user_id,root_mandate_id,granted_by,capabilities_json,
                 effective_from,effective_until,active,decision_ref)
            VALUES(?,?,?,?,?,JSON_ARRAY('ASSESS'),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),?,'QA30 synthetic grant')
            """,id,plan,user,root,maker,active);
        return id;
    }

    private String path(String q) {return "/screening/plans/"+plan+"/delegation-context?limit=1"+q;}
    private JsonNode view(String q) throws Exception {
        var response=get(manager,path(q),null);
        assertEquals(200,response.statusCode(),()->{
            if(q.isEmpty())return response.body();
            var cursor=q.substring(q.indexOf('=')+1);
            var kinds=f.jdbc.queryForList("SELECT cursor_kind FROM collaboration_page_cursors WHERE id=?",String.class,cursor);
            return response.body()+" persisted cursor kinds="+kinds;
        });
        return f.json.readTree(response.body());
    }
    private void fill() {
        for(int i=0;i<3;i++)assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.hr.id,true);
    }

    @Test void SD01_advancingMemberCursorKeepsAssignmentsOnFirstPage() throws Exception {
        fill();
        var a=view("");
        var b=view("&memberCursor="+a.get("nextMemberCursor").asString());
        assertEquals(a.get("assignments"),b.get("assignments"));
        assertEquals(1,b.get("members").size());
        assertNotEquals(a.get("members").get(0).get("userId"),b.get("members").get(0).get("userId"));
    }

    @Test void SD02_advancingAssignmentCursorKeepsMembersOnFirstPage() throws Exception {
        var ids=List.of(assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.hr.id,true),
            assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.hr.id,false),
            assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.hr.id,true)).stream().sorted().toList();
        var first=view("");
        var page=first;
        for(int i=0;i<ids.size();i++){
            assertEquals(first.get("members"),page.get("members"));
            var item=page.get("assignments").get(0);
            assertEquals(ids.get(i),item.get("id").asString());
            if(!item.get("active").asBoolean())assertFalse(item.get("canAmend").asBoolean());
            if(i+1<ids.size())page=view("&assignmentCursor="+page.get("nextAssignmentCursor").asString());
        }
    }

    @Test void SD03_memberCursorCannotAdvanceTheAssignmentPage() throws Exception {
        fill();
        var first=view("");
        var wrong=get(manager,path("&assignmentCursor="+first.get("nextMemberCursor").asString()),null);
        expect(wrong,400);
        var correct=view("&assignmentCursor="+first.get("nextAssignmentCursor").asString());
        assertNotEquals(first.get("assignments"),correct.get("assignments"));
    }

    @Test void SD04_membersExcludeCallerAndIneligibleMemberships() throws Exception {
        var one=f.user(Role.ENTERPRISE,f.enterprise);
        var two=f.user(Role.ENTERPRISE,f.enterprise);
        var inactive=f.user(Role.ENTERPRISE,f.enterprise);
        var suspended=f.user(Role.ENTERPRISE,f.enterprise);
        f.jdbc.update("UPDATE memberships SET active=false WHERE user_id=?",inactive.id);
        f.jdbc.update("UPDATE users SET status='SUSPENDED' WHERE id=?",suspended.id);
        var rows=expect(get(manager,path("").replace("limit=1","limit=100"),null),200).get("members");
        var ids=values(rows,"userId");
        assertTrue(ids.containsAll(List.of(one.id,two.id)));
        assertTrue(java.util.Collections.disjoint(ids,List.of(f.hr.id,inactive.id,suspended.id)));
        assertEquals(f.jdbc.queryForList("""
            SELECT DISTINCT u.id FROM users u JOIN memberships m ON u.id=m.user_id
            WHERE m.organization_id=? AND m.role='ENTERPRISE' AND m.active=true AND u.status='ACTIVE' AND u.id<>?
            ORDER BY u.id
            """,String.class,f.enterprise,f.hr.id),ids);
    }

    @Test void SD05_onlyAnActiveAssignmentIssuedByCallerCanBeAmended() throws Exception {
        var own=assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.hr.id,true);
        var foreign=assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.admin.id,true);
        var inactive=assigned(f.user(Role.ENTERPRISE,f.enterprise).id,f.hr.id,false);
        var rows=expect(get(manager,path("").replace("limit=1","limit=100"),null),200).get("assignments");
        var amendable=new java.util.ArrayList<String>();
        for(var a:rows)if(a.get("canAmend").asBoolean())amendable.add(a.get("id").asString());
        assertEquals(List.of(own),amendable);
        assertTrue(values(rows,"id").containsAll(List.of(foreign,inactive)));
    }
}
