package vn.utbridora.auth.onboarding;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.modules.cooperation.application.TaxAssessmentEngine;
import vn.utbridora.auth.modules.cooperation.integration.TaxVerificationProperties;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OrganizationCheckWorkerTest {
    @Test void enabledWorkerSchedulesChecksWithoutAnotherWorker() throws InterruptedException {
        var queue = mock(OrganizationCheckQueue.class);
        var claimed = new java.util.concurrent.CountDownLatch(1);
        when(queue.claim()).thenAnswer(call -> { claimed.countDown(); return null; });
        try (var context = new AnnotationConfigApplicationContext()) {
            context.registerBean(OrganizationCheckQueue.class, () -> queue);
            context.registerBean(TaxAssessmentEngine.class, () -> mock(TaxAssessmentEngine.class));
            context.registerBean(TaxVerificationProperties.class, () -> new TaxVerificationProperties("mock", false, null, 60, 30));
            context.registerBean(JdbcTemplate.class, () -> mock(JdbcTemplate.class));
            context.register(OrganizationCheckWorker.class);
            context.refresh();
            assertTrue(claimed.await(5, java.util.concurrent.TimeUnit.SECONDS));
        }
    }

    @Test void blockedLookupQueueDoesNotBlockOtherScheduledTasksOrAccumulateWork() throws Exception {
        var queue=mock(OrganizationCheckQueue.class);var entered=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);
        when(queue.claim()).thenAnswer(i->{entered.countDown();release.await(3,java.util.concurrent.TimeUnit.SECONDS);return null;});
        try(var worker=new OrganizationCheckWorker(queue,mock(TaxAssessmentEngine.class),new TaxVerificationProperties("mock",false,null,60,30),mock(JdbcTemplate.class),true)) {
            assertTimeoutPreemptively(java.time.Duration.ofSeconds(1),worker::tick);assertTrue(entered.await(2,java.util.concurrent.TimeUnit.SECONDS));
            for(int i=0;i<10;i++)worker.tick();verify(queue,times(1)).claim();release.countDown();
        }finally{release.countDown();}
    }
    @Test @SuppressWarnings({"unchecked","rawtypes"}) void operationalPolicyDoesNotCallMockProviderOrAutomaticallyAcceptAuthority() {
        var queue=mock(OrganizationCheckQueue.class);var engine=mock(TaxAssessmentEngine.class);var jdbc=mock(JdbcTemplate.class);
        var worker=new OrganizationCheckWorker(queue,engine,new TaxVerificationProperties("mock",false,null,60,30),jdbc,false);
        var work=new OrganizationCheckQueue.Work(UUID.randomUUID().toString(),UUID.randomUUID().toString(),UUID.randomUUID().toString(),1,UUID.randomUUID().toString(),"ORG-OPERATIONAL-2","{\"identityKey\":{\"namespace\":\"ENTERPRISE_REG_CODE\",\"code\":\"0312282561\"},\"evidence\":[]}");
        worker.process(work);verifyNoInteractions(engine);
        ArgumentCaptor<List<Map<String,Object>>> result=ArgumentCaptor.forClass((Class)List.class);verify(queue).finish(eq(work),result.capture(),isNull(),eq("MOCK"));
        assertTrue(result.getValue().stream().anyMatch(r->r.get("reasonCode").equals("SOURCE_MODE_MISMATCH")&&r.get("outcome").equals("UNAVAILABLE")));
        assertTrue(result.getValue().stream().anyMatch(r->r.get("checkType").equals("REPRESENTATIVE_AUTHORITY")&&r.get("outcome").equals("NEEDS_REVIEW")));
    }
}
