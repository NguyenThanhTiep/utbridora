package vn.utbridora.dataflow.reports;

import java.time.*;import java.util.*;import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.datasource.DataSourceTransactionManager;import org.springframework.test.util.ReflectionTestUtils;
import vn.utbridora.dataflow.confirmation.ConfirmationService;import vn.utbridora.dataflow.ingestion.*;import vn.utbridora.dataflow.security.*;
import static org.junit.jupiter.api.Assertions.*;import static org.mockito.Mockito.*;import static org.mockito.ArgumentMatchers.*;

/** Focused compatibility of the CR004 seam; the full authorized preview is verified over real HTTP separately. */
class ConfirmationCommandSeamTest {
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);final DataSource ds=mock(DataSource.class);final CurrentServiceGrants grants=mock(CurrentServiceGrants.class);final String root=UUID.randomUUID().toString();
    ConfirmationService service(ConfirmationService.CommandReader reader,boolean old){when(jdbc.getDataSource()).thenReturn(ds);return old?new ConfirmationService(jdbc,grants,new DataSourceTransactionManager(ds),new IngestionJson(),Clock.systemUTC(),null):new ConfirmationService(jdbc,grants,new DataSourceTransactionManager(ds),new IngestionJson(),Clock.systemUTC(),null,reader);}
    Object read(ConfirmationService s){return ReflectionTestUtils.invokeMethod(s,"readCommands",(CurrentServiceGrants.VerifiedRequest)null,root);}
    @Test void oldConstructorStillFailsClosedWhenCommandExists(){var s=service(null,true);when(jdbc.queryForObject(anyString(),eq(Long.class),eq(root))).thenReturn(1L);var e=assertThrows(IngestionFailure.class,()->read(s));assertEquals(503,e.status());}
    @Test void noCommandPreservesEmptyResponseWithoutReader(){var s=service(null,true);when(jdbc.queryForObject(anyString(),eq(Long.class),eq(root))).thenReturn(0L);assertEquals(List.of(),read(s));}
    @Test void readerCannotSilentlyHideExistingCommands(){var s=service((r,scope)->List.of(),false);when(grants.permits(null)).thenReturn(true);when(jdbc.queryForObject(anyString(),eq(Long.class),eq(root))).thenReturn(1L);assertThrows(IngestionFailure.class,()->read(s));}
    @Test void currentAuthorityIsRecheckedAfterReader(){var s=service((r,scope)->List.of(Map.of("commandId",UUID.randomUUID())),false);when(grants.permits(null)).thenReturn(true,false);when(jdbc.queryForObject(anyString(),eq(Long.class),eq(root))).thenReturn(1L);assertEquals(404,assertThrows(IngestionFailure.class,()->read(s)).status());}
}
