package vn.utbridora.dataflow.ingestion;

import java.nio.file.*;import java.security.*;import java.time.*;import java.util.*;
import tools.jackson.databind.JsonNode;
import static vn.utbridora.dataflow.ingestion.SignedAuthorityDocuments.*;

/** Test-only issuer with an independent generated anchor; no operational identity or embedded key. */
public final class SyntheticAuthorityFixture {
    public final IngestionJson json=new IngestionJson();public final KeyPair pair;public final Path directory;public final Scope scope;public final Instant now;public final Purpose purpose;public final SignedAuthorityDocuments documents;
    public SyntheticAuthorityFixture(Path directory,Scope scope,Purpose purpose,Instant now)throws Exception{this.directory=directory;this.scope=scope;this.purpose=purpose;this.now=now;Files.createDirectories(directory);pair=KeyPairGenerator.getInstance("Ed25519").generateKeyPair();documents=new SignedAuthorityDocuments(directory,List.of(new Anchor("synthetic-issuer",pair.getPublic(),purpose,Set.of(scope.root()),1,now.minusSeconds(60),now.plusSeconds(7200))),Clock.fixed(now,ZoneOffset.UTC),json);}
    public tools.jackson.databind.node.ObjectNode payload(long version,JsonNode body){return json.mapper.createObjectNode().put("format","g4-authority-v1").put("issuer","synthetic-issuer").put("purpose",purpose.name()).put("evidenceId",UUID.randomUUID().toString()).put("version",version).set("scope",json.mapper.valueToTree(scope)).put("issuedAt",now.toString()).put("expiresAt",now.plusSeconds(purpose==Purpose.GATEWAY_GRANT?20:3600).toString()).put("revoked",false).set("body",body);}
    public byte[] envelope(JsonNode payload)throws Exception{byte[] content=json.bytes(payload);Signature signature=Signature.getInstance("Ed25519");signature.initSign(pair.getPrivate());signature.update(content);return json.bytes(json.mapper.createObjectNode().put("issuer","synthetic-issuer").put("purpose",purpose.name()).put("payload",Base64.getEncoder().encodeToString(content)).put("signature",Base64.getEncoder().encodeToString(signature.sign())));}
    public void publish(JsonNode payload)throws Exception{Path file=documents.documentPath(purpose,scope.root()),temporary=Files.createTempFile(directory,"publish-",".tmp");Files.write(temporary,envelope(payload));Files.move(temporary,file,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);}
}
