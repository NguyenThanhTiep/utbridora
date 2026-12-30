package vn.utbridora.auth.operations;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import javax.sql.DataSource;
import java.sql.SQLException;
import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.ScopedLedgerReadAdapter.*;

class ScopedLedgerReadAdapterTest {
    private static final Instant NOW = Instant.parse("2026-12-25T12:00:00Z");
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final DataSourceTransactionManager manager = mock(DataSourceTransactionManager.class);
    private final DataSource source = mock(DataSource.class);
    private final AtomicReference<Binding> binding = new AtomicReference<>(binding());
    private final AtomicInteger calls = new AtomicInteger();
    private final Request request = new Request(id(3), LocalDate.parse("2026-12-21"), id(4));

    @BeforeEach
    @SuppressWarnings({"rawtypes", "unchecked"})
    void setup() {
        when(jdbc.getDataSource()).thenReturn(source);
        when(manager.getDataSource()).thenReturn(source);
        when(manager.getTransaction(any(TransactionDefinition.class))).thenReturn(new SimpleTransactionStatus());
        when(jdbc.queryForObject("SELECT @@transaction_isolation", String.class)).thenReturn("REPEATABLE-READ");
        when(jdbc.queryForObject(contains("SELECT ENGINE"), eq(String.class))).thenReturn("InnoDB");
        when(jdbc.queryForObject("SELECT @@read_only + @@super_read_only", Integer.class)).thenReturn(0);
        when(jdbc.queryForObject("SELECT @@SESSION.innodb_lock_wait_timeout", Integer.class)).thenReturn(50);
        when(jdbc.queryForList(contains("information_schema.STATISTICS"), eq(String.class)))
                .thenReturn(List.of("actor_scope_key", "operation_code", "idempotency_key"));
        when(jdbc.query(contains("FOR UPDATE"), any(RowMapper.class), any(Object[].class))).thenReturn(List.of());
    }

    private ScopedLedgerReadAdapter adapter(CurrentAuthority authority, CanonicalTarget target) {
        return new ScopedLedgerReadAdapter(jdbc, manager, authority, target, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private Binding authorize(Request input) {
        calls.incrementAndGet();
        return binding.get();
    }

    private TargetProof proof(Binding b, TargetState state, UUID effect) {
        return new TargetProof(b.caseId(), b.weekStart(), b.commandId(),
                OperationLedger.payloadHash(b.canonicalPayload()), state, effect);
    }

    @Test void validFencedAbsenceHasScopeBindingAndNoReservationWrite() {
        var result = adapter(this::authorize, (b, effect) -> proof(b, TargetState.NO_EFFECT, null)).read(request);
        assertEquals(Outcome.NOT_COMMITTED, result.outcome());
        assertEquals(7, result.commandVersion());
        assertEquals(NOW, result.observedAt());
        assertEquals(2, calls.get());
        verify(manager).getTransaction(argThat(d -> d.getIsolationLevel() == TransactionDefinition.ISOLATION_REPEATABLE_READ
                && d.getPropagationBehavior() == TransactionDefinition.PROPAGATION_REQUIRES_NEW));
        verify(jdbc, never()).update(anyString(), any(Object[].class));
        verify(jdbc).execute("SET SESSION innodb_lock_wait_timeout=50");
    }

    @Test void denialHappensBeforeAnyLedgerRead() {
        var denied = new OperationFailure(404, "RESOURCE_NOT_FOUND", "hidden", null);
        var reader = adapter(input -> { throw denied; }, (b, effect) -> { fail(); return null; });
        clearInvocations(jdbc);
        assertSame(denied, assertThrows(OperationFailure.class, () -> reader.read(request)));
        verifyNoInteractions(jdbc);
    }

    @Test void mismatchedCaseFromAuthorityIsHidden() {
        var b = binding.get();
        binding.set(new Binding(b.actorId(), b.organizationId(), id(33), b.weekStart(), b.commandId(),
                b.commandVersion(), b.reservedAt(), b.deadline(), b.canonicalPayload()));
        assertEquals(404, assertThrows(OperationFailure.class, () ->
                adapter(this::authorize, (v, effect) -> null).read(request)).status);
        verify(jdbc, never()).queryForObject(anyString(), eq(String.class));
    }

    @Test void missingCanonicalProofNeverMeansNotCommitted() {
        assertEquals(Outcome.UNVERIFIED, adapter(this::authorize, (b, effect) -> null).read(request).outcome());
    }

    @Test void canonicalConflictNeverMeansNotCommitted() {
        assertEquals(Outcome.UNVERIFIED, adapter(this::authorize,
                (b, effect) -> proof(b, TargetState.CONFLICT, null)).read(request).outcome());
    }

    @Test void canonicalProofMustMatchCommandAndPayload() {
        var result = adapter(this::authorize, (b, effect) -> new TargetProof(b.caseId(), b.weekStart(),
                id(99), OperationLedger.payloadHash(b.canonicalPayload()), TargetState.NO_EFFECT, null)).read(request);
        assertEquals(Outcome.UNVERIFIED, result.outcome());
    }

    @Test void expiredCommandCannotAuthorizeRetry() {
        var b = binding.get();
        binding.set(new Binding(b.actorId(), b.organizationId(), b.caseId(), b.weekStart(), b.commandId(),
                7, NOW.minus(Duration.ofHours(25)), NOW.minus(Duration.ofHours(1)), b.canonicalPayload()));
        assertEquals(Outcome.UNVERIFIED, adapter(this::authorize,
                (v, effect) -> proof(v, TargetState.NO_EFFECT, null)).read(request).outcome());
    }

    @Test void readCommittedIsolationCannotProduceAbsenceProof() {
        when(jdbc.queryForObject("SELECT @@transaction_isolation", String.class)).thenReturn("READ-COMMITTED");
        assertEquals("ISOLATION_NOT_VERIFIED", adapter(this::authorize, (b, effect) -> {
            fail(); return null;
        }).read(request).reason());
    }

    @Test void incompleteUniqueIndexFailsClosed() {
        when(jdbc.queryForList(contains("information_schema.STATISTICS"), eq(String.class)))
                .thenReturn(List.of("actor_scope_key", "idempotency_key"));
        assertEquals("INDEX_NOT_VERIFIED", adapter(this::authorize, (b, effect) -> null).read(request).reason());
    }

    @Test
    @SuppressWarnings({"rawtypes", "unchecked"})
    void lockTimeoutIsUnverified() {
        when(jdbc.query(contains("FOR UPDATE"), any(RowMapper.class), any(Object[].class)))
                .thenThrow(new CannotAcquireLockException("synthetic", new SQLException("synthetic", "HY000", 1205)));
        var result = adapter(this::authorize, (b, effect) -> { fail(); return null; }).read(request);
        assertEquals(Outcome.UNVERIFIED, result.outcome());
        assertEquals("LOCK_WAIT_UNVERIFIED", result.reason());
    }

    @Test void revokedAuthorityAfterLockDoesNotDiscloseReceipt() {
        assertThrows(OperationFailure.class, () -> adapter(input -> {
            if (calls.incrementAndGet() == 2) throw new OperationFailure(403, "DENIED", "denied", null);
            return binding.get();
        }, (b, effect) -> { fail(); return null; }).read(request));
    }

    @Test void incompatibleDatasourceIsRejected() {
        when(manager.getDataSource()).thenReturn(mock(DataSource.class));
        assertThrows(IllegalArgumentException.class,
                () -> adapter(this::authorize, (b, effect) -> null));
    }

    @Test void writablePrimaryIsRequired() {
        when(jdbc.queryForObject("SELECT @@read_only + @@super_read_only", Integer.class)).thenReturn(1);
        assertEquals("PRIMARY_ENGINE_NOT_VERIFIED", adapter(this::authorize, (b, effect) -> null).read(request).reason());
    }

    @Test void nonInnoDbStorageCannotProduceFencedProof() {
        when(jdbc.queryForObject(contains("SELECT ENGINE"), eq(String.class))).thenReturn("MyISAM");
        assertEquals(Outcome.UNVERIFIED, adapter(this::authorize, (b, effect) -> null).read(request).outcome());
    }

    @Test void matchingCommittedReceiptIsReturnedWithoutWriter() throws Exception {
        stored("DONE", OperationLedger.payloadHash(binding.get().canonicalPayload()), NOW.plusSeconds(3600));
        var result = adapter(this::authorize, (b, effect) -> proof(b, TargetState.MATCHING_EFFECT, effect)).read(request);
        assertEquals(Outcome.COMMITTED, result.outcome());
        assertEquals(id(9), result.effectRef());
        assertEquals(201, result.responseStatus());
        assertNotNull(result.responseJson());
    }

    @Test void purgedReceiptNeedsCanonicalEffectAndDoesNotReturnExpiredBody() throws Exception {
        stored("DONE", OperationLedger.payloadHash(binding.get().canonicalPayload()), NOW.minusSeconds(1));
        var result = adapter(this::authorize, (b, effect) -> proof(b, TargetState.MATCHING_EFFECT, effect)).read(request);
        assertEquals(Outcome.COMMITTED, result.outcome());
        assertEquals("HISTORICAL_EFFECT_ONLY", result.reason());
        assertNull(result.responseJson());
        assertEquals(Outcome.UNVERIFIED, adapter(this::authorize, (b, effect) -> null).read(request).outcome());
    }

    @Test void storedHashConflictDoesNotDiscloseEffect() throws Exception {
        stored("DONE", "b".repeat(64), NOW.plusSeconds(3600));
        var result = adapter(this::authorize, (b, effect) -> { fail(); return null; }).read(request);
        assertEquals("BINDING_CONFLICT", result.reason());
        assertNull(result.effectRef());
    }

    @Test void storedInProgressCannotBeInterpretedAsCommitted() throws Exception {
        stored("IN_PROGRESS", OperationLedger.payloadHash(binding.get().canonicalPayload()), null);
        assertEquals("IN_PROGRESS", adapter(this::authorize, (b, effect) -> { fail(); return null; }).read(request).reason());
    }

    @Test void canonicalProviderFailureIsUnverified() {
        assertEquals(Outcome.UNVERIFIED, adapter(this::authorize, (b, effect) -> {
            throw new IllegalStateException("synthetic dependency failure");
        }).read(request).outcome());
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    private void stored(String state, String hash, Instant expiry) throws Exception {
        ResultSet row = mock(ResultSet.class);
        when(row.getString(1)).thenReturn(hash);
        when(row.getString(2)).thenReturn(state);
        when(row.getString(3)).thenReturn(id(9).toString());
        when(row.getObject(4)).thenReturn(201);
        when(row.getString(5)).thenReturn("{\"reportId\":\"" + id(9) + "\"}");
        when(row.getTimestamp(6)).thenReturn(expiry == null ? null : Timestamp.from(expiry));
        when(jdbc.query(contains("FOR UPDATE"), any(RowMapper.class), any(Object[].class))).thenAnswer(call -> {
            RowMapper mapper = call.getArgument(1);
            return List.of(mapper.mapRow(row, 0));
        });
    }

    private static Binding binding() {
        return new Binding(id(1), id(2), id(3), LocalDate.parse("2026-12-21"), id(4), 7,
                NOW.minusSeconds(60), NOW.plusSeconds(3600), Map.of("snapshotId", id(5).toString()));
    }

    private static UUID id(int tail) { return new UUID(0, tail); }
}

