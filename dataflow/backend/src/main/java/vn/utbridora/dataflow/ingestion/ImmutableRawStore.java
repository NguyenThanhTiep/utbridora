package vn.utbridora.dataflow.ingestion;

import vn.utbridora.dataflow.retention.ManagedRawFiles;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.RAW_LIMIT;

/** Publishes immutable blobs under the same OS lease that G2C cleanup honors. */
public final class ImmutableRawStore {
    private final Path root;
    private final ManagedRawFiles files;

    public ImmutableRawStore(Path root, UUID owner) throws IOException {
        this.root = root.toAbsolutePath().normalize();
        files = new ManagedRawFiles(this.root, owner);
        directory(this.root.resolve(".incoming"));
    }

    /** The caller acquires ROOT/run metadata locks before this lease, and releases it after commit ACK. */
    public LeasedBlob lease(UUID scope, UUID rawId) throws IOException {
        var blob = new ManagedRawFiles.Blob(scope, rawId);
        var lease = files.tryLease(blob).orElseThrow(() -> new IngestionFailure(503, "DF_DEPENDENCY_UNAVAILABLE", "RAW_LEASE_BUSY"));
        return new LeasedBlob(blob, lease);
    }

    public final class LeasedBlob implements AutoCloseable {
        private final ManagedRawFiles.Blob blob;
        private final ManagedRawFiles.Lease lease;
        private boolean closed;
        private LeasedBlob(ManagedRawFiles.Blob blob, ManagedRawFiles.Lease lease) { this.blob = blob; this.lease = lease; }
        public String reference() { return blob.reference(); }

        public void publish(byte[] bytes) throws IOException {
            open();
            if (bytes.length > RAW_LIMIT) throw new IngestionFailure(413, "DF_INPUT_LIMIT");
            directory(root.resolve(blob.scopeId().toString()));
            Path target = root.resolve(blob.reference());
            safe(target);
            if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) {
                read(sha256(bytes));
                return;
            }
            Path part = root.resolve(".incoming").resolve(UUID.randomUUID() + ".part");
            safe(part);
            try {
                try (FileChannel channel = FileChannel.open(part, StandardOpenOption.CREATE_NEW,
                        StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS)) {
                    ByteBuffer buffer = ByteBuffer.wrap(bytes);
                    while (buffer.hasRemaining()) channel.write(buffer);
                    channel.force(true);
                }
                safe(target); safe(part);
                if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Managed blob collision");
                Files.move(part, target, StandardCopyOption.ATOMIC_MOVE);
                read(sha256(bytes));
            } finally {
                safe(part);
                Files.deleteIfExists(part);
            }
        }

        public byte[] read(String expectedHash) throws IOException {
            open();
            Path file = root.resolve(blob.reference());
            safe(file);
            if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || Files.size(file) > RAW_LIMIT) {
                throw new IngestionFailure(409, "DF_MISSING_CONTENT");
            }
            byte[] bytes;
            try (InputStream in = Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS)) { bytes = bounded(in, RAW_LIMIT); }
            if (!sha256(bytes).equals(expectedHash)) throw new IngestionFailure(409, "DF_IDEMPOTENCY_CONFLICT");
            return bytes;
        }

        private void open() { if (closed) throw new IllegalStateException("Managed raw lease is closed"); }
        @Override public void close() throws IOException { if (!closed) { closed = true; lease.close(); } }
    }

    public static byte[] bounded(InputStream input, int limit) throws IOException {
        byte[] bytes = input.readNBytes(limit + 1);
        if (bytes.length > limit) throw new IngestionFailure(413, "DF_INPUT_LIMIT");
        return bytes;
    }

    public static String sha256(byte[] bytes) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); }
        catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    private void directory(Path path) throws IOException {
        if (!Files.exists(path, LinkOption.NOFOLLOW_LINKS)) Files.createDirectory(path);
        if (!Files.isDirectory(path, LinkOption.NOFOLLOW_LINKS) || Files.isSymbolicLink(path)
                || !path.toRealPath().equals(path)) throw new IOException("Unsafe managed directory");
    }

    private void safe(Path path) throws IOException {
        if (!path.normalize().startsWith(root) || !root.toRealPath().equals(root)
                || !path.getParent().toRealPath().equals(path.getParent()) || Files.isSymbolicLink(path)) {
            throw new IOException("Unsafe managed path");
        }
    }
}
