package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.*;
import java.time.*;
import java.util.*;

/** Local read-only evidence. Keys, purposes, scopes and floors come only from protected operator configuration. */
public final class SignedAuthorityDocuments {
    public enum Purpose { SOURCE_OWNERSHIP, GATEWAY_GRANT, CATALOG }
    public record Scope(UUID root,UUID subject,UUID caseId,UUID term,UUID school,UUID enterprise,LocalDate week) {
        public Scope { Objects.requireNonNull(root);Objects.requireNonNull(subject);Objects.requireNonNull(caseId);Objects.requireNonNull(term);Objects.requireNonNull(school);Objects.requireNonNull(enterprise);Objects.requireNonNull(week);if(week.getDayOfWeek()!=DayOfWeek.MONDAY)throw IngestionFailure.unavailable(); }
        public static Scope of(JdbcIngestionAuthority.Connection c){return new Scope(c.scopeId(),c.subject(),c.caseId(),c.termId(),c.schoolId(),c.enterpriseId(),c.week());}
    }
    public record Anchor(String issuer,PublicKey key,Purpose purpose,Set<UUID> roots,long minimumVersion,Instant notBefore,Instant expiresAt) {
        public Anchor { Objects.requireNonNull(issuer);Objects.requireNonNull(key);Objects.requireNonNull(purpose);roots=Set.copyOf(roots);if(issuer.isBlank()||issuer.length()>96||roots.isEmpty()||minimumVersion<1||notBefore==null||expiresAt==null||!expiresAt.isAfter(notBefore)||!Set.of("Ed25519","EdDSA").contains(key.getAlgorithm()))throw new IllegalArgumentException("Invalid independent authority trust anchor"); }
    }
    public record View(Scope scope,Purpose purpose,String issuer,UUID evidenceId,long version,Instant issuedAt,Instant expiresAt,boolean revoked,JsonNode body,String digest,byte[] signedEnvelope) {
        public View {body=body.deepCopy();signedEnvelope=signedEnvelope.clone();}
        @Override public JsonNode body(){return body.deepCopy();}
        @Override public byte[] signedEnvelope(){return signedEnvelope.clone();}
        @Override public String toString(){return "AuthorityView[purpose="+purpose+", evidenceId="+evidenceId+", version="+version+"]";}
    }
    private record Accepted(long version,String digest){}
    @FunctionalInterface public interface HighWater{void observe(String binding,long version,String digest);}
    private final Path directory;private final List<Anchor> anchors;private final Clock clock;private final IngestionJson json;
    private final HighWater durable;
    private final Map<String,Accepted> accepted=new HashMap<>();
    public SignedAuthorityDocuments(Path directory,List<Anchor> anchors,Clock clock,IngestionJson json){
        this(directory,anchors,clock,json,null);
    }
    public SignedAuthorityDocuments(Path directory,List<Anchor> anchors,Clock clock,IngestionJson json,HighWater durable){
        this.directory=Objects.requireNonNull(directory).toAbsolutePath().normalize();this.anchors=List.copyOf(anchors);this.clock=Objects.requireNonNull(clock);this.json=Objects.requireNonNull(json);
        this.durable=durable;
        if(!directory.isAbsolute()||anchors.isEmpty())throw new IllegalArgumentException("Explicit authority directory and anchors required");
    }
    public Path documentPath(Purpose purpose,UUID root){return directory.resolve(purpose.name().toLowerCase(Locale.ROOT)+"-"+root+".json");}
    /** G5 request-isolated proof slot. Existing G3/G4 document paths and floors stay unchanged. */
    public SignedAuthorityDocuments gatewayRequest(UUID correlation){Objects.requireNonNull(correlation);return new SignedAuthorityDocuments(directory.resolve("g5-request-"+correlation),anchors.stream().filter(a->a.purpose()==Purpose.GATEWAY_GRANT).toList(),clock,json,durable==null?null:(binding,version,digest)->durable.observe("G5:"+correlation+":"+binding,version,digest));}
    public View read(Purpose purpose,Scope expected){
        try {
            Path file=documentPath(purpose,expected.root());safePath(file);var before=Files.readAttributes(file,BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS);
            if(!before.isRegularFile()||before.size()>32768||before.size()<2)throw IngestionFailure.unavailable();
            byte[] bytes=Files.readAllBytes(file);var after=Files.readAttributes(file,BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS);
            if(bytes.length!=before.size()||!Objects.equals(before.fileKey(),after.fileKey())||!before.lastModifiedTime().equals(after.lastModifiedTime()))throw IngestionFailure.unavailable();
            JsonNode envelope=json.tree(bytes);keys(envelope,Set.of("issuer","purpose","payload","signature"));String issuer=string(envelope,"issuer");
            if(!purpose.name().equals(string(envelope,"purpose")))throw IngestionFailure.unavailable();
            var candidates=anchors.stream().filter(a->a.issuer().equals(issuer)&&a.purpose()==purpose&&a.roots().contains(expected.root())).toList();
            if(candidates.size()!=1)throw IngestionFailure.unavailable();Anchor anchor=candidates.getFirst();Instant now=clock.instant();
            if(now.isBefore(anchor.notBefore())||!now.isBefore(anchor.expiresAt()))throw IngestionFailure.unavailable();
            byte[] payload=Base64.getDecoder().decode(string(envelope,"payload")),signature=Base64.getDecoder().decode(string(envelope,"signature"));
            if(payload.length>16384||signature.length!=64)throw IngestionFailure.unavailable();
            Signature verifier=Signature.getInstance("Ed25519");verifier.initVerify(anchor.key());verifier.update(payload);if(!verifier.verify(signature))throw IngestionFailure.unavailable();
            JsonNode doc=json.tree(payload);keys(doc,Set.of("format","issuer","purpose","evidenceId","version","scope","issuedAt","expiresAt","revoked","body"));
            if(!"g4-authority-v1".equals(string(doc,"format"))||!issuer.equals(string(doc,"issuer"))||!purpose.name().equals(string(doc,"purpose"))||!doc.path("version").isIntegralNumber()||!doc.path("revoked").isBoolean()||!doc.path("body").isObject())throw IngestionFailure.unavailable();
            long version=doc.path("version").asLong();if(version<anchor.minimumVersion())throw IngestionFailure.unavailable();
            Scope scope=parseScope(doc.path("scope"));if(!expected.equals(scope))throw IngestionFailure.unavailable();
            Instant issued=utc(string(doc,"issuedAt")),expires=utc(string(doc,"expiresAt"));
            if(issued.isAfter(now)||!expires.isAfter(issued)||!now.isBefore(expires)||issued.isBefore(anchor.notBefore())||expires.isAfter(anchor.expiresAt()))throw IngestionFailure.unavailable();
            if(purpose==Purpose.GATEWAY_GRANT&&(Duration.between(issued,expires).compareTo(Duration.ofSeconds(30))>0||Duration.between(issued,now).compareTo(Duration.ofSeconds(30))>0))throw IngestionFailure.unavailable();
            String digest=ImmutableRawStore.sha256(payload);String key=purpose+":"+issuer+":"+scope.root();
            synchronized(accepted){var old=accepted.get(key);if(old!=null&&(version<old.version()||version==old.version()&&!digest.equals(old.digest())))throw IngestionFailure.unavailable();if(durable!=null)durable.observe(key,version,digest);accepted.put(key,new Accepted(version,digest));}
            return new View(scope,purpose,issuer,UUID.fromString(string(doc,"evidenceId")),version,issued,expires,doc.path("revoked").asBoolean(),doc.path("body"),digest,bytes);
        }catch(IngestionFailure failure){throw IngestionFailure.unavailable();}catch(Exception failure){throw IngestionFailure.unavailable();}
    }
    /** Registers a fresh pre-commit check. No network and no grant/receipt cached-success fallback. */
    public void holdCurrent(View view){
        checkCurrent(view);
        if(org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive())org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization(){@Override public void beforeCommit(boolean readOnly){checkCurrent(view);}});
    }
    public void checkCurrent(View view){var now=read(view.purpose(),view.scope());if(!now.digest().equals(view.digest())||now.version()!=view.version())throw IngestionFailure.unavailable();if(now.revoked())throw new IngestionFailure(403,"DF_PERMISSION_DENIED");}
    private void safePath(Path file)throws Exception{if(!Files.isDirectory(directory,LinkOption.NOFOLLOW_LINKS)||!directory.toRealPath().equals(directory))throw IngestionFailure.unavailable();Path current=file.getRoot();for(Path part:file){current=current.resolve(part);if(Files.isSymbolicLink(current))throw IngestionFailure.unavailable();}if(!file.toRealPath().equals(file)||!file.getParent().equals(directory))throw IngestionFailure.unavailable();}
    public static Scope parseScope(JsonNode n){keys(n,Set.of("root","subject","caseId","term","school","enterprise","week"));return new Scope(UUID.fromString(string(n,"root")),UUID.fromString(string(n,"subject")),UUID.fromString(string(n,"caseId")),UUID.fromString(string(n,"term")),UUID.fromString(string(n,"school")),UUID.fromString(string(n,"enterprise")),LocalDate.parse(string(n,"week")));}
    public static void keys(JsonNode n,Set<String> keys){if(!n.isObject()||!n.propertyNames().equals(keys))throw IngestionFailure.unavailable();}
    public static String string(JsonNode n,String name){JsonNode value=n.get(name);if(value==null||!value.isString()||value.asString().isEmpty())throw IngestionFailure.unavailable();return value.asString();}
    private static Instant utc(String text){if(!text.endsWith("Z"))throw IngestionFailure.unavailable();return Instant.parse(text);}
}
