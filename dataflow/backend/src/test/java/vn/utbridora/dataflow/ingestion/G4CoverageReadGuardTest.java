package vn.utbridora.dataflow.ingestion;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.security.*;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class G4CoverageReadGuardTest {
    CurrentServiceGrants.VerifiedRequest request(LocalDate week){return new CurrentServiceGrants.VerifiedRequest("test","key",new ServiceOperation.Target(ServiceOperation.WORK_PREVIEW,null),new CurrentServiceGrants.GatewayScope(UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),Instant.EPOCH,week),UUID.randomUUID());}
    @Test void deniedGrantStopsBeforeAnyDatabaseConnection(){var ds=mock(javax.sql.DataSource.class);var jdbc=mock(JdbcTemplate.class);var service=new G4CoverageReadService(jdbc,r->false,new JdbcTransactionManager(ds));assertEquals(404,assertThrows(IngestionFailure.class,()->service.read(request(LocalDate.parse("2026-12-21")))).status());verifyNoInteractions(ds,jdbc);}
    @Test void unavailableGrantIs503WithoutDatabaseOrMetadata(){var ds=mock(javax.sql.DataSource.class);var jdbc=mock(JdbcTemplate.class);var service=new G4CoverageReadService(jdbc,r->{throw new IllegalStateException("synthetic-only");},new JdbcTransactionManager(ds));assertEquals(503,assertThrows(IngestionFailure.class,()->service.read(request(LocalDate.parse("2026-12-21")))).status());verifyNoInteractions(ds,jdbc);}
    @Test void nonMondayContextNeverBecomesAuthority(){var ds=mock(javax.sql.DataSource.class);var jdbc=mock(JdbcTemplate.class);var service=new G4CoverageReadService(jdbc,r->{fail("authority not reached");return false;},new JdbcTransactionManager(ds));assertEquals(400,assertThrows(IngestionFailure.class,()->service.read(request(LocalDate.parse("2026-12-22")))).status());verifyNoInteractions(ds,jdbc);}
}
