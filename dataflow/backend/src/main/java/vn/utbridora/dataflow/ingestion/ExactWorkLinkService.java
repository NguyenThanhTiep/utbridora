package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.dataflow.security.CurrentServiceGrants.VerifiedRequest;
import java.util.*;

/** G4 automatic links only to an existing canonical work. No manual decision or selection. */
public final class ExactWorkLinkService {
    private final JdbcTemplate jdbc;private final JdbcIngestionAuthority authority;private final TransactionTemplate tx;
    private final java.util.function.Predicate<JdbcIngestionAuthority.Connection> catalog;
    public ExactWorkLinkService(JdbcTemplate jdbc,JdbcIngestionAuthority authority,DataSourceTransactionManager manager){
        this(jdbc,authority,manager,null);
    }
    public ExactWorkLinkService(JdbcTemplate jdbc,JdbcIngestionAuthority authority,DataSourceTransactionManager manager,java.util.function.Predicate<JdbcIngestionAuthority.Connection> catalog){
        if(jdbc.getDataSource()==null||jdbc.getDataSource()!=manager.getDataSource())throw new IllegalArgumentException("One owned datasource required");
        this.jdbc=jdbc;this.authority=authority;tx=new TransactionTemplate(manager);
        this.catalog=catalog;
        tx.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRED);
        tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);tx.setTimeout(30);
    }
    public int linkCurrent(VerifiedRequest request){return tx.execute(status->{
        var c=authority.lockRoot(request,true);
        if(catalog!=null&&!catalog.test(c))return 0;
        var projects=jdbc.queryForList("SELECT DISTINCT project_ref FROM source_connection WHERE scope_key=? AND kind='TASK' AND state='ACTIVE'",String.class,c.scopeId().toString());
        if(projects.isEmpty())return 0;
        if(projects.size()!=1||projects.getFirst()==null||projects.getFirst().isBlank())throw IngestionFailure.unavailable();
        // Current complete generation per connection; an older late completion cannot become current.
        var results=jdbc.queryForList("""
            SELECT DISTINCT p.id,p.work_ref,p.normalized_status,p.activity_at,CAST(p.warning_codes AS CHAR) AS warning_codes,
              v.id AS source_version_id,v.connection_id,v.external_id,v.source_revision,v.payload_hash
            FROM source_record o JOIN processing_result p ON p.scope_key=o.scope_key AND p.source_version_id=o.source_version_id
            JOIN source_record v ON v.scope_key=p.scope_key AND v.id=p.source_version_id AND v.record_kind='SOURCE_VERSION'
            JOIN ingestion_batch b ON b.scope_key=o.scope_key AND b.connection_id=o.connection_id AND b.id=o.run_id
            JOIN source_connection child ON child.id=b.connection_id AND child.scope_key=b.scope_key
            WHERE o.scope_key=? AND o.record_kind='OCCURRENCE' AND o.occurrence_state IN ('VALID','DUPLICATE')
              AND child.state='ACTIVE' AND child.project_ref=? AND b.state='COMPLETE' AND p.primary_status IN ('VALID','UNMATCHED') AND p.processing_signature=?
              AND b.generation_no=(SELECT MAX(current_run.generation_no) FROM ingestion_batch current_run
                  WHERE current_run.scope_key=b.scope_key AND current_run.connection_id=b.connection_id AND current_run.state='COMPLETE')
            ORDER BY p.id
            """,c.scopeId().toString(),projects.getFirst(),ProcessingSignatures.current("nifi-v1",c.ruleVersion(),c.mappingVersion()));
        int created=0;
        var currentFacts=new ArrayList<WorkConflictProjection.Evidence>();var workByResult=new HashMap<UUID,String>();
        for(var result:results){
            if(result.get("warning_codes").toString().contains("EXCLUDED_WITH_REASON"))continue;
            var works=jdbc.queryForList("SELECT id,selected_status FROM work_item WHERE scope_key=? AND scope_connection_id=? AND week_start=? AND work_ref=? FOR UPDATE",c.scopeId().toString(),c.scopeId().toString(),c.week(),result.get("work_ref"));
            if(works.isEmpty())continue;if(works.size()!=1)throw IngestionFailure.manifest();var work=works.getFirst();
            UUID resultId=UUID.fromString(result.get("id").toString());workByResult.put(resultId,work.get("id").toString());
            // Both approved adapters explicitly map native status to the same work-status semantics.
            currentFacts.add(new WorkConflictProjection.Evidence(c.scopeId(),c.week(),projects.getFirst(),result.get("work_ref").toString(),resultId,
                    UUID.fromString(result.get("source_version_id").toString()),UUID.fromString(result.get("connection_id").toString()),
                    result.get("external_id").toString(),result.get("source_revision").toString(),result.get("payload_hash").toString(),
                    result.get("normalized_status").toString(),"DECLARED_WORK_STATUS",instant(result.get("activity_at")),true));
            var existing=jdbc.queryForList("SELECT work_id FROM work_evidence WHERE scope_key=? AND result_id=? AND link_state='ACTIVE' FOR UPDATE",c.scopeId().toString(),result.get("id"));
            if(!existing.isEmpty()){if(existing.size()!=1||!existing.getFirst().get("work_id").equals(work.get("id")))throw new IngestionFailure(409,"DF_VERSION_CONFLICT");continue;}
            UUID linkId=UUID.randomUUID();jdbc.update("""
                INSERT INTO work_evidence(id,scope_key,work_id,result_id,link_version,link_state,link_kind,selected,decision_version,decision,decided_at,conflict_codes,resolution_state)
                VALUES (?,?,?,?,1,'ACTIVE','EXACT',0,0,'LINK',UTC_TIMESTAMP(6),JSON_ARRAY(),'NONE')
                """,linkId.toString(),c.scopeId().toString(),work.get("id"),result.get("id"));created++;
            jdbc.update("""
                INSERT INTO audit_log(id,scope_key,event_key,event_type,actor_type,actor_ref,resource_kind,resource_ref,correlation_id,event_at,outcome)
                VALUES (?,?,?,'WORK_EVIDENCE_LINKED','SERVICE',?,'WORK_EVIDENCE',?,?,UTC_TIMESTAMP(6),'SUCCESS')
                """,UUID.randomUUID().toString(),c.scopeId().toString(),UUID.randomUUID().toString(),request.clientId(),linkId.toString(),request.correlationId().toString());
        }
        // Status facts remain per evidence. No automatic choice of winning status.
        int flags=0;
        for(var candidate:new WorkConflictProjection().project(c.scopeId(),c.week(),projects.getFirst(),currentFacts))for(var flag:candidate.flags())if(flag.code().equals("STATUS_CONFLICT")){
            String work=workByResult.get(flag.resultId());
            flags+=jdbc.update("UPDATE work_evidence SET conflict_group_key=?,conflict_codes=JSON_ARRAY_APPEND(conflict_codes,'$','STATUS_CONFLICT'),resolution_state='UNRESOLVED',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND work_id=? AND result_id=? AND link_state='ACTIVE' AND JSON_CONTAINS(conflict_codes,JSON_QUOTE('STATUS_CONFLICT'))=0", "work:"+work,c.scopeId().toString(),work,flag.resultId().toString());
        }
        flags+=jdbc.update("""
            UPDATE work_evidence l JOIN processing_result p ON p.scope_key=l.scope_key AND p.id=l.result_id
            JOIN source_record source ON source.scope_key=p.scope_key AND source.id=p.source_version_id
            SET l.conflict_group_key=CONCAT('work:',l.work_id),l.conflict_codes=JSON_ARRAY_APPEND(l.conflict_codes,'$','CONTENT_VARIANT'),
                l.resolution_state='UNRESOLVED',l.version=l.version+1,l.updated_at=UTC_TIMESTAMP(6)
            WHERE l.scope_key=? AND l.link_state='ACTIVE' AND JSON_CONTAINS(l.conflict_codes,JSON_QUOTE('CONTENT_VARIANT'))=0
              AND EXISTS (SELECT 1 FROM source_record other WHERE other.scope_key=source.scope_key AND other.connection_id=source.connection_id
                AND other.record_kind='SOURCE_VERSION' AND other.external_id=source.external_id AND other.source_revision=source.source_revision AND other.payload_hash<>source.payload_hash)
            """,c.scopeId().toString());
        if(flags>0)jdbc.update("""
            UPDATE work_item w SET resolution_state='UNRESOLVED',version=version+1,updated_at=UTC_TIMESTAMP(6)
            WHERE scope_key=? AND resolution_state='NONE' AND EXISTS(SELECT 1 FROM work_evidence l WHERE l.scope_key=w.scope_key AND l.work_id=w.id AND l.link_state='ACTIVE' AND l.resolution_state='UNRESOLVED')
            """,c.scopeId().toString());
        if(flags>0)jdbc.update("""
            INSERT INTO audit_log(id,scope_key,event_key,event_type,actor_type,actor_ref,resource_kind,resource_ref,correlation_id,event_at,outcome)
            VALUES (?,?,?,'VALIDATION_COMPLETED','SERVICE',?,'CASE_SCOPE',?,?,UTC_TIMESTAMP(6),'SUCCESS')
            """,UUID.randomUUID().toString(),c.scopeId().toString(),UUID.randomUUID().toString(),request.clientId(),c.scopeId().toString(),request.correlationId().toString());
        if(created>0||flags>0){int changed=jdbc.update("UPDATE source_connection SET link_version=link_version+1,candidate_version=candidate_version+1,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND scope_key=? AND kind='CASE_SCOPE' AND state='ACTIVE' AND version=?",c.scopeId().toString(),c.scopeId().toString(),c.rootVersion());if(changed!=1)throw new IngestionFailure(409,"DF_VERSION_CONFLICT");}
        return created;
    });}
    private static java.time.Instant instant(Object value){if(value==null)return null;if(value instanceof java.sql.Timestamp time)return time.toInstant();if(value instanceof java.time.LocalDateTime time)return time.toInstant(java.time.ZoneOffset.UTC);throw IngestionFailure.unavailable();}
}
