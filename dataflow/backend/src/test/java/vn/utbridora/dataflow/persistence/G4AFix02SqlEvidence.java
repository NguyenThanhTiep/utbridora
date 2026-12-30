package vn.utbridora.dataflow.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.utbridora.dataflow.ingestion.IngestionJson;
import java.nio.file.*;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** Fresh FIX02 observer only. No automatic execution or runtime opt-in. */
final class G4AFix02SqlEvidence {
    static final List<String> TABLES=List.of("source_connection","source_identity","ingestion_batch","source_record",
            "processing_result","work_item","work_evidence","confirmed_weekly_snapshot","ingest_receipt","audit_log","report_sync");
    private final JdbcTemplate observer;
    private final org.springframework.transaction.support.TransactionTemplate readTransactions;
    private final Path output;
    private final IngestionJson json=new IngestionJson();

    G4AFix02SqlEvidence(G4FinalTestTarget target,Path output,String password)throws Exception{
        String attempt=System.getenv("DF_G4A_SQL_ATTEMPT");if(attempt==null||!attempt.matches("[0-9]{2}"))throw new IllegalArgumentException("G4-FINAL explicit attempt required");
        this.output=output.resolve("sql-observer-"+attempt);Files.createDirectory(this.output);observer=new JdbcTemplate(target.source("df_g4a_observer",password));readTransactions=transactions(observer);
        Files.write(this.output.resolve("identity-tls.json"),json.bytes(Map.of("phase","G4-FINAL","role",target.role.name(),"serverUuid",target.serverUuid.toString(),"tls",observer.queryForMap("SHOW SESSION STATUS LIKE 'Ssl_cipher'"),"encryption","REQUIRED","caVerification",false,"hostnameVerification",false)),StandardOpenOption.CREATE_NEW);
    }

    G4AFix02SqlEvidence(G4ATestTarget target,Path output,String password) throws Exception {
        String attempt=System.getenv("DF_G4A_SQL_ATTEMPT");
        if(attempt==null||!attempt.matches("[0-9]{2}"))throw new IllegalArgumentException("Explicit attempt required");
        this.output=output.resolve("sql-observer-"+attempt);Files.createDirectory(this.output);
        observer=new JdbcTemplate(target.source("df_g4a_observer",password));
        readTransactions=transactions(observer);
        var tls=observer.queryForMap("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
        Files.write(this.output.resolve("identity-tls.json"),json.bytes(Map.of("serverUuid",target.serverUuid.toString(),"tls",tls,"encryption","REQUIRED","caVerification",false,"hostnameVerification",false)),StandardOpenOption.CREATE_NEW);
    }

    G4AFix02SqlEvidence(DataflowDatabaseTarget target,Path output,String password) throws Exception {
        String attempt=System.getenv("DF_G4A_SQL_ATTEMPT");
        if(attempt==null||!attempt.matches("[0-9]{2}"))throw new IllegalArgumentException("Explicit FIX02 attempt required");
        this.output=output.resolve("sql-observer-"+attempt);Files.createDirectory(this.output);
        var source=new DriverManagerDataSource(target.jdbcUrl(),"df_g4a_observer",password) {
            @Override protected java.sql.Connection getConnectionFromDriver(Properties credentials) throws java.sql.SQLException {
                java.sql.Connection connection=null;
                try {
                    connection=super.getConnectionFromDriver(credentials);
                    try(var statement=connection.prepareStatement("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port");var row=statement.executeQuery()) {
                        if(!row.next()||!target.serverUuid().toString().equals(row.getString(1))
                                ||!DataflowDatabaseTarget.SCHEMA.equals(row.getString(2))
                                ||!"df_g4a_observer@%".equals(row.getString(3))||row.getInt(4)!=3306) {
                            throw new java.sql.SQLNonTransientConnectionException("Unverified FIX02 observer target","08004");
                        }
                    }
                    try(var statement=connection.prepareStatement("SHOW SESSION STATUS LIKE 'Ssl_cipher'");var row=statement.executeQuery()) {
                        if(!row.next()||row.getString(2)==null||row.getString(2).isBlank()) {
                            throw new java.sql.SQLNonTransientConnectionException("FIX02 observer requires TLS","08004");
                        }
                    }
                    return connection;
                } catch(java.sql.SQLException failure) {
                    if(connection!=null)try{connection.close();}catch(java.sql.SQLException ignored){}
                    throw new java.sql.SQLNonTransientConnectionException("FIX02 observer identity or TLS check failed",failure.getSQLState(),failure.getErrorCode());
                }
            }
        };
        observer=new JdbcTemplate(source);
        readTransactions=transactions(observer);
        var identity=observer.queryForMap("SELECT @@server_uuid AS server_uuid,DATABASE() AS schema_name,CURRENT_USER() AS account,@@port AS port");
        assertEquals(target.serverUuid().toString(),identity.get("server_uuid"));
        assertEquals(DataflowDatabaseTarget.SCHEMA,identity.get("schema_name"));
        assertEquals("df_g4a_observer@%",identity.get("account"));assertEquals(3306,((Number)identity.get("port")).intValue());
        var tls=observer.queryForMap("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
        assertFalse(tls.get("Value").toString().isBlank());
        Files.write(this.output.resolve("identity-tls.json"),json.bytes(Map.of("at",Instant.now().toString(),"identity",identity,"tls",tls,
                "encryption","REQUIRED","caVerification",false,"hostnameVerification",false)),StandardOpenOption.CREATE_NEW);
    }

    Map<String,Object> vector(UUID scope) throws Exception {
        return consistent(()->vectorInside(scope));
    }
    private static org.springframework.transaction.support.TransactionTemplate transactions(JdbcTemplate jdbc){
        var tx=new org.springframework.transaction.support.TransactionTemplate(new org.springframework.jdbc.datasource.DataSourceTransactionManager(Objects.requireNonNull(jdbc.getDataSource())));
        tx.setReadOnly(true);tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);tx.setTimeout(30);return tx;
    }
    private <T>T consistent(java.util.concurrent.Callable<T> operation){return readTransactions.execute(status->{try{return operation.call();}catch(RuntimeException failure){throw failure;}catch(Exception failure){throw new IllegalStateException("Observer read failed",failure);}});}
    private Map<String,Object> vectorInside(UUID scope) throws Exception {
        var vector=new TreeMap<String,Object>();
        for(String table:TABLES){
            var rows=observer.queryForList("SELECT * FROM "+table+" WHERE scope_key=? ORDER BY id",scope.toString());
            var canonical=new ArrayList<Map<String,String>>();
            for(var row:rows){var safe=new TreeMap<String,String>();row.forEach((k,v)->safe.put(k,v==null?null:v instanceof byte[] b?HexFormat.of().formatHex(b):v.toString()));canonical.add(safe);}
            vector.put(table,Map.of("rows",rows.size(),"sha256",HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.bytes(canonical)))));
        }
        return vector;
    }

    void capture(String method,String stage,UUID scope) throws Exception {
        consistent(()->{captureInside(method,stage,scope);return null;});
    }
    private void captureInside(String method,String stage,UUID scope) throws Exception {
        if(!method.matches("[A-Za-z0-9]+")||!Set.of("before-fixture","before-method","after-method").contains(stage))throw new IllegalArgumentException("Unsafe observer output");
        var actual=new LinkedHashMap<String,Object>();actual.put("at",Instant.now().toString());actual.put("scope",scope.toString());actual.put("method",method);actual.put("stage",stage);actual.put("observer","SELECT_ONLY_FRESH_FIX02");actual.put("vector",vector(scope));
        actual.put("occurrences",observer.queryForList("SELECT ordinal,physical_start_line,json_pointer,occurrence_state,source_version_id FROM source_record WHERE scope_key=? AND record_kind='OCCURRENCE' ORDER BY connection_id,ordinal",scope.toString()));
        actual.put("results",observer.queryForList("SELECT target_kind,primary_status,normalized_status,work_date,activity_at,processing_signature,CAST(field_errors AS CHAR) AS errors,CAST(warning_codes AS CHAR) AS warnings FROM processing_result WHERE scope_key=? ORDER BY id",scope.toString()));
        actual.put("receipts",observer.queryForList("SELECT receipt_kind,chunk_seq,state,http_status,accepted_count,duplicate_count,invalid_count,terminal_count,committed_at,SHA2(CAST(response_json AS CHAR),256) AS response_sha256 FROM ingest_receipt WHERE scope_key=? ORDER BY receipt_kind,chunk_seq,id",scope.toString()));
        actual.put("runs",observer.queryForList("SELECT state,record_count,terminal_count,accepted_count,duplicate_count,invalid_count,version FROM ingestion_batch WHERE scope_key=? ORDER BY id",scope.toString()));
        actual.put("audit",observer.queryForList("SELECT event_type,outcome,resource_kind,COUNT(*) AS n FROM audit_log WHERE scope_key=? GROUP BY event_type,outcome,resource_kind ORDER BY event_type,outcome,resource_kind",scope.toString()));
        Files.write(output.resolve(method+"-"+stage+".json"),json.bytes(actual),StandardOpenOption.CREATE_NEW);
    }
}
