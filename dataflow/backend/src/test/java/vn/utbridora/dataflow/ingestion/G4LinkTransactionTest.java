package vn.utbridora.dataflow.ingestion;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.dataflow.security.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class G4LinkTransactionTest {
    @Test void automaticLinkJoinsOuterChunkTransactionInsteadOfOpeningSecondConnection()throws Exception{
        var ds=mock(javax.sql.DataSource.class);var connection=mock(java.sql.Connection.class);when(ds.getConnection()).thenReturn(connection);when(connection.getAutoCommit()).thenReturn(true);
        var jdbc=mock(JdbcTemplate.class);when(jdbc.getDataSource()).thenReturn(ds);var authority=mock(JdbcIngestionAuthority.class);var c=QualityServiceTest.connection("TASK");
        var request=new CurrentServiceGrants.VerifiedRequest("test","key",new ServiceOperation.Target(ServiceOperation.INGEST_CHUNK,null),new CurrentServiceGrants.ConnectionScope(c.id()),UUID.randomUUID());
        when(authority.lockRoot(request,true)).thenReturn(c);when(jdbc.queryForList(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.eq(String.class),org.mockito.ArgumentMatchers.eq(c.scopeId().toString()))).thenReturn(List.of());
        var manager=new JdbcTransactionManager(ds);var service=new ExactWorkLinkService(jdbc,authority,manager);
        Integer actual=new TransactionTemplate(manager).execute(status->service.linkCurrent(request));assertEquals(0,actual.intValue());verify(ds,times(1)).getConnection();
    }
}
