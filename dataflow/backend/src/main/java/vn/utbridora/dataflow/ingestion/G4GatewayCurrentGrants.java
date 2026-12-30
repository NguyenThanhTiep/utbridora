package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.dataflow.security.*;
import java.time.*;import java.util.*;
import static vn.utbridora.dataflow.ingestion.SignedAuthorityDocuments.*;

/** Native-issued, purpose-specific AUTH-D proof plus live local scope and service grants. No native DB access. */
public final class G4GatewayCurrentGrants implements CurrentServiceGrants {
    private final SignedAuthorityDocuments documents;private final JdbcTemplate jdbc;private final ServiceSecurityProperties registry;private final Clock clock;
    public G4GatewayCurrentGrants(SignedAuthorityDocuments documents,JdbcTemplate jdbc,ServiceSecurityProperties registry,Clock clock){this.documents=Objects.requireNonNull(documents);this.jdbc=Objects.requireNonNull(jdbc);this.registry=Objects.requireNonNull(registry);this.clock=Objects.requireNonNull(clock);}
    @Override public boolean permits(VerifiedRequest request){
        if(request==null||request.target()==null||request.target().operation()!=ServiceOperation.WORK_PREVIEW||!(request.scope() instanceof GatewayScope g)||g.subjectId()==null||g.caseId()==null||g.termId()==null||g.schoolId()==null||g.enterpriseId()==null||g.requestedWeek()==null||g.observedAt()==null)return false;
        var now=clock.instant();if(g.observedAt().isAfter(now.plus(registry.contextFutureSkew()))||g.observedAt().isBefore(now.minus(registry.contextMaxAge())))return false;
        boolean service=registry.clients().stream().anyMatch(client->client.enabled()&&client.kind()==ServiceOperation.PrincipalKind.GATEWAY&&client.clientId().equals(request.clientId())&&client.operations().contains(ServiceOperation.WORK_PREVIEW)&&client.caseIds().contains(g.caseId())&&client.credentials().stream().anyMatch(key->key.enabled()&&key.credentialId().equals(request.credentialId())&&key.expiresAt().isAfter(now)));
        if(!service)return false;
        try{
            var roots=jdbc.queryForList("SELECT id FROM source_connection WHERE kind='CASE_SCOPE' AND id=scope_key AND state='ACTIVE' AND subject_ref=? AND case_ref=? AND term_ref=? AND school_ref=? AND enterprise_ref=? AND week_start=?"+(TransactionSynchronizationManager.isActualTransactionActive()?" FOR SHARE":""),String.class,g.subjectId().toString(),g.caseId().toString(),g.termId().toString(),g.schoolId().toString(),g.enterpriseId().toString(),g.requestedWeek());
            if(roots.isEmpty())return false;if(roots.size()!=1)throw IngestionFailure.unavailable();
            var scope=new SignedAuthorityDocuments.Scope(UUID.fromString(roots.getFirst()),g.subjectId(),g.caseId(),g.termId(),g.schoolId(),g.enterpriseId(),g.requestedWeek());var view=documents.read(Purpose.GATEWAY_GRANT,scope);documents.holdCurrent(view);
            var body=view.body();keys(body,Set.of("clientId","credentialId","operation","observedAt","caseVersion","placementId","placementVersion","securityVersion"));
            if(!string(body,"clientId").equals(request.clientId())||!string(body,"credentialId").equals(request.credentialId())||!"WORK_PREVIEW".equals(string(body,"operation"))||!g.observedAt().equals(Instant.parse(string(body,"observedAt"))))return false;
            UUID.fromString(string(body,"placementId"));for(String key:List.of("caseVersion","placementVersion","securityVersion"))if(!body.path(key).isIntegralNumber()||body.path(key).asLong()<0)throw IngestionFailure.unavailable();
            return true;
        }catch(IngestionFailure e){if(e.status()==403||e.status()==404)return false;throw e;}catch(RuntimeException e){throw IngestionFailure.unavailable();}
    }
}
