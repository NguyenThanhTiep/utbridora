package vn.utbridora.dataflow.reports;

import java.time.*;import java.util.*;import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.dataflow.ingestion.*;import vn.utbridora.dataflow.security.*;
import static org.junit.jupiter.api.Assertions.*;import static org.mockito.Mockito.*;import static org.mockito.ArgumentMatchers.*;

class ReportSyncCommandReaderTest {
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);final DataSource ds=mock(DataSource.class);final CurrentServiceGrants grants=mock(CurrentServiceGrants.class);
    final String root=UUID.randomUUID().toString();final CurrentServiceGrants.VerifiedRequest request=new CurrentServiceGrants.VerifiedRequest("g6","key",new ServiceOperation.Target(ServiceOperation.WORK_PREVIEW,null),new CurrentServiceGrants.GatewayScope(UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),Instant.now(),LocalDate.of(2026,12,21)),UUID.randomUUID());
    ReportSyncService service(){when(jdbc.getDataSource()).thenReturn(ds);return new ReportSyncService(jdbc,new DataSourceTransactionManager(ds),(r,w)->false,grants,new IngestionJson(),Clock.systemUTC());}
    @AfterEach void cleanup(){TransactionSynchronizationManager.clear();}
    void readTx(){TransactionSynchronizationManager.setActualTransactionActive(true);TransactionSynchronizationManager.setCurrentTransactionReadOnly(true);}
    @Test void noTransactionOrWriteTransactionCannotUseSeam(){var s=service();clearInvocations(jdbc);assertThrows(IngestionFailure.class,()->s.commands(request,root));TransactionSynchronizationManager.setActualTransactionActive(true);assertThrows(IngestionFailure.class,()->s.commands(request,root));verifyNoInteractions(jdbc);}
    @Test void revokedBeforeReadDoesNotQueryRoot(){var s=service();clearInvocations(jdbc);readTx();when(grants.permits(request)).thenReturn(false);assertEquals(404,assertThrows(IngestionFailure.class,()->s.commands(request,root)).status());verifyNoInteractions(jdbc);}
    @Test void differentRootCannotReturnCommands(){var s=service();readTx();when(grants.permits(request)).thenReturn(true);when(jdbc.queryForList(anyString(),eq(String.class),any(Object[].class))).thenReturn(List.of(UUID.randomUUID().toString()));assertEquals(404,assertThrows(IngestionFailure.class,()->s.commands(request,root)).status());verify(jdbc,never()).queryForList(contains("report_sync"),any(Object[].class));}
    @Test void revocationAfterReadDoesNotReturnCachedCommands(){var s=service();readTx();when(grants.permits(request)).thenReturn(true,false);when(jdbc.queryForList(anyString(),eq(String.class),any(Object[].class))).thenReturn(List.of(root));when(jdbc.queryForList(contains("report_sync"),any(Object[].class))).thenReturn(List.of());assertEquals(404,assertThrows(IngestionFailure.class,()->s.commands(request,root)).status());}
    @Test void currentRootReadRemainsReadOnly(){var s=service();readTx();when(grants.permits(request)).thenReturn(true);when(jdbc.queryForList(anyString(),eq(String.class),any(Object[].class))).thenReturn(List.of(root));when(jdbc.queryForList(contains("report_sync"),any(Object[].class))).thenReturn(List.of());assertTrue(s.commands(request,root).isEmpty());verify(jdbc,never()).update(anyString(),any(Object[].class));assertTrue(TransactionSynchronizationManager.isCurrentTransactionReadOnly());}
}
