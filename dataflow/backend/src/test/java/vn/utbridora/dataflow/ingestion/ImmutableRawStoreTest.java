package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.utbridora.dataflow.retention.ManagedRawFiles;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ImmutableRawStoreTest {
    private Path root;
    private UUID owner;
    private final UUID scope = UUID.randomUUID(), raw = UUID.randomUUID();
    private final byte[] bytes = "synthetic raw, exact bytes\r\n".getBytes(java.nio.charset.StandardCharsets.UTF_8);
    private ImmutableRawStore store;

    @BeforeEach void setup() throws IOException {
        Path parent = Path.of("target/g3a-raw-unit").toAbsolutePath().normalize();
        Files.createDirectories(parent);
        root = Files.createTempDirectory(parent, "owned-"); owner = UUID.randomUUID();
        Files.writeString(root.resolve(".dataflow-owner"), owner.toString());
        store = new ImmutableRawStore(root, owner);
    }

    @Test void immutablePublishAndSameBytesReusePreserveBytes() throws Exception {
        try (var lease = store.lease(scope, raw)) {
            lease.publish(bytes); lease.publish(bytes);
            assertArrayEquals(bytes, lease.read(ImmutableRawStore.sha256(bytes)));
            assertEquals(scope + "/" + raw + ".blob", lease.reference());
        }
        assertArrayEquals(bytes, Files.readAllBytes(root.resolve(scope.toString()).resolve(raw + ".blob")));
    }

    @Test void conflictingPublishNeverOverwritesRetainedBlob() throws Exception {
        try (var lease = store.lease(scope, raw)) {
            lease.publish(bytes);
            assertEquals(409, assertThrows(IngestionFailure.class, () -> lease.publish(new byte[]{1})).status());
            assertArrayEquals(bytes, lease.read(ImmutableRawStore.sha256(bytes)));
        }
    }

    @Test void cleanupAndPublisherHonorSameLease() throws Exception {
        var cleaner = new ManagedRawFiles(root, owner);
        var blob = new ManagedRawFiles.Blob(scope, raw);
        try (var publication = store.lease(scope, raw)) {
            publication.publish(bytes);
            assertTrue(cleaner.tryLease(blob).isEmpty());
            assertEquals(503, assertThrows(IngestionFailure.class, () -> store.lease(scope, raw)).status());
        }
        try (var cleanup = cleaner.tryLease(blob).orElseThrow()) { assertNotNull(cleanup); }
    }

    @Test void ownerMarkerIsMandatoryAndWrongOwnerDoesNotTouchFiles() {
        assertThrows(IOException.class, () -> new ImmutableRawStore(root, UUID.randomUUID()));
        assertFalse(Files.exists(root.resolve(scope.toString())));
    }

    @Test void boundedInputDoesNotReadBeyondOneGuardByte() throws Exception {
        assertArrayEquals(new byte[3], ImmutableRawStore.bounded(new ByteArrayInputStream(new byte[3]), 3));
        var input = new ByteArrayInputStream(new byte[10]);
        assertEquals(413, assertThrows(IngestionFailure.class, () -> ImmutableRawStore.bounded(input, 3)).status());
        assertEquals(6, input.available());
    }

    @Test void closedLeaseCannotReadOrPublish() throws Exception {
        var lease = store.lease(scope, raw); lease.close();
        assertThrows(IllegalStateException.class, () -> lease.publish(bytes));
        assertThrows(IllegalStateException.class, () -> lease.read(ImmutableRawStore.sha256(bytes)));
    }

    @Test void absentBlobIsMissingContentRatherThanEmptySuccess() throws Exception {
        Files.createDirectory(root.resolve(scope.toString()));
        try (var lease = store.lease(scope, raw)) {
            assertEquals("DF_MISSING_CONTENT", assertThrows(IngestionFailure.class,
                    () -> lease.read(ImmutableRawStore.sha256(bytes))).code());
        }
    }

    @Test void oversizedRawNeverPublishesAndLeavesNoPart() throws Exception {
        try (var lease = store.lease(scope, raw)) {
            assertEquals(413, assertThrows(IngestionFailure.class,
                    () -> lease.publish(new byte[IngestionContracts.RAW_LIMIT + 1])).status());
        }
        assertFalse(Files.exists(root.resolve(scope.toString()).resolve(raw + ".blob")));
        try (var staged = Files.list(root.resolve(".incoming"))) { assertEquals(0, staged.count()); }
    }
}
