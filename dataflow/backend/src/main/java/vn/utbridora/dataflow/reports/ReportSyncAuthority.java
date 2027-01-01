package vn.utbridora.dataflow.reports;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;
import static vn.utbridora.dataflow.ingestion.SignedAuthorityDocuments.*;

/** Operation-bound 008 authority adapter. A read proof can never reserve a writer attempt. */
public final class ReportSyncAuthority implements ReportSyncService.Access {
    private final SignedAuthorityDocuments documents;
    private final JdbcTemplate jdbc;
    private final ServiceSecurityProperties registry;
    private final Clock clock;
    public ReportSyncAuthority(SignedAuthorityDocuments documents,JdbcTemplate jdbc,ServiceSecurityProperties registry,Clock clock) {
        this.documents=documents;this.jdbc=jdbc;this.registry=registry;this.clock=clock;
    }
    @Override public boolean permits(CurrentServiceGrants.VerifiedRequest r,boolean commandWrite) {
        if(r==null||r.target()==null||r.target().operation()!=ServiceOperation.REPORT_OBSERVATION
                ||!(r.scope() instanceof CurrentServiceGrants.GatewayScope supplied)||supplied.observedAt()==null)return false;
        var bound=withRequestWeek(r);var g=(CurrentServiceGrants.GatewayScope)bound.scope();
        var now=clock.instant();
        if(g.observedAt().isBefore(now.minus(registry.contextMaxAge()))||g.observedAt().isAfter(now.plus(registry.contextFutureSkew())))return false;
        boolean client=registry.clients().stream().anyMatch(c->c.enabled()&&c.kind()==ServiceOperation.PrincipalKind.GATEWAY
                &&c.clientId().equals(r.clientId())&&c.caseIds().contains(g.caseId())&&c.operations().contains(ServiceOperation.REPORT_OBSERVATION)
                &&c.credentials().stream().anyMatch(k->k.enabled()&&k.credentialId().equals(r.credentialId())&&k.expiresAt().isAfter(now)));
        if(!client)return false;
        try {
            var roots=jdbc.queryForList("SELECT * FROM source_connection WHERE kind='CASE_SCOPE' AND id=scope_key AND state='ACTIVE' AND subject_ref=? AND case_ref=? AND term_ref=? AND school_ref=? AND enterprise_ref=? AND week_start=?"+(TransactionSynchronizationManager.isActualTransactionActive()?" FOR SHARE":""),
                    g.subjectId().toString(),g.caseId().toString(),g.termId().toString(),g.schoolId().toString(),g.enterpriseId().toString(),g.requestedWeek());
            if(roots.isEmpty())return false;if(roots.size()!=1)throw IngestionFailure.unavailable();var root=roots.getFirst();
            var scope=new SignedAuthorityDocuments.Scope(UUID.fromString(root.get("id").toString()),g.subjectId(),g.caseId(),g.termId(),g.schoolId(),g.enterpriseId(),g.requestedWeek());
            var children=jdbc.queryForList("SELECT * FROM source_connection WHERE scope_key=? AND kind IN ('JOURNAL','TASK') AND state='ACTIVE' ORDER BY id"+(TransactionSynchronizationManager.isActualTransactionActive()?" FOR SHARE":""),scope.root().toString());
            if(children.size()!=2||children.stream().map(c->c.get("kind")).distinct().count()!=2)return false;
            for(var c:children) {
                if(!scope.root().toString().equals(c.get("parent_connection_id"))||!scope.subject().toString().equals(c.get("subject_ref"))
                        ||!scope.caseId().toString().equals(c.get("case_ref"))||!scope.term().toString().equals(c.get("term_ref"))
                        ||!scope.school().toString().equals(c.get("school_ref"))||!scope.enterprise().toString().equals(c.get("enterprise_ref"))
                        ||!scope.week().toString().equals(c.get("week_start").toString()))return false;
                new SignedSourceOwnership(documents).requireAccess(new JdbcIngestionAuthority.Connection(scope.root(),UUID.fromString(c.get("id").toString()),scope.subject(),scope.caseId(),scope.term(),scope.school(),scope.enterprise(),scope.week(),c.get("kind").toString(),(String)c.get("source_system"),(String)c.get("project_ref"),c.get("schema_version").toString(),root.get("rule_version").toString(),((Number)root.get("version")).longValue(),((Number)root.get("mapping_version")).longValue()));
            }
            var requestDocuments=documents.gatewayRequest(r.correlationId());var view=requestDocuments.read(Purpose.GATEWAY_GRANT,scope);requestDocuments.holdCurrent(view);var b=view.body();
            keys(b,Set.of("clientId","credentialId","operation","capability","observedAt","caseVersion","placementId","placementVersion","securityVersion","requestId"));
            String capability=string(b,"capability");
            if(commandWrite&&!capability.equals("SUBMISSION_WRITE")||!Set.of("READ","SUBMISSION_WRITE").contains(capability))return false;
            if(!r.correlationId().toString().equals(string(b,"requestId"))||!r.clientId().equals(string(b,"clientId"))||!r.credentialId().equals(string(b,"credentialId"))
                    ||!"REPORT_OBSERVATION".equals(string(b,"operation"))||!g.observedAt().equals(Instant.parse(string(b,"observedAt"))))return false;
            UUID.fromString(string(b,"placementId"));
            for(String key:List.of("caseVersion","placementVersion","securityVersion"))if(!b.path(key).isIntegralNumber()||!b.path(key).toString().matches("0|[1-9][0-9]{0,15}")||b.path(key).asLong()>9007199254740991L)return false;
            return true;
        }catch(IngestionFailure e){if(e.status()==403||e.status()==404)return false;throw e;}
        catch(RuntimeException unavailable){throw IngestionFailure.unavailable();}
    }
    /** Existing service filter carries a null week for 008. Resolve only through the signed request slot and current ROOT. */
    public CurrentServiceGrants.VerifiedRequest bindRequest(CurrentServiceGrants.VerifiedRequest request){
        var bound=withRequestWeek(request);if(!permits(bound,false))throw new IngestionFailure(404,"DF_PERMISSION_DENIED");return bound;
    }
    private CurrentServiceGrants.VerifiedRequest withRequestWeek(CurrentServiceGrants.VerifiedRequest request){
        if(request==null||request.target()==null||request.target().operation()!=ServiceOperation.REPORT_OBSERVATION||!(request.scope() instanceof CurrentServiceGrants.GatewayScope g))throw new IngestionFailure(404,"DF_PERMISSION_DENIED");
        if(g.requestedWeek()!=null)return request;
        try{
            var slot=documents.gatewayRequest(request.correlationId());var directory=slot.documentPath(Purpose.GATEWAY_GRANT,new UUID(0,0)).getParent();
            if(!java.nio.file.Files.isDirectory(directory,java.nio.file.LinkOption.NOFOLLOW_LINKS)||!directory.equals(directory.toRealPath()))throw IngestionFailure.unavailable();
            java.util.List<java.nio.file.Path> candidates;try(var files=java.nio.file.Files.list(directory)){candidates=files.filter(p->p.getFileName().toString().matches("gateway_grant-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\\.json")).limit(2).toList();}
            if(candidates.size()!=1)throw IngestionFailure.unavailable();String name=candidates.getFirst().getFileName().toString();UUID root=UUID.fromString(name.substring("gateway_grant-".length(),name.length()-5));
            var rows=jdbc.queryForList("SELECT week_start FROM source_connection WHERE id=? AND id=scope_key AND kind='CASE_SCOPE' AND state='ACTIVE' AND subject_ref=? AND case_ref=? AND term_ref=? AND school_ref=? AND enterprise_ref=?",root.toString(),g.subjectId().toString(),g.caseId().toString(),g.termId().toString(),g.schoolId().toString(),g.enterpriseId().toString());
            if(rows.size()!=1)throw new IngestionFailure(404,"DF_PERMISSION_DENIED");Object value=rows.getFirst().get("week_start");LocalDate week=value instanceof java.sql.Date date?date.toLocalDate():(LocalDate)value;
            var expected=new SignedAuthorityDocuments.Scope(root,g.subjectId(),g.caseId(),g.termId(),g.schoolId(),g.enterpriseId(),week);var signed=slot.read(Purpose.GATEWAY_GRANT,expected);slot.holdCurrent(signed);
            return new CurrentServiceGrants.VerifiedRequest(request.clientId(),request.credentialId(),request.target(),new CurrentServiceGrants.GatewayScope(g.subjectId(),g.caseId(),g.termId(),g.schoolId(),g.enterpriseId(),g.observedAt(),week),request.correlationId());
        }catch(IngestionFailure failure){throw failure;}catch(Exception unavailable){throw IngestionFailure.unavailable();}
    }
}
