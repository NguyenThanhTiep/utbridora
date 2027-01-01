package dev.g7;

import java.nio.file.*;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import tools.jackson.databind.json.JsonMapper;

/** Explicit lease publisher for the owned DEV exchange; not a web endpoint or production writer. */
public final class G7AuthorityPublish {
    public static void main(String[] args) throws Exception {
        var json=JsonMapper.builder().build();Path input=Path.of("/g7-renew"),exchange=Path.of("/g7/exchange");
        var manifest=json.readTree(Files.readAllBytes(input.resolve("manifest.json")));
        if(!manifest.path("ownerId").asString().equals(System.getenv("G7_OWNER_ID")) || !manifest.path("runId").asString().equals(System.getenv("G7_RUN_ID"))
            || !Files.readString(exchange.resolve(".g7-owner")).equals(System.getenv("G7_OWNER_ID")))throw new IllegalStateException("Owned publisher required");
        for(var entry:manifest.path("files")) {
            String name=entry.path("name").asString();
            if(!name.matches("(source_ownership|catalog)-[0-9a-f-]{36}\\.json"))throw new IllegalStateException("Lease purpose allowlist");
            Path target=exchange.resolve(name),source=input.resolve(name);
            if(Files.isSymbolicLink(target)||Files.isSymbolicLink(source)||!target.toRealPath().equals(target)||!source.toRealPath().equals(source))throw new IllegalStateException("Regular lease files required");
            byte[] oldBytes=Files.readAllBytes(target),newBytes=Files.readAllBytes(source);
            if(!HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(oldBytes)).equals(entry.path("expectedSha256").asString()))throw new IllegalStateException("Lease CAS stale");
            var old=json.readTree(oldBytes);var fresh=json.readTree(newBytes);
            var key=KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(entry.path("publicKey").asString())));
            for(var envelope:List.of(old,fresh)) {
                var signature=Signature.getInstance("Ed25519");signature.initVerify(key);signature.update(Base64.getDecoder().decode(envelope.path("payload").asString()));
                if(!signature.verify(Base64.getDecoder().decode(envelope.path("signature").asString())))throw new IllegalStateException("Lease signature rejected");
            }
            var oldPayload=json.readTree(Base64.getDecoder().decode(old.path("payload").asString()));
            var freshPayload=json.readTree(Base64.getDecoder().decode(fresh.path("payload").asString()));
            if(!old.path("issuer").equals(fresh.path("issuer"))||!old.path("purpose").equals(fresh.path("purpose"))
                ||!oldPayload.path("scope").equals(freshPayload.path("scope"))||!oldPayload.path("body").equals(freshPayload.path("body"))
                ||oldPayload.path("revoked").asBoolean()||freshPayload.path("revoked").asBoolean()
                ||freshPayload.path("version").asLong()!=oldPayload.path("version").asLong()+1)throw new IllegalStateException("Lease renewal cannot widen scope or restore revoke");
            Path history=exchange.resolve("renewal-history");Files.createDirectories(history);
            Files.copy(target,history.resolve(name+".v"+oldPayload.path("version").asLong()+"."+entry.path("expectedSha256").asString()),StandardCopyOption.COPY_ATTRIBUTES);
            Path pending=exchange.resolve(name+".pending");Files.write(pending,newBytes,StandardOpenOption.CREATE_NEW);
            Files.move(pending,target,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }
        System.out.println("G7 signed lease publication complete; old versions retained; scope unchanged");
    }
}
