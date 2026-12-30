package vn.utbridora.dataflow.retention;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Explicitly owned raw directory. All publishers must acquire this same lease before
 * publishing a blob and binding metadata, after ROOT/run locks. No automatic bootstrap.
 */
public final class ManagedRawFiles {
    private final Path root;
    private final UUID owner;

    public record Blob(UUID scopeId, UUID blobId) {
        public Blob { java.util.Objects.requireNonNull(scopeId); java.util.Objects.requireNonNull(blobId); }
        public String reference() { return scopeId + "/" + blobId + ".blob"; }
    }

    public record Snapshot(long size, Instant createdAt, Instant modifiedAt, String sha256) {}

    public final class Lease implements AutoCloseable {
        private final FileChannel channel;
        private final FileLock lock;
        private Lease(FileChannel channel, FileLock lock) { this.channel = channel; this.lock = lock; }
        @Override public void close() throws IOException { try { lock.release(); } finally { channel.close(); } }
    }

    public ManagedRawFiles(Path approvedRoot, UUID owner) throws IOException {
        this.root = approvedRoot.toAbsolutePath().normalize();
        this.owner = java.util.Objects.requireNonNull(owner);
        validateRoot();
        directory(root.resolve(".leases"));
        directory(root.resolve(".quarantine"));
    }

    private void validateRoot() throws IOException {
        if (!Files.isDirectory(root, LinkOption.NOFOLLOW_LINKS) || Files.isSymbolicLink(root)
                || !root.toRealPath().equals(root)) throw new IOException("Raw root is not a canonical owned directory");
        Path marker = root.resolve(".dataflow-owner");
        if (!Files.isRegularFile(marker, LinkOption.NOFOLLOW_LINKS) || Files.isSymbolicLink(marker)
                || Files.size(marker) > 64 || !owner.toString().equals(Files.readString(marker).trim())) {
            throw new IOException("Raw owner marker mismatch");
        }
    }

    private void directory(Path directory) throws IOException {
        if (!Files.exists(directory, LinkOption.NOFOLLOW_LINKS)) Files.createDirectory(directory);
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS) || Files.isSymbolicLink(directory)
                || !directory.toRealPath().equals(directory)) throw new IOException("Unsafe raw subdirectory");
    }

    private Path active(Blob blob) { return root.resolve(blob.reference()); }
    private Path quarantined(Blob blob) { return root.resolve(".quarantine").resolve(blob.scopeId() + "_" + blob.blobId() + ".blob"); }

    private void validatePath(Path path) throws IOException {
        validateRoot();
        if (!path.normalize().startsWith(root) || !path.getParent().toRealPath().equals(path.getParent())
                || Files.isSymbolicLink(path)) throw new IOException("Unsafe managed raw path");
    }

    public Optional<Lease> tryLease(Blob blob) throws IOException {
        validateRoot();
        Path lease = root.resolve(".leases").resolve(blob.scopeId() + "_" + blob.blobId() + ".lock");
        validatePath(lease);
        FileChannel channel = FileChannel.open(lease, StandardOpenOption.CREATE, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS);
        try {
            FileLock lock = channel.tryLock();
            if (lock == null) { channel.close(); return Optional.empty(); }
            return Optional.of(new Lease(channel, lock));
        } catch (OverlappingFileLockException busy) { channel.close(); return Optional.empty(); }
        catch (IOException | RuntimeException failure) { channel.close(); throw failure; }
    }

    public List<Blob> candidates(int limit) throws IOException {
        if (limit < 1 || limit > 100) throw new IllegalArgumentException("Cleanup batch must be bounded");
        validateRoot();
        var found = new LinkedHashMap<String, Blob>();
        try (var directories = Files.list(root)) {
            for (Path parent : directories.toList()) {
                if (found.size() >= limit) break;
                UUID scope = canonicalUuid(parent.getFileName().toString());
                if (scope == null || !Files.isDirectory(parent, LinkOption.NOFOLLOW_LINKS)
                        || Files.isSymbolicLink(parent) || !parent.toRealPath().equals(parent)) continue;
                try (var children = Files.list(parent)) {
                    for (Path file : children.toList()) {
                        if (found.size() >= limit) break;
                        String name = file.getFileName().toString();
                        UUID id = name.endsWith(".blob") ? canonicalUuid(name.substring(0, name.length() - 5)) : null;
                        if (id != null) {
                            Blob blob = new Blob(scope, id);
                            found.put(blob.reference(), blob);
                        }
                    }
                }
            }
        }
        try (var trash = Files.list(root.resolve(".quarantine"))) {
            for (Path file : trash.toList()) {
                if (found.size() >= limit) break;
                String name = file.getFileName().toString();
                if (name.length() != 78 || name.charAt(36) != '_' || !name.endsWith(".blob")) continue;
                UUID scope = canonicalUuid(name.substring(0, 36)), id = canonicalUuid(name.substring(37, 73));
                if (scope != null && id != null) {
                    Blob blob = new Blob(scope, id);
                    found.put(blob.reference(), blob);
                }
            }
        }
        return new ArrayList<>(found.values());
    }

    public boolean isQuarantined(Blob blob) { return Files.exists(quarantined(blob), LinkOption.NOFOLLOW_LINKS); }

    public Snapshot snapshot(Blob blob) throws IOException {
        Path path = isQuarantined(blob) ? quarantined(blob) : active(blob);
        if (isQuarantined(blob) && Files.exists(active(blob), LinkOption.NOFOLLOW_LINKS)) throw new IOException("Two managed blob locations");
        validatePath(path);
        var attributes = Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
        if (!attributes.isRegularFile() || attributes.isSymbolicLink() || attributes.size() > 2_097_152
                || attributes.creationTime().toInstant().equals(Instant.EPOCH)) throw new IOException("Unsupported managed file");
        return new Snapshot(attributes.size(), attributes.creationTime().toInstant(),
                attributes.lastModifiedTime().toInstant(), digest(path));
    }

    public void quarantine(Blob blob, Snapshot expected) throws IOException {
        if (isQuarantined(blob)) { verify(blob, expected); return; }
        verify(blob, expected);
        Path target = quarantined(blob);
        validatePath(target);
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Quarantine collision");
        Files.move(active(blob), target, StandardCopyOption.ATOMIC_MOVE);
        verify(blob, expected);
    }

    public void restore(Blob blob, Snapshot expected) throws IOException {
        if (!isQuarantined(blob)) return;
        verify(blob, expected);
        Path target = active(blob);
        directory(target.getParent());
        validatePath(target);
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Restore collision");
        Files.move(quarantined(blob), target, StandardCopyOption.ATOMIC_MOVE);
    }

    public void purgeQuarantined(Blob blob, Snapshot expected) throws IOException {
        if (!isQuarantined(blob)) throw new IOException("No quarantined blob");
        verify(blob, expected);
        Files.delete(quarantined(blob));
    }

    private void verify(Blob blob, Snapshot expected) throws IOException {
        if (!expected.equals(snapshot(blob))) throw new IOException("Raw file changed while leased");
    }

    private static String digest(Path path) throws IOException {
        try (var input = Files.newInputStream(path, LinkOption.NOFOLLOW_LINKS)) {
            var hash = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[8192];
            int count, total = 0;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > 2_097_152) throw new IOException("Raw changed beyond file limit");
                hash.update(buffer, 0, count);
            }
            return HexFormat.of().formatHex(hash.digest());
        } catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    private static UUID canonicalUuid(String value) {
        try { UUID id = UUID.fromString(value); return id.toString().equals(value) ? id : null; }
        catch (IllegalArgumentException invalid) { return null; }
    }
}

