package vn.utbridora.auth;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class Qa30ImportRowsIT extends Qa30Fixture {
    private String job;
    private T3OperationsIT.Browser staff;

    @BeforeEach void seedReadScope() throws Exception {
        f.jdbc.update("INSERT INTO school_delegation_permissions VALUES(?,'schoolRosterImport:manage')",f.sd);
        staff=f.login(f.staff,null);
        job=id();
        f.jdbc.update("""
            INSERT INTO student_import_jobs(id,school_org_id,term_id,actor_id,state,file_hash,catalog_version,term_version,preview_expires_at,total_rows,created_at)
            VALUES(?,?,?,?,'FAILED',?,'qa30',1,UTC_TIMESTAMP(6),4,UTC_TIMESTAMP(6))
            """,job,f.school,f.term,f.staff.id,"0".repeat(64));
    }

    private String row(int no,String validation,String state,String claim) {
        var id=id();
        f.jdbc.update("""
            INSERT INTO student_import_rows(id,job_id,row_no,row_hash,normalized_snapshot,validation_state,selected,row_state,error_codes,operation_id,claim_id)
            VALUES(?,?,?,?,JSON_OBJECT('studentCode','QA30','email','test@example.test','fullName','Synthetic Student','majorCode','IT','termCode','QA30','cohortCode','Q','classCode','C'),?,?,?,JSON_ARRAY(),?,?)
            """,id,job,no,"1".repeat(64),validation,!state.equals("NOT_SELECTED"),state,id(),claim);
        return id;
    }

    private String claim() {
        String claim=id(),roster=id();
        f.jdbc.update("""
            INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at)
            VALUES(?,?,?,?,?,?,'IT','QA30',UTC_TIMESTAMP(6))
            """,roster,f.school,"IR-"+roster.substring(0,8),f.student.id,"Synthetic Student",f.student.email);
        f.jdbc.update("""
            INSERT INTO invitation_claims(id,email_canonical,context_kind,school_org_id,roster_id,expected_user_id,claim_state,generation,created_at,updated_at)
            VALUES(?,?,'ROSTER',?,?,?,'PENDING',2,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """,claim,f.student.email,f.school,roster,f.student.id);
        return claim;
    }

    private String delivery(String claim,int generation,String state) {
        String token=id(),mail=id();
        f.jdbc.update("""
            INSERT INTO one_time_tokens(id,token_hash,purpose,email,expires_at,created_at,issued_at,claim_id,generation,revoked_at)
            VALUES(?,?,'INVITATION',?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),?,?,
                CASE WHEN ? < (SELECT generation FROM invitation_claims WHERE id=?) THEN UTC_TIMESTAMP(6) ELSE NULL END)
            """,token,token.replace("-","").repeat(2),f.student.email,claim,generation,generation,claim);
        f.jdbc.update("""
            INSERT INTO activation_mail_outbox(id,message_id,claim_id,token_id,generation,template_code,state,issuance_reason,operation_id,created_at)
            VALUES(?,?,?,?,?,'QA30',?,'INITIAL',?,UTC_TIMESTAMP(6))
            """,mail,id(),claim,token,generation,state,id());
        return mail;
    }

    private String path(String q) {return "/school/student-imports/"+job+"/rows"+q;}
    private JsonNode list(String q) throws Exception {return expect(get(staff,path(q),null),200);}

    @Test void IR01_joinsOnlyTheCurrentMailGeneration() throws Exception {
        var claim=claim();
        var row=row(3,"VALID","PROVISIONED",claim);
        delivery(claim,1,"FAILED");
        var current=delivery(claim,2,"SENT");
        var page=list("");
        assertEquals(1,page.get("totalElements").asInt());
        var hit=page.get("content").get(0);
        assertEquals(row,hit.get("rowId").asString());
        assertEquals("SENT",hit.get("mailState").asString());
        assertEquals(current,hit.get("currentMailId").asString());
    }

    @Test void IR02_appliesTheIntersectionOfAllFilters() throws Exception {
        var claim=claim();delivery(claim,2,"SENT");
        var match=row(3,"VALID","PROVISIONED",claim);
        var otherMail=row(4,"VALID","PROVISIONED",null);
        row(5,"VALID","QUEUED",null);
        row(6,"INVALID","NOT_SELECTED",null);
        var exactly=list("?validationState=VALID&rowState=PROVISIONED&mailState=SENT");
        assertEquals(1,exactly.get("totalElements").asInt());
        assertEquals(List.of(match),values(exactly.get("content"),"rowId"));
        var withoutMail=list("?validationState=VALID&rowState=PROVISIONED");
        assertEquals(List.of(match,otherMail),values(withoutMail.get("content"),"rowId"));
        assertEquals(3,list("?validationState=VALID").get("totalElements").asInt());
        assertEquals(4,list("").get("totalElements").asInt());
    }

    @Test void IR03_ordersRowsAndPreservesTotalOnEmptyLastPage() throws Exception {
        var a=row(3,"VALID","NOT_SELECTED",null);
        var b=row(8,"VALID","NOT_SELECTED",null);
        var c=row(11,"VALID","NOT_SELECTED",null);
        var expected=List.of(List.of(a,b),List.of(c),List.<String>of());
        for(int i=0;i<expected.size();i++){
            var page=list("?size=2&sort=rowNo,asc&page="+i);
            assertEquals(expected.get(i),values(page.get("content"),"rowId"));
            assertEquals(3,page.get("totalElements").asInt());
        }
    }

    @Test void IR04_separatesMailNotReadyFromMailNotRequired() throws Exception {
        var provisioned=row(3,"VALID","PROVISIONED",null);
        var waiting=row(4,"VALID","NOT_SELECTED",null);
        assertEquals(List.of(provisioned),values(list("?mailState=NOT_READY").get("content"),"rowId"));
        assertEquals(List.of(waiting),values(list("?mailState=NOT_REQUIRED").get("content"),"rowId"));
    }

    @Test void IR05_rejectsUnsupportedRowSortWithoutChangingStoredRows() throws Exception {
        row(3,"VALID","NOT_SELECTED",null);row(8,"VALID","NOT_SELECTED",null);row(11,"VALID","NOT_SELECTED",null);
        var before=list("?sort=rowNo,asc");
        rejection(get(staff,path("?sort=rowNo,desc"),null),400,"INVALID_REQUEST");
        assertEquals(before,list("?sort=rowNo,asc"));
        assertEquals(3,f.count("student_import_rows","job_id",job));
    }
}
