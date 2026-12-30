package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import java.nio.file.*;import java.time.*;import java.util.*;
import static vn.utbridora.dataflow.ingestion.SignedAuthorityDocuments.*;

/** Explicit operator command, independent of ingest/raw. Uses existing work/audit tables; never auto-starts. */
public final class CatalogProvisioningService {
    public record Operator(UUID id,boolean enabled,Set<UUID> roots,Instant expiresAt,String verifier,long version){
        public Operator{roots=Set.copyOf(roots);if(id==null||expiresAt==null||verifier==null||!verifier.matches("\\$2[aby]\\$[0-9]{2}\\$[./A-Za-z0-9]{53}")||version<1)throw new IllegalArgumentException("Invalid operator grant");}
        @Override public String toString(){return "Operator[id="+id+", version="+version+"]";}
    }
    @FunctionalInterface public interface Operators{Optional<Operator> current(UUID id);}
    public record Result(boolean applied,boolean replay,int workCount,int journalBindings,long catalogVersion,long rootVersion){}
    private final JdbcTemplate jdbc;private final TransactionTemplate transactions;private final SignedAuthorityDocuments documents;private final Operators operators;private final Clock clock;private final Path archive;private final IngestionJson json;
    public CatalogProvisioningService(JdbcTemplate jdbc,DataSourceTransactionManager manager,SignedAuthorityDocuments documents,Operators operators,Clock clock,Path archive,IngestionJson json){
        if(jdbc.getDataSource()==null||jdbc.getDataSource()!=manager.getDataSource()||archive==null||!archive.isAbsolute())throw new IllegalArgumentException("Explicit isolated catalog configuration required");
        this.jdbc=jdbc;transactions=new TransactionTemplate(manager);transactions.setTimeout(30);this.documents=Objects.requireNonNull(documents);this.operators=Objects.requireNonNull(operators);this.clock=Objects.requireNonNull(clock);this.archive=archive.normalize();this.json=json;
    }
    public Result execute(UUID operatorId,char[] password,Scope scope,boolean apply,long expectedRootVersion){
        Operator operator=authorize(operatorId,password,scope.root());View view=documents.read(Purpose.CATALOG,scope);documents.checkCurrent(view);var body=view.body();
        keys(body,Set.of("operatorId","project","works","journalBindings"));if(!operatorId.toString().equals(string(body,"operatorId")))throw denied();String project=string(body,"project");if(project.codePointCount(0,project.length())>128)throw IngestionFailure.schema();
        if(!body.path("works").isArray()||body.path("works").size()>200||!body.path("journalBindings").isArray()||body.path("journalBindings").size()>1)throw IngestionFailure.schema();
        var keys=new HashSet<String>();for(var work:body.path("works")){keys(work,Set.of("workRef","title"));String ref=string(work,"workRef"),title=string(work,"title");if(ref.codePointCount(0,ref.length())>64||title.codePointCount(0,title.length())>200||!keys.add(ref))throw IngestionFailure.schema();}
        for(var binding:body.path("journalBindings")){keys(binding,Set.of("connectionId","project"));UUID.fromString(string(binding,"connectionId"));if(!project.equals(string(binding,"project")))throw IngestionFailure.schema();}
        return transactions.execute(status->{
            reauthorize(operator,scope.root());documents.holdCurrent(view);
            org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization(){@Override public void beforeCommit(boolean readOnly){reauthorize(operator,scope.root());}});
            var roots=jdbc.queryForList("SELECT * FROM source_connection WHERE id=? AND scope_key=? AND kind='CASE_SCOPE' AND state='ACTIVE'"+(apply?" FOR UPDATE":" FOR SHARE"),scope.root().toString(),scope.root().toString());
            if(roots.size()!=1)throw denied();var root=roots.getFirst();if(!rootMatches(root,scope))throw denied();long rootVersion=((Number)root.get("version")).longValue();
            var tasks=jdbc.queryForList("SELECT project_ref FROM source_connection WHERE scope_key=? AND kind='TASK' AND state='ACTIVE' FOR SHARE",String.class,scope.root().toString());if(tasks.size()!=1||!project.equals(tasks.getFirst()))throw conflict();
            var history=jdbc.queryForList("SELECT new_version,new_value_ref FROM audit_log WHERE scope_key=? AND event_type='CATALOG_PROVISIONED' ORDER BY new_version DESC",scope.root().toString());
            long latest=history.isEmpty()?0:((Number)history.getFirst().get("new_version")).longValue();
            if(view.version()<latest)throw conflict();if(view.version()==latest){if(!view.digest().equals(history.getFirst().get("new_value_ref")))throw conflict();return new Result(false,true,body.path("works").size(),body.path("journalBindings").size(),latest,rootVersion);}
            if((apply||expectedRootVersion>=0)&&rootVersion!=expectedRootVersion)throw conflict();
            // Versions may skip a rejected signed package; catalog mutation itself is additive in G4.
            if(!keys.containsAll(jdbc.queryForList("SELECT work_ref FROM work_item WHERE scope_key=?",String.class,scope.root().toString())))throw conflict();
            if(!history.isEmpty()){
                var prior=archivedBody(history.getFirst().get("new_value_ref").toString(),scope);
                for(var bound:prior.path("journalBindings")){boolean retained=false;for(var b:body.path("journalBindings"))if(b.equals(bound))retained=true;if(!retained)throw conflict();}
            }
            for(var work:body.path("works")){
                var existing=jdbc.queryForList("SELECT title FROM work_item WHERE scope_key=? AND week_start=? AND work_ref=? FOR SHARE",String.class,scope.root().toString(),scope.week(),string(work,"workRef"));
                if(existing.size()>1||!existing.isEmpty()&&!string(work,"title").equals(existing.getFirst()))throw conflict();
            }
            for(var binding:body.path("journalBindings")){
                var rows=jdbc.queryForList("SELECT project_ref FROM source_connection WHERE scope_key=? AND id=? AND kind='JOURNAL' AND state='ACTIVE' FOR SHARE",scope.root().toString(),string(binding,"connectionId"));
                if(rows.size()!=1)throw denied();Object before=rows.getFirst().get("project_ref");if(before!=null&&!project.equals(before))throw conflict();
                if(before==null&&jdbc.queryForObject("SELECT COUNT(*) FROM ingestion_batch WHERE scope_key=? AND connection_id=?",Long.class,scope.root().toString(),string(binding,"connectionId"))!=0)throw conflict();
            }
            if(!apply)return new Result(false,false,body.path("works").size(),body.path("journalBindings").size(),view.version(),rootVersion);
            archive(view); // immutable source provenance; a failed TX may leave a harmless archive orphan, never partial DB effect
            for(var work:body.path("works"))jdbc.update("""
                INSERT INTO work_item(id,scope_key,scope_connection_id,work_ref,week_start,title,selected_status,decision_version,resolution_state,selected)
                SELECT ?,?,?,?,?,?,'OPEN',0,'NONE',0 WHERE NOT EXISTS (SELECT 1 FROM work_item WHERE scope_key=? AND week_start=? AND work_ref=?)
                """,UUID.randomUUID().toString(),scope.root().toString(),scope.root().toString(),string(work,"workRef"),scope.week(),string(work,"title"),scope.root().toString(),scope.week(),string(work,"workRef"));
            for(var binding:body.path("journalBindings"))jdbc.update("UPDATE source_connection SET project_ref=?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND id=? AND kind='JOURNAL' AND project_ref IS NULL",project,scope.root().toString(),string(binding,"connectionId"));
            int changed=jdbc.update("UPDATE source_connection SET candidate_version=candidate_version+1,link_version=link_version+1,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND scope_key=? AND state='ACTIVE' AND version=?",scope.root().toString(),scope.root().toString(),rootVersion);if(changed!=1)throw conflict();
            jdbc.update("""
                INSERT INTO audit_log(id,scope_key,event_key,event_type,actor_type,actor_ref,resource_kind,resource_ref,correlation_id,event_at,outcome,old_version,new_version,new_value_ref,reason)
                VALUES (?,?,?,'CATALOG_PROVISIONED','OPERATOR',?,'CASE_SCOPE',?,?,UTC_TIMESTAMP(6),'SUCCESS',?,?,?,?)
                """,UUID.randomUUID().toString(),scope.root().toString(),UUID.randomUUID().toString(),operatorId.toString(),scope.root().toString(),UUID.randomUUID().toString(),latest,view.version(),view.digest(),"issuer="+view.issuer()+";evidence="+view.evidenceId()+";operatorGrant="+operator.version());
            reauthorize(operator,scope.root());
            return new Result(true,false,body.path("works").size(),body.path("journalBindings").size(),view.version(),rootVersion+1);
        });
    }
    /** Mandatory for new application links once authoritative catalog mode is enabled. Legacy tests use their old constructor. */
    public boolean permitsLinks(JdbcIngestionAuthority.Connection c){
        var rows=jdbc.queryForList("SELECT new_version,new_value_ref FROM audit_log WHERE scope_key=? AND event_type='CATALOG_PROVISIONED' ORDER BY new_version DESC LIMIT 1",c.scopeId().toString());if(rows.isEmpty())return false;
        var view=documents.read(Purpose.CATALOG,Scope.of(c));documents.holdCurrent(view);if(view.version()!=((Number)rows.getFirst().get("new_version")).longValue()||!view.digest().equals(rows.getFirst().get("new_value_ref")))throw IngestionFailure.unavailable();return true;
    }
    public void requireCurrentRead(Scope scope){
        var history=jdbc.queryForList("SELECT new_version,new_value_ref FROM audit_log WHERE scope_key=? AND event_type='CATALOG_PROVISIONED' ORDER BY new_version DESC LIMIT 1",scope.root().toString());
        if(history.isEmpty()){if(jdbc.queryForObject("SELECT COUNT(*) FROM work_item WHERE scope_key=?",Long.class,scope.root().toString())!=0)throw IngestionFailure.unavailable();return;}
        var view=documents.read(Purpose.CATALOG,scope);documents.holdCurrent(view);if(view.version()!=((Number)history.getFirst().get("new_version")).longValue()||!view.digest().equals(history.getFirst().get("new_value_ref")))throw IngestionFailure.unavailable();
    }
    private Operator authorize(UUID id,char[] password,UUID root){if(id==null||password==null||password.length<16||password.length>72)throw denied();var op=operators.current(id).orElseThrow(CatalogProvisioningService::denied);if(!op.enabled()||!op.roots().contains(root)||!clock.instant().isBefore(op.expiresAt())||!new BCryptPasswordEncoder().matches(java.nio.CharBuffer.wrap(password),op.verifier()))throw denied();return op;}
    private void reauthorize(Operator expected,UUID root){var current=operators.current(expected.id()).orElseThrow(CatalogProvisioningService::denied);if(!current.equals(expected)||!current.enabled()||!current.roots().contains(root)||!clock.instant().isBefore(current.expiresAt()))throw denied();}
    private void archive(View view){try{if(!Files.isDirectory(archive,LinkOption.NOFOLLOW_LINKS)||!archive.toRealPath().equals(archive))throw IngestionFailure.unavailable();Path file=archive.resolve(view.digest()+".json");byte[] bytes=view.signedEnvelope();try{Files.write(file,bytes,StandardOpenOption.CREATE_NEW);}catch(FileAlreadyExistsException existing){if(!json.tree(bytes).equals(json.tree(Files.readAllBytes(file))))throw IngestionFailure.unavailable();}}catch(java.io.IOException failure){throw IngestionFailure.unavailable();}}
    private tools.jackson.databind.JsonNode archivedBody(String digest,Scope expected){try{if(!digest.matches("[a-f0-9]{64}")||!archive.toRealPath().equals(archive))throw IngestionFailure.unavailable();Path file=archive.resolve(digest+".json");if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file)||Files.size(file)>32768)throw IngestionFailure.unavailable();var envelope=json.tree(Files.readAllBytes(file));byte[] payload=Base64.getDecoder().decode(string(envelope,"payload"));if(!ImmutableRawStore.sha256(payload).equals(digest))throw IngestionFailure.unavailable();var previous=json.tree(payload);if(!"CATALOG".equals(string(previous,"purpose"))||!SignedAuthorityDocuments.parseScope(previous.path("scope")).equals(expected))throw IngestionFailure.unavailable();return previous.path("body");}catch(Exception unavailable){throw IngestionFailure.unavailable();}}
    private static boolean rootMatches(Map<String,Object> r,Scope s){return s.subject().toString().equals(r.get("subject_ref"))&&s.caseId().toString().equals(r.get("case_ref"))&&s.term().toString().equals(r.get("term_ref"))&&s.school().toString().equals(r.get("school_ref"))&&s.enterprise().toString().equals(r.get("enterprise_ref"))&&s.week().toString().equals(r.get("week_start").toString());}
    private static IngestionFailure denied(){return new IngestionFailure(403,"DF_PERMISSION_DENIED");}
    private static IngestionFailure conflict(){return new IngestionFailure(409,"DF_VERSION_CONFLICT");}
}
