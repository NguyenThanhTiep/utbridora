package dev.g7;

import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.*;

/** Initialization mode of an owned service, before application start. Existing data is never reset. */
public final class G7Storage {
    public static void main(String[] args) throws Exception {
        String side = args[0], owner = System.getenv("G7_OWNER_ID");
        UUID.fromString(owner);
        var paths = side.equals("native") ? List.of("/g7/exchange", "/g7/native-state", "/g7/attachments")
                : side.equals("dataflow") ? List.of("/g7/raw", "/g7/df-state", "/g7/df-archive") : List.<String>of();
        if (paths.isEmpty()) throw new IllegalArgumentException("Unknown storage side");
        for (String value : paths) {
            Path path = Path.of(value);
            if (!Files.isDirectory(path, LinkOption.NOFOLLOW_LINKS) || !path.toRealPath().equals(path))
                throw new IllegalStateException("Owned regular mounted directory required");
            Path marker = path.resolve(".g7-owner");
            if (Files.exists(marker, LinkOption.NOFOLLOW_LINKS)) {
                if (Files.isSymbolicLink(marker) || !Files.readString(marker).equals(owner))
                    throw new IllegalStateException("Storage owner mismatch");
            } else {
                try (var files = Files.list(path)) {
                    if (files.findAny().isPresent()) throw new IllegalStateException("Unmarked nonempty storage rejected");
                }
                Files.writeString(marker, owner, StandardOpenOption.CREATE_NEW);
            }
            Files.setAttribute(path, "unix:uid", 10001);
            Files.setAttribute(path, "unix:gid", 10001);
            Files.setPosixFilePermissions(path, PosixFilePermissions.fromString("rwx------"));
            Files.setAttribute(marker, "unix:uid", 10001);
        }
        if (side.equals("dataflow")) {
            Path marker = Path.of("/g7/raw/.dataflow-owner");
            if (Files.exists(marker)) {
                if (Files.isSymbolicLink(marker) || !Files.readString(marker).equals(owner)) throw new IllegalStateException("Raw owner mismatch");
            } else Files.writeString(marker, owner, StandardOpenOption.CREATE_NEW);
            Files.setAttribute(marker, "unix:uid", 10001);
        } else {
            try (var files = Files.list(Path.of("/run/g7/native/authority-public"))) {
                for (Path source : files.toList()) {
                    String name = source.getFileName().toString();
                    if (!name.matches("(source_ownership|catalog)-[0-9a-f-]{36}\\.json") || Files.isSymbolicLink(source))
                        throw new IllegalStateException("Unexpected authority input");
                    Path target = Path.of("/g7/exchange").resolve(name);
                    if (Files.exists(target)) {
                        if (Files.isSymbolicLink(target) || !Arrays.equals(Files.readAllBytes(source), Files.readAllBytes(target)))
                            throw new IllegalStateException("Existing authority material differs; explicit renewal required");
                    } else Files.copy(source, target);
                    Files.setAttribute(target, "unix:uid", 10001);
                    Files.setPosixFilePermissions(target, PosixFilePermissions.fromString("rw-------"));
                }
            }
        }
        System.out.println("G7 storage ownership verified; retained existing data");
    }
}
