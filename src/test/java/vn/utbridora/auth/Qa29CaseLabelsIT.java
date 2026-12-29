package vn.utbridora.auth;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;

class Qa29CaseLabelsIT extends Qa01Dec29Fixture {
    private static final String ENDPOINT="/t3/case-labels?caseIds=";

    private record Case(String placement,String id) {}

    private Case ready(String student){
        var placement=f.placement(student);
        f.activate(placement);
        f.consume(f.publish(placement));
        return new Case(placement,f.caseId(placement));
    }

    @Test void CL01_duplicateInputDoesNotDuplicateResponse() throws Exception {
        f.schoolCapabilities();
        var a=f.readyCase();
        var b=ready(f.otherStudent.id).id();
        var actor=f.login(f.staff,null);
        var rows=expect(get(actor,ENDPOINT+a+","+b+","+a,null),200);
        assertEquals(List.of(a,b).stream().sorted().toList(),values(rows,"caseId"));
    }

    @Test void CL02_batchOfFiftyDistinctCasesReturnsAllFifty() throws Exception {
        f.schoolCapabilities();
        var ids=new ArrayList<String>();
        ids.add(f.readyCase());
        for(int index=1;index<50;index++) ids.add(ready(f.user(Role.STUDENT,f.school).id).id());
        assertEquals(50,ids.stream().distinct().count());
        var rows=expect(get(f.login(f.staff,null),ENDPOINT+String.join(",",ids),null),200);
        assertEquals(ids.stream().sorted().toList(),values(rows,"caseId"));
    }

    @Test void CL03_mixedAuthorizedAndOutOfScopeCasesDoNotReturnPartialLabels() throws Exception {
        var own=f.readyCase();
        var other=ready(f.otherStudent.id).id();
        var hr=f.login(f.hr,f.hrGrant);
        var group=f.group(hr,f.cohort(hr),List.of(f.placement));
        var grant=f.grant("MENTOR",f.mentor.id,f.hr.id,f.hrGrant,null,group);
        var mentor=f.login(f.mentor,grant);
        assertEquals(List.of(own),values(expect(get(mentor,ENDPOINT+own,null),200),"caseId"));
        var response=get(mentor,ENDPOINT+own+","+other,null);
        assertTrue(response.statusCode()==403 || response.statusCode()==404,response.body());
        assertFalse(response.body().contains("enterpriseName"));
        assertFalse(response.body().contains("displayName"));
    }

    @Test void CL04_optedInNameIsIsolatedToItsOwnCaseInBatch() throws Exception {
        var a=new Case(f.placement,f.readyCase());
        var b=ready(f.otherStudent.id);
        allowAcademicNames();
        academicName(f.student.id,f.student.email,"QA Academic First");
        academicName(f.otherStudent.id,f.otherStudent.email,"QA Academic Second");
        setSharing(f.login(f.student,null),a,true,0);
        var labels=batchAsHr(a,b);
        assertEquals("QA Academic First",label(labels,a).get("displayName").asString());
        assertTrue(label(labels,b).get("displayName").isNull());
        assertTrue(label(labels,a).get("studentCode").isNull());
        assertTrue(label(labels,b).get("studentCode").isNull());
        assertEquals(2,labels.size());
    }

    @Test void CL05_revokingOneOptInDoesNotChangeTheOtherLabel() throws Exception {
        var a=new Case(f.placement,f.readyCase());
        var b=ready(f.otherStudent.id);
        allowAcademicNames();
        academicName(f.student.id,f.student.email,"QA Academic First");
        academicName(f.otherStudent.id,f.otherStudent.email,"QA Academic Second");
        var aStudent=f.login(f.student,null);
        setSharing(aStudent,a,true,0);
        setSharing(f.login(f.otherStudent,null),b,true,0);
        var hr=f.login(f.hr,f.hrGrant);
        var route=ENDPOINT+a.id()+","+b.id();
        var before=expect(get(hr,route,null),200);
        assertEquals("QA Academic First",label(before,a).get("displayName").asString());
        assertEquals("QA Academic Second",label(before,b).get("displayName").asString());
        setSharing(aStudent,a,false,1);
        var after=expect(get(hr,route,null),200);
        assertEquals(values(before,"caseId"),values(after,"caseId"));
        assertTrue(label(after,a).get("displayName").isNull());
        assertEquals(label(before,b),label(after,b));
    }

    private void allowAcademicNames(){
        f.jdbc.update("INSERT INTO school_sharing_policies VALUES(?,?,1,JSON_ARRAY('displayName'),UTC_TIMESTAMP(6),?)",
            f.school,f.term,f.staff.id);
    }

    private void academicName(String student,String email,String name){
        var code=f.jdbc.queryForObject("SELECT term_code FROM terms WHERE id=?",String.class,f.term);
        var roster=T3OperationsIT.id();
        f.jdbc.update("""
            INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at)
            VALUES(?,?,?,?,?,?,'TEST',?,UTC_TIMESTAMP(6))
            """,roster,f.school,"Q29-"+roster.substring(0,8),student,name,email,code);
        f.jdbc.update("""
            INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,created_at)
            VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))
            """,T3OperationsIT.id(),roster,code,student,f.school,f.term);
    }

    private void setSharing(T3OperationsIT.Browser student,Case c,boolean enabled,int version) throws Exception {
        var result=expect(student.call("POST","/t3/me/placements/"+c.placement()+"/name-sharing",
            Map.of("enabled",enabled,"expectedVersion",version),T3OperationsIT.id(),true),200);
        assertEquals(enabled,result.get("enabled").asBoolean());
        assertEquals(version+1,result.get("version").asInt());
    }

    private JsonNode batchAsHr(Case a,Case b) throws Exception {
        return expect(get(f.login(f.hr,f.hrGrant),ENDPOINT+a.id()+","+b.id(),null),200);
    }

    private JsonNode label(JsonNode rows,Case c){
        for(var row:rows) if(c.id().equals(row.get("caseId").asString())) return row;
        throw new AssertionError("Missing label for fixture case "+c.id());
    }
}
