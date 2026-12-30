package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.Instant;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class G4AAuditRepositoryTest {
    @Test void rowScopeFailureIsFailedAuditNotSuccessfulGrant() {
        var jdbc=mock(JdbcTemplate.class);var repo=new IngestionRepository(jdbc,new IngestionJson());
        repo.audit(QualityServiceTest.connection("JOURNAL"),"service",UUID.randomUUID(),UUID.randomUUID(),"SCOPE_VALIDATION_FAILED","CHUNK_0",Instant.EPOCH);
        assertOutcome(jdbc,"FAILED");
    }
    @Test void validationCompletedIsAnAuditOfCompletionEvenWithInvalidRows() {
        var jdbc=mock(JdbcTemplate.class);var repo=new IngestionRepository(jdbc,new IngestionJson());
        repo.audit(QualityServiceTest.connection("JOURNAL"),"service",UUID.randomUUID(),UUID.randomUUID(),"VALIDATION_COMPLETED","CHUNK_0",Instant.EPOCH);
        assertOutcome(jdbc,"SUCCESS");
    }
    private static void assertOutcome(JdbcTemplate jdbc,String expected) {
        verify(jdbc).update(anyString(),any(Object[].class));
        var invocations=mockingDetails(jdbc).getInvocations().stream().filter(i->i.getMethod().getName().equals("update")).toList();
        assertEquals(1,invocations.size());
        Object[] raw=invocations.getFirst().getRawArguments();
        Object[] values=(Object[])raw[1];assertEquals(10,values.length);assertEquals(expected,values[9]);
        assertEquals(10,raw[0].toString().chars().filter(c->c=='?').count());
    }
}
