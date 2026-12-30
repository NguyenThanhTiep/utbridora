package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import vn.utbridora.dataflow.security.CurrentServiceGrants;
import vn.utbridora.dataflow.security.ServiceOperation;
import vn.utbridora.dataflow.security.ServiceSecurityProperties;

import java.sql.ResultSet;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class IngestionAuthorityTest {
    private static final Instant NOW = Instant.parse("2026-12-26T02:00:00Z");
    private static final UUID SCOPE = UUID.randomUUID(), CONNECTION = UUID.randomUUID();
    private static final String VERIFIER = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4).encode("synthetic-test-only");
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ResultSet row = mock(ResultSet.class);
    private final OpaqueGrantBindings bindings = new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding("opaque-alias", "ingest", "key1", true)));

    @BeforeEach void setup() throws Exception {
        when(row.getString("scope_key")).thenReturn(SCOPE.toString());
        when(row.getString("id")).thenReturn(CONNECTION.toString());
        for (String name : List.of("subject_ref", "case_ref", "term_ref", "school_ref", "enterprise_ref")) when(row.getString(name)).thenReturn(UUID.randomUUID().toString());
        when(row.getString("credential_ref")).thenReturn("opaque-alias");
        when(row.getString("kind")).thenReturn("JOURNAL"); when(row.getString("schema_version")).thenReturn("1");
        when(row.getString("rule_version")).thenReturn("r1"); when(row.getLong("root_version")).thenReturn(1L);
        when(row.getLong("mapping_version")).thenReturn(1L);
        when(row.getObject("week_start", LocalDate.class)).thenReturn(LocalDate.parse("2026-12-21"));
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<JdbcIngestionAuthority.Connection>>any(), eq(CONNECTION.toString())))
                .thenAnswer(call -> List.of(((RowMapper<?>) call.getArgument(1)).mapRow(row, 0)));
    }

    @Test void explicitAliasRequiresMatchingClientAndCredential() {
        assertTrue(authority(true, true, NOW.plusSeconds(60), bindings).permits(request("ingest", "key1")));
        assertFalse(authority(true, true, NOW.plusSeconds(60), bindings).permits(request("other", "key1")));
        assertFalse(authority(true, true, NOW.plusSeconds(60), bindings).permits(request("ingest", "other")));
    }
    @Test void aliasIsNotInterpretedAsCredentialIdOrTuple() throws Exception {
        when(row.getString("credential_ref")).thenReturn("key1");
        assertFalse(authority(true, true, NOW.plusSeconds(60), bindings).permits(request("ingest", "key1")));
        when(row.getString("credential_ref")).thenReturn("ingest:key1");
        assertFalse(authority(true, true, NOW.plusSeconds(60), bindings).permits(request("ingest", "key1")));
    }
    @Test void absentDisabledAndMismatchedBindingFailClosed() {
        assertFalse(authority(true, true, NOW.plusSeconds(60), new OpaqueGrantBindings(null)).permits(request("ingest", "key1")));
        var off = new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding("opaque-alias", "ingest", "key1", false)));
        assertFalse(authority(true, true, NOW.plusSeconds(60), off).permits(request("ingest", "key1")));
        var mismatch = new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding("opaque-alias", "other", "key1", true)));
        assertFalse(authority(true, true, NOW.plusSeconds(60), mismatch).permits(request("ingest", "key1")));
    }
    @Test void expiredDisabledClientAndDisabledCredentialDenyBeforeSql() {
        clearInvocations(jdbc);
        assertFalse(authority(false, true, NOW.plusSeconds(60), bindings).permits(request("ingest", "key1")));
        assertFalse(authority(true, false, NOW.plusSeconds(60), bindings).permits(request("ingest", "key1")));
        assertFalse(authority(true, true, NOW, bindings).permits(request("ingest", "key1")));
        verifyNoInteractions(jdbc);
    }
    @Test void gatewayAndUnconfiguredConnectionDenyBeforeSql() {
        var gateway = new CurrentServiceGrants.VerifiedRequest("ingest", "key1",
                new ServiceOperation.Target(ServiceOperation.WORK_PREVIEW, null),
                new CurrentServiceGrants.GatewayScope(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), NOW, null), UUID.randomUUID());
        var other = new CurrentServiceGrants.VerifiedRequest("ingest", "key1", new ServiceOperation.Target(ServiceOperation.RAW_PREPARE, null),
                new CurrentServiceGrants.ConnectionScope(UUID.randomUUID()), UUID.randomUUID());
        assertFalse(authority(true, true, NOW.plusSeconds(60), bindings).permits(gateway));
        assertFalse(authority(true, true, NOW.plusSeconds(60), bindings).permits(other));
        verifyNoInteractions(jdbc);
    }
    @Test void providerFailureOrNoCurrentRowsNeverFallsBack() {
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<JdbcIngestionAuthority.Connection>>any(), eq(CONNECTION.toString())))
                .thenReturn(List.of()).thenThrow(new IllegalStateException("synthetic provider failure"));
        var authority = authority(true, true, NOW.plusSeconds(60), bindings);
        assertFalse(authority.permits(request("ingest", "key1")));
        assertThrows(IllegalStateException.class,()->authority.permits(request("ingest", "key1")));
    }
    @Test void lockCannotBeTakenOutsideOwningTransaction() {
        assertThrows(IllegalStateException.class, () -> authority(true, true, NOW.plusSeconds(60), bindings).lockRoot(request("ingest", "key1")));
    }
    @Test void duplicateAliasesAndUnsafeConfigurationAreRejected() {
        var binding = new OpaqueGrantBindings.Binding("x", "ingest", "key1", true);
        assertThrows(IllegalArgumentException.class, () -> new OpaqueGrantBindings(List.of(binding, binding)));
        assertThrows(IllegalArgumentException.class, () -> new OpaqueGrantBindings.Binding("../x", "ingest", "key1", true));
    }

    private JdbcIngestionAuthority authority(boolean clientOn, boolean keyOn, Instant expiry, OpaqueGrantBindings map) {
        var properties = new ServiceSecurityProperties(Duration.ofSeconds(30), Duration.ofSeconds(5), List.of(
                new ServiceSecurityProperties.Client("ingest", ServiceOperation.PrincipalKind.NIFI, clientOn,
                        Set.of(ServiceOperation.RAW_PREPARE, ServiceOperation.INGEST_CHUNK), Set.of(), Set.of(CONNECTION),
                        List.of(new ServiceSecurityProperties.Credential("key1", keyOn, expiry, VERIFIER)))));
        return new JdbcIngestionAuthority(jdbc, properties, map, Clock.fixed(NOW, ZoneOffset.UTC));
    }
    private static CurrentServiceGrants.VerifiedRequest request(String client, String credential) {
        return new CurrentServiceGrants.VerifiedRequest(client, credential, new ServiceOperation.Target(ServiceOperation.RAW_PREPARE, null),
                new CurrentServiceGrants.ConnectionScope(CONNECTION), UUID.randomUUID());
    }
}
