package vn.utbridora.auth;

import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;

class Qa30WorkspaceMailIT extends Qa30Fixture {
    private static final String ROUTE="/freelance/mail-deliveries";
    private String project;

    @BeforeEach void project() {
        project=id();
        f.jdbc.update("""
            INSERT INTO freelance_projects(id,enterprise_org_id,school_org_id,cooperation_id,term_id,created_by,capacity)
            VALUES(?,?,?,?,?,?,2)
            """,project,f.enterprise,f.school,cooperation(),f.term,f.hr.id);
    }

    private String mail(int createdOffset) {
        var event=id();var mail=id();
        f.jdbc.update("""
            INSERT INTO freelance_events(id,project_id,resource_type,resource_id,resource_version,event_type,decision_ref)
            VALUES(?,?,'PROJECT',?,1,'CREATED','TEST_PRIVATE')
            """,event,project,project);
        f.jdbc.update("""
            INSERT INTO workspace_mail_deliveries(id,event_id,recipient_id,recipient_security_version,state,attempt_count,version,created_at)
            VALUES(?,?,?,1,'FAILED',2,3,TIMESTAMPADD(SECOND,?,'2090-01-01 00:00:00'))
            """,mail,event,f.student.id,createdOffset);
        return mail;
    }

    private HttpResponse<String> retry(T3OperationsIT.Browser b,String mail,String key) throws Exception {
        return b.call("POST",ROUTE+"/"+mail+"/retry",
            Map.of("expectedVersion",3,"reasonCode","REVIEWED","decisionRef","QA30 synthetic retry"),key,true);
    }

    private Map<String,Object> state(String id) {
        return f.jdbc.queryForMap("SELECT state,version,attempt_count FROM workspace_mail_deliveries WHERE id=?",id);
    }

    @Test void WM01_listsOnlyRecentDeliveryMetadata() throws Exception {
        for(int i=0;i<100;i++)mail(i);
        var tied=List.of(mail(101),mail(101)).stream().sorted(java.util.Comparator.reverseOrder()).toList();
        var actor=f.login(f.admin,null);
        var rows=expect(get(actor,ROUTE,null),200).get("content");
        var actual=values(rows,"id");
        var expected=f.jdbc.queryForList("SELECT id FROM workspace_mail_deliveries ORDER BY created_at DESC,id DESC LIMIT 100",String.class);
        assertEquals(expected,actual);
        assertEquals(tied,actual.subList(0,2));
        for(JsonNode row:rows) assertEquals(java.util.Set.of("id","state","attemptCount","fence","errorCode","version","nextAt"),row.propertyNames());
        assertFalse(rows.toString().contains("TEST_PRIVATE"));
    }

    @Test void WM02_projectManagerCannotListOrRetryMail() throws Exception {
        var mail=mail(3);var before=state(mail);var manager=f.login(f.hr,f.hrGrant);
        rejection(get(manager,ROUTE,null),403,"ACCESS_DENIED");
        rejection(retry(manager,mail,id()),403,"ACCESS_DENIED");
        assertEquals(before,state(mail));
    }

    @Test void WM03_retryReplayPreservesOneVersionAndAttemptBudget() throws Exception {
        var mail=mail(3);var actor=f.login(f.admin,null);var key=id();
        var first=expect(retry(actor,mail,key),200);
        assertEquals(first,expect(retry(actor,mail,key),200));
        assertEquals("QUEUED",first.get("state").asString());
        assertEquals(4,first.get("version").asLong());
        assertEquals(2,first.get("attemptCount").asInt());
        assertEquals(4,((Number)state(mail).get("version")).longValue());
    }

    @Test void WM04_retryKeyCannotBeReplayedForAnotherDelivery() throws Exception {
        var a=mail(3);var b=mail(4);var before=state(b);
        var actor=f.login(f.admin,null);var key=id();
        expect(retry(actor,a,key),200);
        rejection(retry(actor,b,key),409,"IDEMPOTENCY_KEY_REUSED");
        assertEquals(before,state(b));
    }

    @Test void WM05_twoOperatorsAtSameVersionHaveOneWinner() throws Exception {
        var mail=mail(3);var a=f.login(f.admin,null);var b=f.login(f.user(Role.ADMIN,null),null);
        var answers=parallel(()->retry(a,mail,id()),()->retry(b,mail,id()));
        assertEquals(List.of(200,409),answers.stream().map(HttpResponse::statusCode).sorted().toList());
        rejection(answers.stream().filter(r->r.statusCode()==409).findFirst().orElseThrow(),409,"VERSION_CONFLICT");
        var saved=state(mail);
        assertEquals("QUEUED",saved.get("state"));
        assertEquals(4,((Number)saved.get("version")).longValue());
        assertEquals(2,((Number)saved.get("attempt_count")).intValue());
    }
}
