package vn.utbridora.auth;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.springframework.test.context.TestPropertySource;
import static org.junit.jupiter.api.Assertions.assertTrue;

@TestPropertySource(properties={
    "app.freelance.enabled=true", "app.freelance.worker-enabled=false",
    "app.workspace-mail.worker-enabled=false", "app.screening.enabled=true",
    "app.onboarding.import-worker-enabled=false", "app.onboarding.check-worker-enabled=false"
})
abstract class Qa30Fixture extends Qa01Dec29Fixture {
    static String id() { return T3OperationsIT.id(); }

    String cooperation() {
        String id=id();
        f.jdbc.update("""
            INSERT INTO cooperations(id,demand_id,school_org_id,enterprise_org_id,term_id,state,submission_no,version,created_at)
            SELECT ?,demand_id,school_org_id,enterprise_org_id,term_id,'APPROVED',1,1,UTC_TIMESTAMP(6) FROM placements WHERE id=?
            """,id,f.placement);
        return id;
    }

    static <T> List<T> parallel(Callable<T> a, Callable<T> b) throws Exception {
        var ready=new CountDownLatch(2);
        var start=new CountDownLatch(1);
        try(var executor=Executors.newFixedThreadPool(2)) {
            var first=executor.submit(()->{ready.countDown();assertTrue(start.await(10,TimeUnit.SECONDS));return a.call();});
            var second=executor.submit(()->{ready.countDown();assertTrue(start.await(10,TimeUnit.SECONDS));return b.call();});
            try {assertTrue(ready.await(10,TimeUnit.SECONDS));} finally {start.countDown();}
            return List.of(first.get(35,TimeUnit.SECONDS),second.get(35,TimeUnit.SECONDS));
        }
    }
}
