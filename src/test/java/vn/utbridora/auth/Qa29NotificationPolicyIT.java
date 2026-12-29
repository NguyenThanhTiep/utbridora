package vn.utbridora.auth;

import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class Qa29NotificationPolicyIT extends Qa01Dec29Fixture {
    String path(String kind, String id) { return "/notification-center/policies/" + kind + "/" + id; }

    HttpResponse<String> update(T3OperationsIT.Browser actor, String path, long version, List<Integer> offsets, int overdue)
            throws Exception {
        return actor.call("POST", path, Map.of("expectedVersion",version,"beforeMinutes",offsets,"overdueMinutes",overdue),
            T3OperationsIT.id(),true);
    }

    @Test void NP01_termWriteNormalizesAndPersists() throws Exception {
        var staff=f.login(f.staff,null);
        var path=path("TERM",f.term);
        var result=expect(update(staff,path,0,List.of(30,120,30,1),0),200);
        assertEquals(List.of("120","30","1"), scalarValues(result.get("beforeMinutes")));
        assertEquals(1,result.get("version").asLong());
        assertFalse(result.get("inherited").asBoolean());
        assertEquals(0,result.get("overdueMinutes").asInt());
        assertEquals(result,expect(get(staff,path,null),200));
        var stored=f.jdbc.queryForObject("SELECT before_minutes_json FROM notification_reminder_policies WHERE scope_key=?",String.class,"TERM:"+f.term);
        assertEquals(result.get("beforeMinutes"),f.json.readTree(stored));
    }

    @Test void NP02_acceptedUpperBoundsPersist() throws Exception {
        var staff=f.login(f.staff,null);
        var path=path("TERM",f.term);
        expect(update(staff,path,0,List.of(30),10),200);
        var after=expect(update(staff,path,1,List.of(10080),10080),200);
        assertEquals(List.of("10080"),scalarValues(after.get("beforeMinutes")));
        assertEquals(10080,after.get("overdueMinutes").asInt());
        assertEquals(2,after.get("version").asInt());
        assertEquals(after,expect(get(staff,path,null),200));
    }

    @Test void NP03_invalidOffsetsLeaveExistingPolicyUntouched() throws Exception {
        var staff=f.login(f.staff,null);
        var path=path("TERM",f.term);
        var before=expect(update(staff,path,0,List.of(30),10),200);
        for(var offsets:List.of(List.of(0),List.of(10081),List.of(1,2,3,4,5,6,7,8,9))){
            rejection(update(staff,path,1,offsets,10),400,"SCHEMA_VALIDATION");
            assertEquals(before,expect(get(staff,path,null),200));
        }
        rejection(update(staff,path,1,List.of(30),10081),400,"SCHEMA_VALIDATION");
        assertEquals(before,expect(get(staff,path,null),200));
    }

    @Test void NP04_concurrentGroupWritesHaveOneWinner() throws Exception {
        var hr=f.login(f.hr,f.hrGrant);
        f.readyCase();
        var group=f.group(hr,f.cohort(hr),List.of(f.placement));
        var grant=f.grant("MENTOR",f.mentor.id,f.hr.id,f.hrGrant,null,group);
        var first=f.login(f.mentor,grant);
        var second=f.login(f.mentor,grant);
        var path=path("GROUP",group);
        var gate=new CountDownLatch(1);
        var ready=new CountDownLatch(2);
        try(var executor=Executors.newFixedThreadPool(2)){
            var a=executor.submit(()->{ready.countDown(); assertTrue(gate.await(10,TimeUnit.SECONDS));return update(first,path,0,List.of(30),10);});
            var b=executor.submit(()->{ready.countDown(); assertTrue(gate.await(10,TimeUnit.SECONDS));return update(second,path,0,List.of(60),20);});
            try{assertTrue(ready.await(10,TimeUnit.SECONDS));}finally{gate.countDown();}
            var responses=List.of(a.get(30,TimeUnit.SECONDS),b.get(30,TimeUnit.SECONDS));
            assertEquals(List.of(200,409),responses.stream().map(HttpResponse::statusCode).sorted().toList());
            var winner=responses.stream().filter(r->r.statusCode()==200).findFirst().orElseThrow();
            rejection(responses.stream().filter(r->r.statusCode()==409).findFirst().orElseThrow(),409,"VERSION_CONFLICT");
            var saved=expect(get(first,path,null),200);
            assertEquals(f.json.readTree(winner.body()),saved);
            assertEquals(1,saved.get("version").asLong());
        }
    }

    @Test void NP05_mentorCannotWriteAnotherGroupPolicy() throws Exception {
        var hr=f.login(f.hr,f.hrGrant);
        f.readyCase();
        var own=f.group(hr,f.cohort(hr),List.of(f.placement));
        var otherPlacement=f.placement(f.otherStudent.id);
        f.activate(otherPlacement);
        f.consume(f.publish(otherPlacement));
        var other=f.group(hr,f.cohort(hr),List.of(otherPlacement));
        var grant=f.grant("MENTOR",f.mentor.id,f.hr.id,f.hrGrant,null,own);
        var mentor=f.login(f.mentor,grant);
        rejection(update(mentor,path("GROUP",other),0,List.of(15),10),404,"RESOURCE_NOT_FOUND");
        assertEquals(0,f.count("notification_reminder_policies","scope_key","GROUP:"+other));
    }

    private static List<String> scalarValues(tools.jackson.databind.JsonNode nodes) {
        var values = new java.util.ArrayList<String>();
        for(var node:nodes) values.add(node.asString());
        return values;
    }
}
