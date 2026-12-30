package vn.utbridora.dataflow.retention;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

import static vn.utbridora.dataflow.retention.ManagedRawFiles.*;

/** Explicit maintenance operation, not a scheduler. Never deletes referenced blobs or metadata. */
public final class OrphanCleanupService {
    public static final Duration MINIMUM_AGE = Duration.ofDays(7);
    public interface Metadata {
        <T> T withScopeLocks(UUID scopeId, Supplier<T> action);
        boolean hasInFlightWork(UUID scopeId);
        boolean hasReference(Blob blob);
        void auditQuarantine(Blob blob, Instant observedAt);
        void auditRestore(Blob blob, Instant observedAt);
    }
    public enum Outcome { DELETED, REFERENCED, IN_FLIGHT, LEASE_BUSY, TOO_YOUNG, UNSAFE_FILE, QUARANTINED, RESTORED, FAILED }
    public record Result(Blob blob, Outcome outcome, String reason) {}
    private record Plan(Snapshot snapshot, boolean purge, boolean restored) {}
    private final ManagedRawFiles files;
    private final Metadata metadata;
    private final Clock clock;

    public OrphanCleanupService(ManagedRawFiles files, Metadata metadata, Clock clock) {
        this.files = Objects.requireNonNull(files);
        this.metadata = Objects.requireNonNull(metadata);
        this.clock = Objects.requireNonNull(clock);
    }

    public List<Result> sweep(int limit) throws IOException {
        List<Result> results = new ArrayList<>();
        for (Blob blob : files.candidates(limit)) results.add(clean(blob));
        return results;
    }

    public Result clean(Blob blob) {
        var held = new AtomicReference<ManagedRawFiles.Lease>();
        var snapshot = new AtomicReference<Snapshot>();
        var skipped = new AtomicReference<Result>();
        try {
            Plan plan = metadata.withScopeLocks(blob.scopeId(), () -> {
                try {
                    boolean inFlight = metadata.hasInFlightWork(blob.scopeId());
                    var lease = files.tryLease(blob);
                    if (lease.isEmpty()) {
                        skipped.set(new Result(blob, Outcome.LEASE_BUSY, "PUBLISHER_OR_CLEANER_OWNS_LEASE"));
                        return null;
                    }
                    held.set(lease.get());
                    Snapshot identity = files.snapshot(blob);
                    snapshot.set(identity);
                    if (inFlight || metadata.hasReference(blob)) {
                        if (files.isQuarantined(blob)) {
                            files.restore(blob, identity);
                            metadata.auditRestore(blob, clock.instant());
                            return new Plan(identity, false, true);
                        }
                        skipped.set(new Result(blob, inFlight ? Outcome.IN_FLIGHT : Outcome.REFERENCED,
                                inFlight ? "ACTIVE_RUN_OR_PENDING_COMMAND" : "RAW_OR_RECEIPT_OR_SNAPSHOT_REFERENCE"));
                        return null;
                    }
                    Instant cutoff = clock.instant().minus(MINIMUM_AGE);
                    if (identity.createdAt().isAfter(cutoff) || identity.modifiedAt().isAfter(cutoff)) {
                        skipped.set(new Result(blob, Outcome.TOO_YOUNG, "SEVEN_DAY_GRACE"));
                        return null;
                    }
                    files.quarantine(blob, identity);
                    metadata.auditQuarantine(blob, clock.instant());
                    return new Plan(identity, true, false);
                } catch (IOException unsafe) {
                    throw new UnsafeFile(unsafe);
                }
            });
            if (plan == null) return Objects.requireNonNull(skipped.get());
            if (plan.restored()) return new Result(blob, Outcome.RESTORED, "REFERENCE_REQUIRES_CONTENT");
            try {
                files.purgeQuarantined(blob, plan.snapshot());
                return new Result(blob, Outcome.DELETED, "AUDITED_ORPHAN_AFTER_SEVEN_DAYS");
            } catch (IOException pending) {
                return new Result(blob, Outcome.QUARANTINED, "PURGE_RETRY_REQUIRED");
            }
        } catch (RuntimeException failed) {
            if (held.get() != null && snapshot.get() != null && files.isQuarantined(blob)) {
                try {
                    files.restore(blob, snapshot.get());
                } catch (IOException retained) {
                    return new Result(blob, Outcome.QUARANTINED, "RESTORE_REQUIRES_RECONCILIATION");
                }
            }
            return new Result(blob, failed instanceof UnsafeFile ? Outcome.UNSAFE_FILE : Outcome.FAILED,
                    failed instanceof UnsafeFile ? "UNSAFE_PATH_OR_CONTENT" : "METADATA_OR_AUDIT_UNVERIFIED");
        } finally {
            if (held.get() != null) {
                try { held.get().close(); }
                catch (IOException ignored) { /* Closed channel releases the OS lease; no deletion is attempted here. */ }
            }
        }
    }

    private static final class UnsafeFile extends RuntimeException {
        private UnsafeFile(IOException cause) { super(cause); }
    }
}

