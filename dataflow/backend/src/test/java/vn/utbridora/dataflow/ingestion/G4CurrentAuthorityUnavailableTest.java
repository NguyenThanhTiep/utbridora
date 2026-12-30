package vn.utbridora.dataflow.ingestion;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.*;
import org.springframework.dao.DataAccessResourceFailureException;
import vn.utbridora.dataflow.security.*;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
class G4CurrentAuthorityUnavailableTest {
    @Test void failedCurrentAuthorityQueryMustNotBecomePermissionDenial(){
        var jdbc=mock(JdbcTemplate.class);var id=UUID.randomUUID();var now=Instant.parse("2026-12-29T00:00:00Z");
        when(jdbc.query(anyString(),org.mockito.ArgumentMatchers.<RowMapper<JdbcIngestionAuthority.Connection>>any(),eq(id.toString()))).thenThrow(new DataAccessResourceFailureException("synthetic dependency unavailable"));
        var properties=new ServiceSecurityProperties(Duration.ofSeconds(30),Duration.ofSeconds(5),List.of(new ServiceSecurityProperties.Client("test",ServiceOperation.PrincipalKind.NIFI,true,Set.of(ServiceOperation.INGEST_CHUNK),Set.of(),Set.of(id),List.of(new ServiceSecurityProperties.Credential("key",true,now.plusSeconds(60),"$2a$04$"+"a".repeat(53))))));
        var authority=new JdbcIngestionAuthority(jdbc,properties,new OpaqueGrantBindings(List.of()),Clock.fixed(now,ZoneOffset.UTC));
        var request=new CurrentServiceGrants.VerifiedRequest("test","key",new ServiceOperation.Target(ServiceOperation.INGEST_CHUNK,null),new CurrentServiceGrants.ConnectionScope(id),UUID.randomUUID());
        assertThrows(DataAccessResourceFailureException.class,()->authority.permits(request));
    }
}
