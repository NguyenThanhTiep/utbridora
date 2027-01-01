package vn.utbridora.auth.operations;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Internal recovery read, never a writer or a public ledger endpoint.
 * Authority and canonical proof ports have no permissive default or automatic registration.
 */
public final class ScopedLedgerReadAdapter {
    private static final String OPERATION = "DF_DRAFT_HANDOFF";
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final List<String> KEY = List.of("actor_scope_key", "operation_code", "idempotency_key");
    private final JdbcTemplate jdbc;
    private final TransactionTemplate reads;
    private final CurrentAuthority authority;
    private final CanonicalTarget canonical;
    private final Clock clock;

    public record Request(UUID caseId, LocalDate weekStart, UUID commandId) {
        public Request {
            Objects.requireNonNull(caseId);
            Objects.requireNonNull(weekStart);
            Objects.requireNonNull(commandId);
            if (weekStart.getDayOfWeek().getValue() != 1) throw new IllegalArgumentException("Expected business week");
        }
    }

    /** All fields are resolved by the trusted authority/command binding port, never request headers. */
    public record Binding(UUID actorId, UUID organizationId, UUID caseId, LocalDate weekStart,
                          UUID commandId, long commandVersion, Instant reservedAt, Instant deadline,
                          Object canonicalPayload) {
        public Binding {
            Objects.requireNonNull(actorId);
            Objects.requireNonNull(organizationId);
            Objects.requireNonNull(caseId);
            Objects.requireNonNull(weekStart);
            Objects.requireNonNull(commandId);
            Objects.requireNonNull(reservedAt);
            Objects.requireNonNull(deadline);
            Objects.requireNonNull(canonicalPayload);
            if (commandVersion < 1 || !deadline.isAfter(reservedAt)
                    || deadline.isAfter(reservedAt.plus(Duration.ofHours(24)))) {
                throw new IllegalArgumentException("Invalid server command window");
            }
        }
    }

    @FunctionalInterface
    public interface CurrentAuthority {
        Binding requireCurrent(Request request);
    }

    public enum TargetState { NO_EFFECT, MATCHING_EFFECT, CONFLICT, UNKNOWN }

    /**
     * The port reads canonical target/case-week and historical binding in the same local transaction.
     * A missing or inconsistent port result cannot authorize retry.
     */
    public record TargetProof(UUID caseId, LocalDate weekStart, UUID commandId, String bindingHash,
                              TargetState state, UUID effectRef) {}

    @FunctionalInterface
    public interface CanonicalTarget {
        TargetProof read(Binding binding, UUID recordedEffectRef);
    }

    public enum Outcome { COMMITTED, NOT_COMMITTED, UNVERIFIED }

    public record Result(Outcome outcome, UUID commandId, long commandVersion, String bindingHash,
                         Instant observedAt, Instant deadline, UUID effectRef, Integer responseStatus,
                         String responseJson, String reason) {}

    private record Stored(String hash, String state, String effectRef, Integer status,
                          String response, Instant responseExpiresAt) {}

    public ScopedLedgerReadAdapter(JdbcTemplate jdbc, DataSourceTransactionManager transactions,
                                   CurrentAuthority authority, CanonicalTarget canonical, Clock clock) {
        this(jdbc, transactions.getDataSource(), transactions, authority, canonical, clock);
    }

    /** CR-G6-001: same fence algorithm on the native JPA/JDBC transaction manager. */
    public ScopedLedgerReadAdapter(JdbcTemplate jdbc, org.springframework.orm.jpa.JpaTransactionManager transactions,
                                   CurrentAuthority authority, CanonicalTarget canonical, Clock clock) {
        this(jdbc, transactions.getDataSource(), transactions, authority, canonical, clock);
    }

    private ScopedLedgerReadAdapter(JdbcTemplate jdbc, javax.sql.DataSource dataSource,
                                    org.springframework.transaction.PlatformTransactionManager transactions,
                                    CurrentAuthority authority, CanonicalTarget canonical, Clock clock) {
        this.jdbc = Objects.requireNonNull(jdbc);
        if (jdbc.getDataSource() == null || jdbc.getDataSource() != dataSource) {
            throw new IllegalArgumentException("Recovery read must use the native transaction datasource");
        }
        this.authority = Objects.requireNonNull(authority);
        this.canonical = Objects.requireNonNull(canonical);
        this.clock = Objects.requireNonNull(clock);
        this.reads = new TransactionTemplate(transactions);
        reads.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        reads.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        reads.setTimeout(10);
    }

    public Result read(Request request) {
        Objects.requireNonNull(request);
        try {
            return Objects.requireNonNull(reads.execute(status -> readLocked(request)));
        } catch (OperationFailure denied) {
            throw denied;
        } catch (DataAccessException unavailable) {
            return new Result(Outcome.UNVERIFIED, request.commandId(), 0, null,
                    clock.instant(), null, null, null, null, databaseReason(unavailable));
        } catch (RuntimeException unavailable) {
            return new Result(Outcome.UNVERIFIED, request.commandId(), 0, null,
                    clock.instant(), null, null, null, null, "DEPENDENCY_UNVERIFIED");
        }
    }

    private Result readLocked(Request request) {
        Binding binding = Objects.requireNonNull(authority.requireCurrent(request));
        if (!request.caseId().equals(binding.caseId()) || !request.weekStart().equals(binding.weekStart())
                || !request.commandId().equals(binding.commandId())) {
            throw new OperationFailure(404, "RESOURCE_NOT_FOUND", "Recovery scope is unavailable.", null);
        }
        var command = new OperationLedger.Command(binding.actorId().toString(), binding.organizationId().toString(),
                OPERATION, binding.commandId().toString(), binding.canonicalPayload(), 200);
        String hash = OperationLedger.payloadHash(binding.canonicalPayload());
        String engine = jdbc.queryForObject("""
                SELECT ENGINE FROM information_schema.TABLES
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='operation_records'
                """, String.class);
        Integer readOnly = jdbc.queryForObject("SELECT @@read_only + @@super_read_only", Integer.class);
        if (!"InnoDB".equalsIgnoreCase(engine) || !Objects.equals(readOnly, 0)) {
            return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "PRIMARY_ENGINE_NOT_VERIFIED");
        }
        if (!"REPEATABLE-READ".equals(jdbc.queryForObject("SELECT @@transaction_isolation", String.class))) {
            return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "ISOLATION_NOT_VERIFIED");
        }
        var columns = jdbc.queryForList("""
                SELECT COLUMN_NAME FROM information_schema.STATISTICS
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='operation_records'
                  AND INDEX_NAME='uk_operation_scope' AND NON_UNIQUE=0
                ORDER BY SEQ_IN_INDEX
                """, String.class);
        if (!KEY.equals(columns)) return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "INDEX_NOT_VERIFIED");
        Integer oldWait = jdbc.queryForObject("SELECT @@SESSION.innodb_lock_wait_timeout", Integer.class);
        if (oldWait == null || oldWait < 1 || oldWait > 1073741824) {
            return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "LOCK_BUDGET_NOT_VERIFIED");
        }
        jdbc.execute("SET SESSION innodb_lock_wait_timeout=5");
        try {
            List<Stored> rows = jdbc.query("""
                    SELECT payload_hash,state,effect_ref,response_status,response_json,response_expires_at
                    FROM operation_records FORCE INDEX (uk_operation_scope)
                    WHERE actor_scope_key=? AND operation_code=? AND idempotency_key=? FOR UPDATE
                    """, (row, index) -> new Stored(row.getString(1), row.getString(2), row.getString(3),
                    (Integer) row.getObject(4), row.getString(5),
                    row.getTimestamp(6) == null ? null : row.getTimestamp(6).toInstant()),
                    command.scope(), OPERATION, command.key());
            if (rows.size() > 1) return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "NON_UNIQUE_RESULT");
            Binding current = Objects.requireNonNull(authority.requireCurrent(request));
            if (!binding.equals(current)) {
                throw new OperationFailure(404, "RESOURCE_NOT_FOUND", "Recovery binding changed.", null);
            }
            Instant now = clock.instant();
            boolean activeWindow = !now.isBefore(binding.reservedAt()) && now.isBefore(binding.deadline());
            if (rows.isEmpty()) {
                TargetProof proof = canonical.read(binding, null);
                if (activeWindow && clock.instant().isBefore(binding.deadline())
                        && matches(binding, hash, proof) && proof.state() == TargetState.NO_EFFECT
                        && proof.effectRef() == null) {
                    return result(binding, hash, Outcome.NOT_COMMITTED, null, null, null, "FENCED_POINT_IN_TIME_ABSENCE");
                }
                return result(binding, hash, Outcome.UNVERIFIED, null, null, null,
                        activeWindow ? "CANONICAL_ABSENCE_NOT_VERIFIED" : "COMMAND_WINDOW_EXPIRED");
            }
            Stored row = rows.getFirst();
            if (!hash.equals(row.hash())) return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "BINDING_CONFLICT");
            if (!"DONE".equals(row.state())) return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "IN_PROGRESS");
            UUID effect;
            try {
                effect = UUID.fromString(row.effectRef());
            } catch (RuntimeException invalid) {
                return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "EFFECT_REFERENCE_UNVERIFIED");
            }
            TargetProof proof = canonical.read(binding, effect);
            if (!matches(binding, hash, proof) || proof.state() != TargetState.MATCHING_EFFECT
                    || !effect.equals(proof.effectRef())) {
                return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "CANONICAL_EFFECT_UNVERIFIED");
            }
            if (!activeWindow || !clock.instant().isBefore(binding.deadline())
                    || row.responseExpiresAt() == null || !clock.instant().isBefore(row.responseExpiresAt())
                    || row.response() == null) {
                return result(binding, hash, Outcome.COMMITTED, effect, null, null, "HISTORICAL_EFFECT_ONLY");
            }
            if (row.status() == null || row.status() < 200 || row.status() > 299) {
                return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "RECEIPT_STATUS_UNVERIFIED");
            }
            try {
                if (!JSON.readTree(row.response()).isObject()) {
                    return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "RECEIPT_SHAPE_UNVERIFIED");
                }
            } catch (RuntimeException malformed) {
                return result(binding, hash, Outcome.UNVERIFIED, null, null, null, "RECEIPT_SHAPE_UNVERIFIED");
            }
            return result(binding, hash, Outcome.COMMITTED, effect, row.status(), row.response(), "VERIFIED_RECEIPT");
        } finally {
            jdbc.execute("SET SESSION innodb_lock_wait_timeout=" + oldWait);
        }
    }

    private static boolean matches(Binding b, String hash, TargetProof p) {
        return p != null && b.caseId().equals(p.caseId()) && b.weekStart().equals(p.weekStart())
                && b.commandId().equals(p.commandId()) && hash.equals(p.bindingHash()) && p.state() != null;
    }

    private Result result(Binding b, String hash, Outcome outcome, UUID effect, Integer status, String body, String reason) {
        Instant observedAt = clock.instant();
        if (outcome == Outcome.NOT_COMMITTED && (observedAt.isBefore(b.reservedAt()) || !observedAt.isBefore(b.deadline()))) {
            outcome = Outcome.UNVERIFIED;
            reason = "COMMAND_WINDOW_EXPIRED";
        }
        return new Result(outcome, b.commandId(), b.commandVersion(), hash, observedAt,
                b.deadline(), effect, status, body, reason);
    }

    private static String databaseReason(DataAccessException failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql) {
                if (sql.getErrorCode() == 1205) return "LOCK_WAIT_UNVERIFIED";
                if (sql.getErrorCode() == 1213) return "DEADLOCK_UNVERIFIED";
            }
        }
        return "DEPENDENCY_UNVERIFIED";
    }
}

