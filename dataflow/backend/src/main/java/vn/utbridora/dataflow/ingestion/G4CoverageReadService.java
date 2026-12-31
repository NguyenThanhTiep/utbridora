package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.dataflow.security.*;
import java.time.*;
import java.util.*;

/** Existing-contract G4 read model for G5; no endpoint, PREVIEW, confirmation or snapshot writer. */
public final class G4CoverageReadService {
    public record VersionVector(long candidateVersion,long mappingVersion,long linkVersion,long coverageVersion,String ruleVersion){}
    public record Projection(UUID scope,CurrentServiceGrants.GatewayScope context,VersionVector versions,
                             Map<String,SourceCoverageProjection.Source> sources,List<Map<String,Object>> results,
                             List<Map<String,Object>> works,List<Map<String,Object>> links,List<Map<String,Object>> occurrences,Map<String,Long> counters,
                             Instant lastReceivedAt,Instant lastSuccessfulProcessingAt,Instant lastFeedbackSynchronizationAt,
                             boolean sourcesComplete,List<String> warnings) {
        public Projection{sources=Map.copyOf(sources);results=results.stream().map(m->Collections.unmodifiableMap(new LinkedHashMap<>(m))).toList();works=works.stream().map(m->Collections.unmodifiableMap(new LinkedHashMap<>(m))).toList();links=links.stream().map(m->Collections.unmodifiableMap(new LinkedHashMap<>(m))).toList();occurrences=occurrences.stream().map(m->Collections.unmodifiableMap(new LinkedHashMap<>(m))).toList();counters=Map.copyOf(counters);warnings=List.copyOf(warnings);}
    }
    private final JdbcTemplate jdbc;private final CurrentServiceGrants grants;private final TransactionTemplate tx;
    private final CatalogProvisioningService catalog;
    public G4CoverageReadService(JdbcTemplate jdbc,CurrentServiceGrants grants,DataSourceTransactionManager manager){this(jdbc,grants,manager,null);}
    public G4CoverageReadService(JdbcTemplate jdbc,CurrentServiceGrants grants,DataSourceTransactionManager manager,CatalogProvisioningService catalog){this.jdbc=jdbc;this.grants=Objects.requireNonNull(grants);this.catalog=catalog;tx=new TransactionTemplate(manager);tx.setReadOnly(true);tx.setTimeout(10);}
    public Projection read(CurrentServiceGrants.VerifiedRequest request){
        if(request==null||request.target()==null||request.target().operation()!=ServiceOperation.WORK_PREVIEW||!(request.scope() instanceof CurrentServiceGrants.GatewayScope))throw new IngestionFailure(404,"DF_PERMISSION_DENIED");
        var requested=(CurrentServiceGrants.GatewayScope)request.scope();
        if(requested.subjectId()==null||requested.caseId()==null||requested.termId()==null||requested.schoolId()==null||requested.enterpriseId()==null||requested.requestedWeek()==null||requested.observedAt()==null||requested.requestedWeek().getDayOfWeek()!=DayOfWeek.MONDAY)throw IngestionFailure.schema();
        authorize(request);
        return tx.execute(status->{
            authorize(request);var c=(CurrentServiceGrants.GatewayScope)request.scope();
            var roots=jdbc.queryForList("""
                SELECT id,candidate_version,mapping_version,link_version,coverage_version,rule_version FROM source_connection
                WHERE kind='CASE_SCOPE' AND id=scope_key AND state='ACTIVE' AND subject_ref=? AND case_ref=?
                  AND term_ref=? AND school_ref=? AND enterprise_ref=? AND week_start=? FOR SHARE
                """,c.subjectId().toString(),c.caseId().toString(),c.termId().toString(),c.schoolId().toString(),c.enterpriseId().toString(),c.requestedWeek());
            if(roots.size()!=1)throw new IngestionFailure(404,"DF_PERMISSION_DENIED");var root=roots.getFirst();String scope=root.get("id").toString();
            if(catalog!=null)catalog.requireCurrentRead(new SignedAuthorityDocuments.Scope(UUID.fromString(scope),c.subjectId(),c.caseId(),c.termId(),c.schoolId(),c.enterpriseId(),c.requestedWeek()));
            var children=jdbc.queryForList("SELECT id,kind FROM source_connection WHERE scope_key=? AND kind IN ('JOURNAL','TASK') AND state='ACTIVE' ORDER BY kind FOR SHARE",scope);
            var policy=new SourceCoverageProjection();var sources=new LinkedHashMap<String,SourceCoverageProjection.Source>();var warnings=new ArrayList<String>();
            for(String kind:List.of("JOURNAL","TASK")){
                var same=children.stream().filter(row->kind.equals(row.get("kind"))).toList();if(same.size()>1)throw IngestionFailure.unavailable();
                var runs=new ArrayList<SourceCoverageProjection.Run>();boolean rawAvailable=true,semanticProofCurrent=true;
                if(!same.isEmpty()){
                    var rows=jdbc.queryForList("""
                        SELECT b.generation_no,b.state,b.record_count,b.chunk_count,b.terminal_count,b.updated_at,b.rule_version AS run_rule_version,
                          (SELECT COUNT(*) FROM ingest_receipt r WHERE r.scope_key=b.scope_key AND r.run_id=b.id AND r.receipt_kind='PREPARE') AS prepares,
                          (SELECT MAX(r.committed_at) FROM ingest_receipt r WHERE r.scope_key=b.scope_key AND r.run_id=b.id AND r.receipt_kind='PREPARE') AS received,
                          (SELECT COUNT(*) FROM ingest_receipt r WHERE r.scope_key=b.scope_key AND r.run_id=b.id AND r.receipt_kind='CHUNK') AS chunks,
                          (SELECT COALESCE(SUM(r.terminal_count),0) FROM ingest_receipt r WHERE r.scope_key=b.scope_key AND r.run_id=b.id AND r.receipt_kind='CHUNK') AS receipt_terminal,
                          (SELECT COUNT(*) FROM source_record raw WHERE raw.scope_key=b.scope_key AND raw.run_id=b.id AND raw.record_kind='RAW_FILE' AND raw.availability='MISSING_CONTENT') AS unavailable,
                          (SELECT COUNT(*) FROM source_record occurrence WHERE occurrence.scope_key=b.scope_key AND occurrence.run_id=b.id AND occurrence.record_kind='OCCURRENCE'
                            AND EXISTS(SELECT 1 FROM processing_result current_result WHERE current_result.scope_key=occurrence.scope_key AND current_result.processing_signature=?
                              AND ((occurrence.occurrence_state='INVALID' AND current_result.occurrence_id=occurrence.id)
                                OR (occurrence.occurrence_state IN ('VALID','DUPLICATE') AND current_result.source_version_id=occurrence.source_version_id)))) AS current_results
                        FROM ingestion_batch b WHERE b.scope_key=? AND b.connection_id=? ORDER BY b.generation_no
                        """,ProcessingSignatures.current("nifi-v1",root.get("rule_version").toString(),n(root,"mapping_version")),scope,same.getFirst().get("id"));
                    for(var row:rows){Integer records=row.get("record_count")==null?null:((Number)row.get("record_count")).intValue();boolean complete="COMPLETE".equals(row.get("state"));
                        boolean receipts=records!=null&&n(row,"chunks")==n(row,"chunk_count")&&n(row,"receipt_terminal")==n(row,"terminal_count");
                        runs.add(new SourceCoverageProjection.Run(n(row,"generation_no"),row.get("state").toString(),records,(int)n(row,"terminal_count"),n(row,"prepares")==1,receipts,instant(row.get("received")),complete?instant(row.get("updated_at")):null));
                        if(complete)semanticProofCurrent=records!=null&&n(row,"current_results")==records&&Objects.equals(ProcessingSignatures.qualityRule(row.get("run_rule_version").toString()),ProcessingSignatures.qualityRule(root.get("rule_version").toString()));
                        if(!rows.isEmpty()&&row==rows.getLast())rawAvailable=n(row,"unavailable")==0;
                    }
                }
                var source=policy.source(runs,true,rawAvailable,semanticProofCurrent);sources.put(kind,source);warnings.addAll(source.warnings());
            }
            var results=jdbc.queryForList("""
                SELECT DISTINCT p.id,p.source_version_id,p.work_ref,p.title,p.normalized_status,p.activity_at,p.primary_status,CAST(p.warning_codes AS CHAR) AS warning_codes,p.processing_signature
                FROM processing_result p JOIN source_record o ON o.scope_key=p.scope_key AND o.source_version_id=p.source_version_id
                JOIN ingestion_batch b ON b.id=o.run_id AND b.scope_key=o.scope_key
                JOIN source_connection current_child ON current_child.id=b.connection_id AND current_child.scope_key=b.scope_key AND current_child.state='ACTIVE'
                WHERE p.scope_key=? AND p.target_kind='SOURCE_VERSION' AND b.state='COMPLETE'
                  AND p.processing_signature=? AND b.generation_no=(SELECT MAX(newest.generation_no) FROM ingestion_batch newest
                    WHERE newest.scope_key=b.scope_key AND newest.connection_id=b.connection_id AND newest.state='COMPLETE') ORDER BY p.id
                """,scope,ProcessingSignatures.current("nifi-v1",root.get("rule_version").toString(),n(root,"mapping_version")));
            var ids=results.stream().map(row->row.get("id").toString()).collect(java.util.stream.Collectors.toSet());
            var links=jdbc.queryForList("SELECT id,work_id,result_id,link_version,link_kind,selected,decision_version,conflict_group_key,conflict_codes,resolution_state FROM work_evidence WHERE scope_key=? AND link_state='ACTIVE' ORDER BY id",scope).stream().filter(row->ids.contains(row.get("result_id").toString())).toList();
            var works=jdbc.queryForList("SELECT id,work_ref,week_start,version,selected_status,selected,decision_version,resolution_state FROM work_item WHERE scope_key=? ORDER BY work_ref,id",scope);
            var occurrences=jdbc.queryForList("""
                SELECT o.id,o.connection_id,o.run_id,o.raw_file_id,o.source_version_id,o.ordinal,o.physical_start_line,o.json_pointer,o.occurrence_state,
                       CAST(p.field_errors AS CHAR) AS field_errors
                FROM source_record o JOIN ingestion_batch b ON b.id=o.run_id AND b.scope_key=o.scope_key
                JOIN source_connection current_child ON current_child.id=b.connection_id AND current_child.scope_key=b.scope_key AND current_child.state='ACTIVE'
                LEFT JOIN processing_result p ON p.scope_key=o.scope_key AND p.occurrence_id=o.id AND p.processing_signature=?
                WHERE o.scope_key=? AND o.record_kind='OCCURRENCE' AND b.state='COMPLETE'
                  AND b.generation_no=(SELECT MAX(newest.generation_no) FROM ingestion_batch newest
                    WHERE newest.scope_key=b.scope_key AND newest.connection_id=b.connection_id AND newest.state='COMPLETE')
                ORDER BY o.connection_id,o.ordinal
                """,ProcessingSignatures.current("nifi-v1",root.get("rule_version").toString(),n(root,"mapping_version")),scope);
            var counters=Map.of("occurrences",(long)occurrences.size(),"sourceVersions",(long)results.size(),"links",(long)links.size(),"linkedWorks",links.stream().map(row->row.get("work_id")).distinct().count(),"duplicates",occurrences.stream().filter(row->"DUPLICATE".equals(row.get("occurrence_state"))).count(),"invalid",occurrences.stream().filter(row->"INVALID".equals(row.get("occurrence_state"))).count());
            Instant feedback=instant(jdbc.queryForObject("SELECT MAX(last_successful_sync_at) FROM report_sync WHERE scope_key=? AND record_kind IN ('DELIVERY','CURRENT','SUBMITTED','REVIEW')",Object.class,scope));
            authorize(request);
            return new Projection(UUID.fromString(scope),c,new VersionVector(n(root,"candidate_version"),n(root,"mapping_version"),n(root,"link_version"),n(root,"coverage_version"),root.get("rule_version").toString()),sources,results,works,links,occurrences,counters,
                    sources.values().stream().map(SourceCoverageProjection.Source::lastReceivedAt).filter(Objects::nonNull).max(Instant::compareTo).orElse(null),sources.values().stream().map(SourceCoverageProjection.Source::lastSuccessfulProcessingAt).filter(Objects::nonNull).max(Instant::compareTo).orElse(null),feedback,sources.values().stream().allMatch(SourceCoverageProjection.Source::businessComplete),warnings);
        });
    }
    private void authorize(CurrentServiceGrants.VerifiedRequest request){boolean permitted;try{permitted=grants.permits(request);}catch(RuntimeException unavailable){throw IngestionFailure.unavailable();}if(!permitted)throw new IngestionFailure(404,"DF_PERMISSION_DENIED");}
    private static long n(Map<String,Object> row,String key){var v=row.get(key);return v==null?0:((Number)v).longValue();}
    private static Instant instant(Object value){if(value==null)return null;if(value instanceof java.sql.Timestamp ts)return ts.toInstant();if(value instanceof LocalDateTime time)return time.toInstant(ZoneOffset.UTC);throw IngestionFailure.unavailable();}
}
