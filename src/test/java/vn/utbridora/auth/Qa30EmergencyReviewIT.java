package vn.utbridora.auth;

import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.convention.TestBean;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserAccount;
import static org.junit.jupiter.api.Assertions.*;

class Qa30EmergencyReviewIT extends Qa30Fixture {
    private static final String ROUTE="/admin/emergency-restrictions";
    private static final Instant NOW=Instant.parse("2026-12-30T04:00:00Z");
    private static final LocalDateTime TIME=LocalDateTime.ofInstant(NOW,ZoneOffset.UTC);
    @TestBean(name="onboardingClock",methodName="emergencyClock") Clock clock;
    static Clock emergencyClock(){return Clock.fixed(NOW,ZoneOffset.UTC);}

    private final List<String> restrictions=new ArrayList<>();

    @AfterEach void removeOnlyOwnFixtures() {
        for(String id:restrictions){
            f.jdbc.update("DELETE FROM network_decision_events WHERE restriction_id=?",id);
            f.jdbc.update("DELETE FROM network_emergency_restrictions WHERE id=?",id);
        }
    }

    private void grant(UserAccount user,String permission) {
        f.jdbc.update("INSERT INTO organization_emergency_grants VALUES(?,?,?,'QA30 synthetic explicit grant')",
            user.id,"organization:emergency:"+permission,TIME.plusDays(1));
    }

    private String restrict(UserAccount target,UserAccount maker,LocalDateTime applied) {
        var id=id();
        f.jdbc.update("""
            INSERT INTO network_emergency_restrictions(id,account_id,reason,evidence_json,target_version,applied_by,applied_at,review_due_at)
            VALUES(?,?,'QA30 synthetic restriction','[]',1,?,?,?)
            """,id,target.id,maker.id,applied,applied.plusHours(24));
        restrictions.add(id);
        return id;
    }

    private HttpResponse<String> review(T3OperationsIT.Browser actor,String restriction,String conclusion) throws Exception {
        return actor.call("POST",ROUTE+"/"+restriction+"/review",
            Map.of("expectedVersion",1,"conclusion",conclusion,"reason","QA30 independent review"),id(),true);
    }

    private Map<String,Object> state(String id) {
        return f.jdbc.queryForMap("SELECT restriction_state,review_state,version,reviewed_by,overdue_at FROM network_emergency_restrictions WHERE id=?",id);
    }

    @Test void ER01_filtersTargetConflictsBeforeCountingAndPaging() throws Exception {
        var reviewer=f.user(Role.ADMIN,null);
        member(reviewer.id,f.enterprise,Role.ENTERPRISE);
        grant(reviewer,"review");
        var older=restrict(f.student,f.admin,TIME.minusHours(3));
        var newer=restrict(f.otherStudent,f.admin,TIME.minusHours(2));
        restrict(f.hr,f.admin,TIME.minusHours(1));
        var actor=f.login(reviewer,null);
        var first=expect(get(actor,ROUTE+"?page=0&size=1",null),200);
        var second=expect(get(actor,ROUTE+"?page=1&size=1",null),200);
        assertEquals(2,first.get("totalElements").asInt());
        assertEquals(2,second.get("totalElements").asInt());
        assertEquals(List.of(newer),values(first.get("content"),"id"));
        assertEquals(List.of(older),values(second.get("content"),"id"));
    }

    @Test void ER02_plainAdminCannotReadEmergencyReviewQueue() throws Exception {
        var id=restrict(f.student,f.admin,TIME.minusHours(1));
        var ungranted=f.login(f.user(Role.ADMIN,null),null);
        rejection(get(ungranted,ROUTE,null),403,"EMERGENCY_CAPABILITY_REQUIRED");
        rejection(get(ungranted,ROUTE+"/"+id,null),403,"EMERGENCY_CAPABILITY_REQUIRED");
        var reviewer=f.user(Role.ADMIN,null);grant(reviewer,"review");
        assertEquals(id,expect(get(f.login(reviewer,null),ROUTE+"/"+id,null),200).get("id").asString());
    }

    @Test void ER03_applierCannotReviewOwnRestrictionEvenWithGrant() throws Exception {
        var id=restrict(f.student,f.admin,TIME.minusHours(1));
        grant(f.admin,"restrict");grant(f.admin,"review");
        var before=state(id);
        rejection(review(f.login(f.admin,null),id,"CONFIRM_RESTRICTION"),403,"REVIEWER_CONFLICT");
        assertEquals(before,state(id));
        assertEquals(0,f.count("network_decision_events","restriction_id",id));
    }

    @Test void ER04_twoIndependentReviewersCannotBothCommitVersionOne() throws Exception {
        var id=restrict(f.student,f.admin,TIME.minusHours(1));
        var a=f.user(Role.ADMIN,null);var b=f.user(Role.ADMIN,null);
        grant(a,"review");grant(b,"review");
        var first=f.login(a,null);var second=f.login(b,null);
        var results=parallel(()->review(first,id,"CONFIRM_RESTRICTION"),()->review(second,id,"REQUEST_LIFT"));
        assertEquals(List.of(200,409),results.stream().map(HttpResponse::statusCode).sorted().toList());
        rejection(results.stream().filter(x->x.statusCode()==409).findFirst().orElseThrow(),409,"VERSION_CONFLICT");
        assertEquals("ACTIVE",state(id).get("restriction_state"));
        assertEquals(2,((Number)state(id).get("version")).longValue());
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM network_decision_events WHERE restriction_id=? AND event_type='ORG_EMERGENCY_REVIEWED'",Integer.class,id));
    }

    @Test void ER05_reviewAtTheExactDeadlineIsNotOverdue() throws Exception {
        var id=restrict(f.student,f.admin,TIME.minusHours(24));
        var reviewer=f.user(Role.ADMIN,null);grant(reviewer,"review");
        var response=expect(review(f.login(reviewer,null),id,"CONFIRM_RESTRICTION"),200);
        assertEquals("REVIEWED",response.get("reviewState").asString());
        assertEquals("ACTIVE",response.get("restrictionState").asString());
        assertNull(state(id).get("overdue_at"));
        assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM network_decision_events WHERE restriction_id=? AND event_type='ORG_EMERGENCY_OVERDUE'",Integer.class,id));
    }
}
