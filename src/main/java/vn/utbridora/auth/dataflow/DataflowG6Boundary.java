package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.file.*;
import java.security.*;
import java.time.*;
import java.util.*;
import tools.jackson.databind.json.JsonMapper;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** CR-G6-001: operation-bound 008 proof using the existing current native authority. */
public final class DataflowG6Boundary {
    public record Context(UUID root,DataflowScopeAdapter.AuthorityProof authority,UUID correlation) {public DataflowScopeAdapter.VerifiedScope scope(){return authority.scope();}}
    @FunctionalInterface public interface Port<T>{T call(Context context)throws Exception;}
    private final DataflowScopeAdapter scopes;
    private final DataflowG5GatewayConfiguration.Settings settings;
    private final PrivateKey key;
    private final Clock clock;
    private final JsonMapper json=JsonMapper.builder().build();
    public DataflowG6Boundary(DataflowScopeAdapter scopes,DataflowG5GatewayConfiguration.Settings settings,PrivateKey key,Clock clock){this.scopes=scopes;this.settings=settings;this.key=key;this.clock=clock;}
    public <T>T observe(HttpServletRequest request,DataflowScopeAdapter.RequestedScope selected,boolean command,Port<T> port) {
        var before=current(request,selected,command);var bindings=settings.bindings().stream().filter(b->b.caseId().equals(selected.caseId())&&b.week().equals(selected.weekStart())).toList();if(bindings.size()!=1)throw failure(404,"RESOURCE_NOT_FOUND");
        var context=new Context(bindings.getFirst().root(),before,UUID.randomUUID());
        try {recheck(request,selected,command,before);publish(context,command,false);
            if(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())throw failure(503,"DF_NATIVE_TRANSACTION_OPEN");
            T result=port.call(context);recheck(request,selected,command,before);return result;
        }catch(RuntimeException e){invalidate(context,command);throw e;}catch(Exception e){invalidate(context,command);if(e instanceof InterruptedException)Thread.currentThread().interrupt();throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");}
    }
    public DataflowScopeAdapter.AuthorityProof current(HttpServletRequest request,DataflowScopeAdapter.RequestedScope scope,boolean command){return command?scopes.resolveSubmissionProof(request,scope):scopes.resolveProof(request,scope);}
    public void recheck(HttpServletRequest request,DataflowScopeAdapter.RequestedScope selected,boolean command,DataflowScopeAdapter.AuthorityProof before){if(!same(before,current(request,selected,command)))throw failure(503,"DF_G6_SCOPE_DRIFT");}
    static boolean same(DataflowScopeAdapter.AuthorityProof a,DataflowScopeAdapter.AuthorityProof b){var x=a.scope();var y=b.scope();return a.caseVersion()==b.caseVersion()&&a.placementVersion()==b.placementVersion()&&a.securityVersion()==b.securityVersion()&&a.placementId().equals(b.placementId())&&x.subjectId().equals(y.subjectId())&&x.caseId().equals(y.caseId())&&x.termId().equals(y.termId())&&x.schoolId().equals(y.schoolId())&&x.enterpriseId().equals(y.enterpriseId())&&x.weekStart().equals(y.weekStart());}
    private void invalidate(Context c,boolean command){try{publish(c,command,true);}catch(RuntimeException ignored){/* A failed request never returns cached success. */}}
    private void publish(Context c,boolean command,boolean revoked) {
        try {Path exchange=settings.exchange();if(!Files.isDirectory(exchange,LinkOption.NOFOLLOW_LINKS)||!exchange.equals(exchange.toRealPath()))throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");Path directory=exchange.resolve("g5-request-"+c.correlation());if(!Files.exists(directory))Files.createDirectory(directory);if(!directory.equals(directory.toRealPath())||Files.isSymbolicLink(directory))throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");
            var s=c.scope();var scope=json.createObjectNode().put("root",c.root().toString()).put("subject",s.subjectId().toString()).put("caseId",s.caseId().toString()).put("term",s.termId().toString()).put("school",s.schoolId().toString()).put("enterprise",s.enterpriseId().toString()).put("week",s.weekStart().toString());
            var body=json.createObjectNode().put("clientId",settings.clientId()).put("credentialId",settings.credentialId()).put("operation","REPORT_OBSERVATION").put("capability",command?"SUBMISSION_WRITE":"READ").put("requestId",c.correlation().toString()).put("observedAt",s.observedAt().toString()).put("caseVersion",c.authority().caseVersion()).put("placementId",c.authority().placementId().toString()).put("placementVersion",c.authority().placementVersion()).put("securityVersion",c.authority().securityVersion());Instant now=clock.instant();
            var document=json.createObjectNode().put("format","g4-authority-v1").put("issuer",settings.issuer()).put("purpose","GATEWAY_GRANT").put("evidenceId",UUID.randomUUID().toString()).put("version",revoked?2:1).set("scope",scope).put("issuedAt",now.toString()).put("expiresAt",now.plusSeconds(20).toString()).put("revoked",revoked).set("body",body);
            byte[] payload=json.writeValueAsBytes(document);var signer=Signature.getInstance("Ed25519");signer.initSign(key);signer.update(payload);byte[] envelope=json.writeValueAsBytes(json.createObjectNode().put("issuer",settings.issuer()).put("purpose","GATEWAY_GRANT").put("payload",Base64.getEncoder().encodeToString(payload)).put("signature",Base64.getEncoder().encodeToString(signer.sign())));
            Path target=directory.resolve("gateway_grant-"+c.root()+".json");if(Files.isSymbolicLink(target))throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");Path temporary=Files.createTempFile(directory,"grant-",".tmp");Files.write(temporary,envelope);Files.move(temporary,target,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }catch(Exception invalid){throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");}
    }
}
