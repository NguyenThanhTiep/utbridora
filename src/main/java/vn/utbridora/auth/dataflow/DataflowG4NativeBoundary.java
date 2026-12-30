package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;
import java.nio.ByteBuffer;import java.nio.channels.FileChannel;import java.nio.charset.StandardCharsets;import java.nio.file.*;import java.security.*;import java.time.*;import java.util.*;import java.util.concurrent.locks.ReentrantLock;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Internal server boundary, not an HTTP endpoint or report writer. Native TX always ends before the read port. */
public final class DataflowG4NativeBoundary {
    public record RootBinding(UUID root,UUID caseId,LocalDate week){public RootBinding{if(root==null||caseId==null||week==null||week.getDayOfWeek()!=DayOfWeek.MONDAY)throw new IllegalArgumentException("Exact G4 root/case/Monday binding required");}}
    public record Context(UUID root,DataflowScopeAdapter.VerifiedScope scope,String clientId,String credentialId){}
    @FunctionalInterface public interface ReadPort<T>{T read(Context context);}
    private final DataflowScopeAdapter scopes;private final List<RootBinding> bindings;private final String issuer,clientId,credentialId;private final PrivateKey signingKey;private final Path exchange,state;private final Clock clock;private final JsonMapper json;private final ReentrantLock lifecycle=new ReentrantLock();
    public DataflowG4NativeBoundary(DataflowScopeAdapter scopes,List<RootBinding> bindings,String issuer,String clientId,String credentialId,PrivateKey signingKey,Path exchange,Path state,Clock clock,JsonMapper json){
        this.scopes=Objects.requireNonNull(scopes);this.bindings=List.copyOf(bindings);this.issuer=Objects.requireNonNull(issuer);this.clientId=Objects.requireNonNull(clientId);this.credentialId=Objects.requireNonNull(credentialId);this.signingKey=Objects.requireNonNull(signingKey);this.exchange=exchange.toAbsolutePath().normalize();this.state=state.toAbsolutePath().normalize();this.clock=clock;this.json=json;
        if(!exchange.isAbsolute()||!state.isAbsolute()||this.exchange.equals(this.state)||!Set.of("Ed25519","EdDSA").contains(signingKey.getAlgorithm()))throw new IllegalArgumentException("Explicit independent native grant signer/storage required");
    }
    public <T>T read(HttpServletRequest request,DataflowScopeAdapter.RequestedScope requested,ReadPort<T> port){
        if(TransactionSynchronizationManager.isActualTransactionActive())throw failure(503,"DF_G4_NATIVE_TRANSACTION_OPEN");
        var before=scopes.resolveProof(request,requested);var candidates=bindings.stream().filter(b->b.caseId().equals(before.scope().caseId())&&b.week().equals(before.scope().weekStart())).toList();if(candidates.size()!=1)throw failure(503,"DF_G4_SCOPE_UNAVAILABLE");
        var context=new Context(candidates.getFirst().root(),before.scope(),clientId,credentialId);
        try{
            var dispatch=scopes.resolveProof(request,requested);if(!same(before,dispatch))throw failure(503,"DF_G4_SCOPE_DRIFT");
            publish(context,dispatch,false);
            if(TransactionSynchronizationManager.isActualTransactionActive())throw failure(503,"DF_G4_NATIVE_TRANSACTION_OPEN");
            T result=port.read(context);
            var after=scopes.resolveProof(request,requested);if(!same(before,after))throw failure(503,"DF_G4_SCOPE_DRIFT");return result;
        }catch(RuntimeException unavailable){try{publish(context,before,true);}catch(RuntimeException revokeFailure){unavailable.addSuppressed(new IllegalStateException("G4 grant invalidation unavailable"));}throw unavailable;}
    }
    private static boolean same(DataflowScopeAdapter.AuthorityProof a,DataflowScopeAdapter.AuthorityProof b){var x=a.scope();var y=b.scope();return x.subjectId().equals(y.subjectId())&&x.caseId().equals(y.caseId())&&x.termId().equals(y.termId())&&x.schoolId().equals(y.schoolId())&&x.enterpriseId().equals(y.enterpriseId())&&x.weekStart().equals(y.weekStart())&&a.caseVersion()==b.caseVersion()&&a.placementId().equals(b.placementId())&&a.placementVersion()==b.placementVersion()&&a.securityVersion()==b.securityVersion();}
    private void publish(Context context,DataflowScopeAdapter.AuthorityProof proof,boolean revoked){
        boolean held=false;try{
            if(!lifecycle.tryLock(2,java.util.concurrent.TimeUnit.SECONDS))throw failure(503,"DF_G4_GRANT_UNAVAILABLE");held=true;
            if(!Files.isDirectory(exchange,LinkOption.NOFOLLOW_LINKS)||!exchange.toRealPath().equals(exchange)||!Files.isDirectory(state,LinkOption.NOFOLLOW_LINKS)||!state.toRealPath().equals(state))throw failure(503,"DF_G4_GRANT_UNAVAILABLE");
            Path lockPath=state.resolve(context.root()+".lock"),counter=state.resolve(context.root()+".sequence");if(Files.isSymbolicLink(lockPath)||Files.isSymbolicLink(counter))throw failure(503,"DF_G4_GRANT_UNAVAILABLE");
            try(var channel=FileChannel.open(lockPath,StandardOpenOption.CREATE,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS);var lock=channel.tryLock()){
                if(lock==null)throw failure(503,"DF_G4_GRANT_UNAVAILABLE");if(Files.exists(counter)&&(!Files.isRegularFile(counter,LinkOption.NOFOLLOW_LINKS)||!counter.toRealPath().equals(counter)||Files.size(counter)>32))throw failure(503,"DF_G4_GRANT_UNAVAILABLE");long version=Files.exists(counter)?Long.parseLong(Files.readString(counter,StandardCharsets.US_ASCII)):0;if(version<0||version==Long.MAX_VALUE)throw failure(503,"DF_G4_GRANT_UNAVAILABLE");version++;
                Path sequence=Files.createTempFile(state,"sequence-",".tmp");byte[] sequenceBytes=Long.toString(version).getBytes(StandardCharsets.US_ASCII);try(var output=FileChannel.open(sequence,StandardOpenOption.WRITE)){ByteBuffer bytes=ByteBuffer.wrap(sequenceBytes);while(bytes.hasRemaining())output.write(bytes);output.force(true);}Files.move(sequence,counter,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
                var c=context.scope();var scope=json.createObjectNode().put("root",context.root().toString()).put("subject",c.subjectId().toString()).put("caseId",c.caseId().toString()).put("term",c.termId().toString()).put("school",c.schoolId().toString()).put("enterprise",c.enterpriseId().toString()).put("week",c.weekStart().toString());
                var body=json.createObjectNode().put("clientId",clientId).put("credentialId",credentialId).put("operation","WORK_PREVIEW").put("observedAt",c.observedAt().toString()).put("caseVersion",proof.caseVersion()).put("placementId",proof.placementId().toString()).put("placementVersion",proof.placementVersion()).put("securityVersion",proof.securityVersion());
                Instant now=clock.instant();var document=json.createObjectNode().put("format","g4-authority-v1").put("issuer",issuer).put("purpose","GATEWAY_GRANT").put("evidenceId",UUID.randomUUID().toString()).put("version",version).set("scope",scope).put("issuedAt",now.toString()).put("expiresAt",now.plusSeconds(20).toString()).put("revoked",revoked).set("body",body);
                byte[] payload=json.writeValueAsBytes(document);Signature signer=Signature.getInstance("Ed25519");signer.initSign(signingKey);signer.update(payload);byte[] envelope=json.writeValueAsBytes(json.createObjectNode().put("issuer",issuer).put("purpose","GATEWAY_GRANT").put("payload",Base64.getEncoder().encodeToString(payload)).put("signature",Base64.getEncoder().encodeToString(signer.sign())));
                Path temporary=Files.createTempFile(exchange,"grant-",".tmp"),destination=exchange.resolve("gateway_grant-"+context.root()+".json");if(Files.isSymbolicLink(destination))throw failure(503,"DF_G4_GRANT_UNAVAILABLE");Files.write(temporary,envelope);Files.move(temporary,destination,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            }
        }catch(InterruptedException interrupted){Thread.currentThread().interrupt();throw failure(503,"DF_G4_GRANT_UNAVAILABLE");}catch(Exception unavailable){throw failure(503,"DF_G4_GRANT_UNAVAILABLE");}finally{if(held)lifecycle.unlock();}
    }
}
