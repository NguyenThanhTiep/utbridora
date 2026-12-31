package vn.utbridora.auth.dataflow;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;
import vn.utbridora.dataflow.ingestion.IngestionFailure;
import vn.utbridora.dataflow.security.G4ServiceBoundaryHarness;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class G4ResumeIsolationTest {
    @Test void nativeFixtureNeverSchedulesSchemaWideExpiredSessionDeletion()throws Exception{
        var jdbc=mock(JdbcTemplate.class);var repository=new G4FinalNativeContext.Graph().sessionRepository(jdbc,new JpaTransactionManager());
        try{repository.afterPropertiesSet();assertEquals("-",ReflectionTestUtils.getField(repository,"cleanupCron"));assertNull(ReflectionTestUtils.getField(repository,"taskScheduler"));verifyNoInteractions(jdbc);}finally{repository.destroy();}
    }
    @Test void deniedFilterRetains403AndNeverInventsSuccessfulProjection(){var e=assertThrows(IngestionFailure.class,()->G4FinalNativeDataflowMySqlIT.requireProjection(new G4ServiceBoundaryHarness.Outcome<>(403,null,"{\"error\":{\"code\":\"DF_PERMISSION_DENIED\"}}")));assertEquals(403,e.status());assertEquals("DF_PERMISSION_DENIED",e.code());}
    @Test void unavailableFilterRetains503AndNeverInventsSuccessfulProjection(){var e=assertThrows(IngestionFailure.class,()->G4FinalNativeDataflowMySqlIT.requireProjection(new G4ServiceBoundaryHarness.Outcome<>(503,null,"{\"error\":{\"code\":\"DF_DEPENDENCY_UNAVAILABLE\"}}")));assertEquals(503,e.status());assertEquals("DF_DEPENDENCY_UNAVAILABLE",e.code());}
}
