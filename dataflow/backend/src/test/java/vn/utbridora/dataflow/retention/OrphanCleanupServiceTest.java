package vn.utbridora.dataflow.retention;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Assumptions;
import org.springframework.transaction.TransactionSystemException;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.FileTime;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.retention.ManagedRawFiles.*;
import static vn.utbridora.dataflow.retention.OrphanCleanupService.*;

public class OrphanCleanupServiceTest {
    private Path root;
    private ManagedRawFiles files;
    private final UUID owner = UUID.randomUUID();
    private final Blob blob = new Blob(UUID.randomUUID(), UUID.randomUUID());
    private final FakeMetadata metadata = new FakeMetadata();

    @BeforeEach void setup() throws IOException {
        Path parent = Path.of("target/g2c-orphan-unit").toAbsolutePath().normalize();
        Files.createDirectories(parent);
        root = Files.createTempDirectory(parent, "owned-");
        Files.writeString(root.resolve(".dataflow-owner"), owner.toString());
        Files.createDirectory(root.resolve(blob.scopeId().toString()));
        Files.writeString(active(), "synthetic raw evidence");
        files = new ManagedRawFiles(root, owner);
    }

    private Path active() { return root.resolve(blob.reference()); }
    private Path trash() { return root.resolve(".quarantine").resolve(blob.scopeId() + "_" + blob.blobId() + ".blob"); }
    private Instant newest() throws IOException {
        var attrs = Files.readAttributes(active(), BasicFileAttributes.class);
        return attrs.creationTime().toInstant().isAfter(attrs.lastModifiedTime().toInstant())
                ? attrs.creationTime().toInstant() : attrs.lastModifiedTime().toInstant();
    }
    private OrphanCleanupService service(Instant now) {
        return new OrphanCleanupService(files, metadata, Clock.fixed(now, ZoneOffset.UTC));
    }
    private OrphanCleanupService oldEnough() throws IOException { return service(newest().plus(Duration.ofDays(8))); }

    @Test void deletesOnlyUnreferencedOldBlobAfterAudit() throws IOException {
        assertEquals(Outcome.DELETED, oldEnough().clean(blob).outcome());
        assertFalse(Files.exists(active()));
        assertFalse(Files.exists(trash()));
        assertEquals(1, metadata.quarantines);
        assertEquals(0, oldEnoughCandidates());
    }

    private int oldEnoughCandidates() throws IOException { return files.candidates(10).size(); }

    @Test void exactSevenDayBoundaryIsEligible() throws IOException {
        assertEquals(Outcome.DELETED, service(newest().plus(Duration.ofDays(7))).clean(blob).outcome());
    }

    @Test void oneNanosecondBeforeGraceIsRetained() throws IOException {
        assertEquals(Outcome.TOO_YOUNG, service(newest().plus(Duration.ofDays(7)).minusNanos(1)).clean(blob).outcome());
        assertTrue(Files.exists(active()));
        assertEquals(0, metadata.quarantines);
    }

    @Test void oldMtimeDoesNotOverrideYoungCreationTime() throws IOException {
        Files.setLastModifiedTime(active(), FileTime.from(Instant.parse("2000-01-01T00:00:00Z")));
        Instant created = Files.readAttributes(active(), BasicFileAttributes.class).creationTime().toInstant();
        assertEquals(Outcome.TOO_YOUNG, service(created.plus(Duration.ofDays(6))).clean(blob).outcome());
    }

    @Test void liveReferencePreventsDeletionRegardlessOfAge() throws IOException {
        metadata.referenced = true;
        assertEquals(Outcome.REFERENCED, oldEnough().clean(blob).outcome());
        assertEquals("synthetic raw evidence", Files.readString(active()));
        assertEquals(0, metadata.quarantines);
    }

    @Test void activeRunOrPendingCommandIsRetained() throws IOException {
        metadata.inFlight = true;
        assertEquals(Outcome.IN_FLIGHT, oldEnough().clean(blob).outcome());
        assertTrue(Files.exists(active()));
    }

    @Test void publisherLeasePreventsCleanup() throws IOException {
        try (var held = files.tryLease(blob).orElseThrow()) {
            assertEquals(Outcome.LEASE_BUSY, oldEnough().clean(blob).outcome());
            assertTrue(Files.exists(active()));
        }
    }

    @Test void unknownFilesAndDirectoriesAreNotCandidates() throws IOException {
        Files.writeString(root.resolve("unmanaged.txt"), "keep");
        Files.writeString(active().getParent().resolve("unfinished.part"), "keep");
        Files.createDirectory(active().getParent().resolve(UUID.randomUUID() + ".blob"));
        assertEquals(2, files.candidates(10).size());
        assertEquals(1, service(newest().plus(Duration.ofDays(8))).sweep(1).size());
        assertTrue(Files.exists(root.resolve("unmanaged.txt")));
        assertThrows(IllegalArgumentException.class, () -> files.candidates(101));
    }

    @Test void ownerMismatchFailsBeforeMutation() {
        assertThrows(IOException.class, () -> new ManagedRawFiles(root, UUID.randomUUID()));
        assertTrue(Files.exists(active()));
    }

    @Test void auditFailureRestoresQuarantinedBytes() throws IOException {
        metadata.auditFails = true;
        assertEquals(Outcome.FAILED, oldEnough().clean(blob).outcome());
        assertEquals("synthetic raw evidence", Files.readString(active()));
        assertFalse(Files.exists(trash()));
    }

    @Test void uncertainCommitDoesNotPurgeContent() throws IOException {
        metadata.commitUncertain = true;
        assertEquals(Outcome.FAILED, oldEnough().clean(blob).outcome());
        assertEquals("synthetic raw evidence", Files.readString(active()));
    }

    @Test void committedQuarantineCanBeRecoveredAndDeleted() throws IOException {
        Instant now = newest().plus(Duration.ofDays(8));
        try (var held = files.tryLease(blob).orElseThrow()) { files.quarantine(blob, files.snapshot(blob)); }
        assertFalse(Files.exists(active()));
        assertEquals(Outcome.DELETED, service(now).clean(blob).outcome());
        assertFalse(Files.exists(trash()));
    }

    @Test void newReferenceRestoresPreviouslyQuarantinedBlob() throws IOException {
        Instant now = newest().plus(Duration.ofDays(8));
        try (var held = files.tryLease(blob).orElseThrow()) { files.quarantine(blob, files.snapshot(blob)); }
        metadata.referenced = true;
        assertEquals(Outcome.RESTORED, service(now).clean(blob).outcome());
        assertEquals("synthetic raw evidence", Files.readString(active()));
        assertEquals(1, metadata.restores);
    }

    @Test void changedQuarantinedFileIsNotPurged() throws IOException {
        metadata.afterQuarantine = () -> {
            try { Files.writeString(trash(), "changed synthetic bytes"); }
            catch (IOException e) { throw new IllegalStateException(e); }
        };
        assertEquals(Outcome.QUARANTINED, oldEnough().clean(blob).outcome());
        assertTrue(Files.exists(trash()));
    }

    @Test void symlinkRawNeverDeletesTarget() throws IOException {
        Path other = Files.createTempFile(root, "outside-managed-layout-", ".txt");
        Files.writeString(other, "preserve");
        Files.delete(active());
        try { Files.createSymbolicLink(active(), other); }
        catch (IOException | UnsupportedOperationException unsupported) {
            Assumptions.abort("Host does not permit symbolic-link fixture");
        }
        assertEquals(Outcome.UNSAFE_FILE, service(Instant.now().plus(Duration.ofDays(8))).clean(blob).outcome());
        assertEquals("preserve", Files.readString(other));
    }

    @Test void leaseIsRespectedByAnotherJvm() throws Exception {
        Path signal = root.resolve("lease-signal");
        Path log = root.resolve("lease-process.log");
        String java = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        String classpath = Path.of("target/classes").toAbsolutePath() + File.pathSeparator
                + Path.of("target/test-classes").toAbsolutePath();
        Process process = new ProcessBuilder(java, "-Xms16m", "-Xmx32m", "-cp", classpath,
                LeaseHolder.class.getName(), root.toString(), owner.toString(),
                blob.scopeId().toString(), blob.blobId().toString())
                .redirectErrorStream(true).redirectOutput(log.toFile()).start();
        try {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(6);
            while (!Files.exists(signal) && process.isAlive() && System.nanoTime() < deadline) Thread.sleep(25);
            assertTrue(Files.exists(signal), "owned lease helper did not become ready");
            assertEquals(Outcome.LEASE_BUSY, oldEnough().clean(blob).outcome());
            assertTrue(Files.exists(active()));
        } finally {
            process.destroy();
            if (!process.waitFor(3, TimeUnit.SECONDS)) process.destroyForcibly().waitFor(3, TimeUnit.SECONDS);
        }
    }

    @Test void windowsDirectoryJunctionIsRejectedAsAnOwnedRoot() throws Exception {
        Assumptions.assumeTrue(System.getProperty("os.name").startsWith("Windows"));
        Path junction = root.resolveSibling(root.getFileName() + "-junction");
        Path log = root.resolve("junction-process.log");
        Process command = new ProcessBuilder("cmd.exe", "/d", "/c", "mklink", "/J", junction.toString(), root.toString())
                .redirectErrorStream(true).redirectOutput(log.toFile()).start();
        assertTrue(command.waitFor(3, TimeUnit.SECONDS));
        assertEquals(0, command.exitValue(), "controlled junction fixture could not be created");
        assertThrows(IOException.class, () -> new ManagedRawFiles(junction, owner));
        assertEquals("synthetic raw evidence", Files.readString(active()));
    }

    public static final class LeaseHolder {
        public static void main(String[] args) throws Exception {
            Path root = Path.of(args[0]);
            var store = new ManagedRawFiles(root, UUID.fromString(args[1]));
            var blob = new Blob(UUID.fromString(args[2]), UUID.fromString(args[3]));
            try (var held = store.tryLease(blob).orElseThrow()) {
                Files.writeString(root.resolve("lease-signal"), "LOCKED");
                Thread.sleep(10000);
            }
        }
    }

    private static final class FakeMetadata implements Metadata {
        boolean referenced, inFlight, auditFails, commitUncertain;
        int quarantines, restores;
        Runnable afterQuarantine = () -> {};
        @Override public <T> T withScopeLocks(UUID scope, Supplier<T> action) {
            T result = action.get();
            if (commitUncertain) throw new TransactionSystemException("synthetic commit uncertainty");
            return result;
        }
        @Override public boolean hasInFlightWork(UUID scope) { return inFlight; }
        @Override public boolean hasReference(Blob blob) { return referenced; }
        @Override public void auditQuarantine(Blob blob, Instant instant) {
            if (auditFails) throw new IllegalStateException("synthetic audit failure");
            quarantines++; afterQuarantine.run();
        }
        @Override public void auditRestore(Blob blob, Instant instant) { restores++; }
    }
}

