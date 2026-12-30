package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class SourceIdentityServiceTest {
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final SourceIdentityService service=new SourceIdentityService(jdbc);
    final JdbcIngestionAuthority.Connection connection=QualityServiceTest.connection("TASK");
    @AfterEach void clear(){TransactionSynchronizationManager.setActualTransactionActive(false);}
    @Test void noTransactionFailsClosedWithoutQuery(){assertThrows(IngestionFailure.class,()->service.resolve(connection,"ALIAS"));verifyNoInteractions(jdbc);}
    void rows(List<Map<String,Object>> rows){TransactionSynchronizationManager.setActualTransactionActive(true);when(jdbc.queryForList(anyString(),any(Object[].class))).thenReturn(rows);}
    Map<String,Object> mapping(UUID subject){return Map.of("subject_ref",subject.toString(),"mapping_version",1L);}
    @Test void scopedParameterizedCurrentReadAndCaseExact(){rows(List.of(mapping(connection.subject())));assertEquals(SourceIdentityService.Outcome.MATCH,service.resolve(connection,"Case-Exact"));verify(jdbc).queryForList(argThat(sql->sql.contains("scope_key=? AND connection_id=? AND active_alias_key=?")&&sql.contains("state='ACTIVE'")&&sql.contains("retired_at IS NULL")&&sql.contains("mapping_version>=1")&&sql.contains("FOR SHARE")&&!sql.contains("Case-Exact")),eq(connection.scopeId().toString()),eq(connection.id().toString()),eq("Case-Exact"));}
    @Test void absenceDoesNotSearchOtherStudentsOrConnections(){rows(List.of());assertEquals(SourceIdentityService.Outcome.UNKNOWN,service.resolve(connection,"SAME-NAME-SAME-EMAIL"));verify(jdbc,times(1)).queryForList(anyString(),any(Object[].class));}
    @Test void readFailureIsUnavailableAndSanitized(){TransactionSynchronizationManager.setActualTransactionActive(true);when(jdbc.queryForList(anyString(),any(Object[].class))).thenThrow(new DataAccessResourceFailureException("CANARY-PRIVATE-SQL"));var failure=assertThrows(IngestionFailure.class,()->service.resolve(connection,"CANARY-ALIAS"));assertEquals(503,failure.status());assertFalse(failure.toString().contains("CANARY"));}
    @Test void ambiguousRetiredOrOldVersionCannotMatch(){rows(List.of(mapping(connection.subject()),mapping(connection.subject())));assertEquals(SourceIdentityService.Outcome.UNVERIFIABLE,service.resolve(connection,"A"));rows(List.of(Map.of("subject_ref",connection.subject().toString(),"mapping_version",0L)));assertEquals(SourceIdentityService.Outcome.UNVERIFIABLE,service.resolve(connection,"A"));}
    @Test void rowContradictingConnectionSubjectFkIsUnverifiableNotAnAttestation(){rows(List.of(mapping(UUID.randomUUID())));assertEquals(SourceIdentityService.Outcome.UNVERIFIABLE,service.resolve(connection,"A"));}
    @Test void noLookupCacheSurvivesRevocation(){rows(List.of(mapping(connection.subject())));assertEquals(SourceIdentityService.Outcome.MATCH,service.resolve(connection,"A"));rows(List.of());assertEquals(SourceIdentityService.Outcome.UNKNOWN,service.resolve(connection,"A"));}
}
