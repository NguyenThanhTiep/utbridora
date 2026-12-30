package vn.utbridora.dataflow.persistence;

import tools.jackson.databind.json.JsonMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import java.sql.*;
import java.util.*;
import java.nio.file.Path;
import java.time.*;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;

/** G3B.2B owned-instance tool. Secrets enter on stdin, never process arguments. */
public final class DatabaseTool {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final List<String> TABLES = List.of("source_connection", "source_identity", "ingestion_batch", "source_record", "processing_result", "work_item", "work_evidence", "confirmed_weekly_snapshot", "ingest_receipt", "audit_log", "report_sync");
    private static Map<String,Object> input;
    private static String value(String key) { return Objects.toString(input.get(key), ""); }
    private static void require(boolean condition, String reason) { if (!condition) throw new IllegalStateException(reason); }
    private static DataflowDatabaseTarget target() {
        var id = UUID.fromString(value("serverUuid"));
        require(!id.toString().equals("e516395f-00dd-11f2-b295-d2ebd15afff0"), "Protected G3A UUID");
        require(value("approval").equals("owned-g3b2b-synthetic"), "Missing ownership attestation");
        return new DataflowDatabaseTarget("127.0.0.1", Integer.parseInt(value("port")), "utb_dataflow_demo", id);
    }
    private static Connection connect(String account, String passwordKey) throws Exception {
        var t = target();
        var props = new Properties(); props.setProperty("user", account); props.setProperty("password", value(passwordKey));
        var c = DriverManager.getConnection(t.jdbcUrl(), props);
        try (var s = c.createStatement(); var r = s.executeQuery("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port")) {
            require(r.next() && r.getString(1).equals(t.serverUuid().toString()) && r.getString(2).equals(t.schema())
                    && r.getString(3).equals(account + "@%") && r.getInt(4) == 3306, "Identity mismatch");
        } catch (Exception e) { c.close(); throw e; }
        try (var s = c.createStatement(); var r = s.executeQuery("SHOW SESSION STATUS LIKE 'Ssl_cipher'")) { require(r.next() && !r.getString(2).isBlank(), "Missing JDBC TLS"); }
        return c;
    }
    private static Object query(Connection c, String sql) throws Exception {
        try (var s = c.createStatement(); var rs = s.executeQuery(sql)) {
            var list = new ArrayList<Map<String,Object>>(); var md = rs.getMetaData();
            while(rs.next()) { var row = new LinkedHashMap<String,Object>(); for(int i=1;i<=md.getColumnCount();i++) {
                Object v = rs.getObject(i); if(v instanceof byte[] b) v=java.util.HexFormat.of().formatHex(b);
                if(v instanceof java.time.temporal.TemporalAccessor || v instanceof java.util.Date) v=v.toString();
                row.put(md.getColumnLabel(i),v);
            } list.add(row); } return list;
        }
    }
    public static void main(String[] args) {
        try {
            input = JSON.readValue(System.in, Map.class); Object result;
            switch(args[0]) {
                case "verifier" -> result = Map.of("verifier", new BCryptPasswordEncoder().encode(value("serviceToken")));
                case "migrate" -> {
                    var migration = new DataflowMigrations(target(), value("migrationPassword"));
                    int count;
                    if (value("mode").equals("FRESH")) count=migration.migrateFresh();
                    else { require(value("mode").equals("VALIDATED"), "Explicit schema mode required"); count=0; }
                    int second=migration.validateAndCheckNoReplay();
                    require(count==(value("mode").equals("FRESH")?3:0) && second==0,"Unexpected migration count");
                    result=Map.of("migrations",count,"validateNoop",second,"mode",value("mode"));
                }
                case "inspect" -> {
                    try(var c=connect("df_observer","observerPassword")) {
                        var out = new LinkedHashMap<String,Object>();
                        out.put("identity",query(c,"SELECT @@server_uuid serverUuid,DATABASE() schemaName,CURRENT_USER() account,@@port internalPort,VERSION() version"));
                        out.put("cipher",query(c,"SHOW SESSION STATUS LIKE 'Ssl_cipher'"));
                        out.put("grants",query(c,"SHOW GRANTS"));
                        out.put("tables",query(c,"SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() ORDER BY table_name"));
                        out.put("constraints",query(c,"SELECT constraint_type,COUNT(*) n FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name<>'flyway_schema_history' GROUP BY constraint_type ORDER BY constraint_type"));
                        out.put("history",query(c,"SELECT installed_rank,version,description,checksum,success FROM flyway_schema_history ORDER BY installed_rank"));
                        var counts=new TreeMap<String,Object>();
                        for(var table:TABLES) counts.put(table,query(c,"SELECT COUNT(*) n FROM "+table));
                        out.put("counts",counts); result=out;
                    }
                }
                case "seed" -> {
                    try(var c=connect("df_fixture","fixturePassword")) {
                        c.setAutoCommit(false);
                        var jdbc=new JdbcTemplate(new SingleConnectionDataSource(c,true));
                        var scope=value("scope");var subject=value("subject");var caseId=value("caseId");var term=value("term");var school=value("school");var enterprise=value("enterprise");
                        jdbc.update("INSERT INTO source_connection(id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version) VALUES (?,?,'CASE_SCOPE',?,?,?,?,?,'2026-12-21','1',0,1,0,0,'r1')",scope,scope,subject,caseId,term,school,enterprise);
                        for(String kind:List.of("JOURNAL","TASK")) {
                            var connection=value(kind.equals("JOURNAL")?"journal":"tasks");
                            jdbc.update("INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,week_start,schema_version,credential_ref,source_system,project_ref) VALUES (?,?,?,?,?,?,?,?,?,'2026-12-21','1','opaque-g3b2b',?,?)",connection,scope,kind,scope,subject,caseId,term,school,enterprise,kind.equals("TASK")?"TASKSYS":null,kind.equals("TASK")?"ABC":null);
                            var alias=kind.equals("JOURNAL")?"AN01":"TASK-AN";
                            jdbc.update("INSERT INTO source_identity(id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,state,verified_by,verified_at) VALUES (?,?,?,?,?,1,'ACTIVE','synthetic-g3b2b',UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),scope,connection,alias,subject);
                        }
                        c.commit(); result=Map.of("status","COMMITTED_FRESH_SCOPE","scope",scope,"journal",value("journal"),"tasks",value("tasks"));
                    }
                }
                case "grant-fixture" -> {
                    var scope=UUID.fromString(value("scope")).toString();var id=UUID.fromString(value("connection")).toString();
                    require(id.equals(scope)||id.equals(value("journal"))||id.equals(value("tasks")),"Fixture target outside declared scope");
                    try(var c=connect("df_fixture","fixturePassword")) {
                        String column=value("action").equals("REVOKE")?"state":"credential_ref";
                        require(Set.of("REVOKE","BAD_ALIAS").contains(value("action")),"Unknown fixture action");
                        try(var statement=c.prepareStatement("UPDATE source_connection SET "+column+"=?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND id=?")){
                            statement.setString(1,column.equals("state")?"REVOKED":"opaque-unbound");statement.setString(2,scope);statement.setString(3,id);require(statement.executeUpdate()==1,"Fixture row not found");
                        }
                        result=Map.of("status","OWNED_FIXTURE_CHANGED","scope",scope,"id",id,"action",value("action"));
                    }
                }
                case "fault-chunk" -> {
                    var json=new IngestionJson();var clock=Clock.systemUTC();var connection=UUID.fromString(value("journal"));
                    var credential=new ServiceSecurityProperties.Credential("g3b2b-credential",true,clock.instant().plusSeconds(3600),value("verifier"));
                    var clients=new ServiceSecurityProperties(Duration.ofSeconds(30),Duration.ofSeconds(5),List.of(new ServiceSecurityProperties.Client("g3b2b-nifi",ServiceOperation.PrincipalKind.NIFI,true,Set.of(ServiceOperation.RAW_PREPARE,ServiceOperation.INGEST_CHUNK),Set.of(),Set.of(connection),List.of(credential))));
                    var bindings=new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding("opaque-g3b2b","g3b2b-nifi","g3b2b-credential",true)));
                    try(var c=connect("df_fault","faultPassword")){
                        var source=new SingleConnectionDataSource(c,true);var jdbc=new JdbcTemplate(source);var manager=new JdbcTransactionManager(source);
                        var repository=new IngestionRepository(jdbc,json);var authority=new JdbcIngestionAuthority(jdbc,clients,bindings,clock);
                        var store=new ImmutableRawStore(Path.of(value("rawRoot")),UUID.fromString(value("storageOwner")));
                        var envelopes=new LexicalEnvelopeFactory();var validator=new ManifestValidator(json);
                        var raw=new RawPreparationService(repository,authority,store,new NativeLexicalParser(),envelopes,validator,json,clock,manager);
                        var chunks=new IngestChunkService(repository,authority,raw,envelopes,validator,new CoreRowClassifier(json),json,clock,manager);
                        var principal=new CurrentServiceGrants.VerifiedRequest("g3b2b-nifi","g3b2b-credential",new ServiceOperation.Target(ServiceOperation.INGEST_CHUNK,null),new CurrentServiceGrants.ConnectionScope(connection),UUID.fromString(value("correlation")));
                        try{chunks.ingest(principal,new IngestChunkService.Dispatch(IngestionContracts.Mode.CHUNK,UUID.fromString(value("runId")),0,UUID.fromString(value("chunkKey"))),Base64.getDecoder().decode(value("bodyBase64")));throw new IllegalStateException("Expected audit privilege fault");}
                        catch(org.springframework.dao.DataAccessException expected){var sql=expected.getMostSpecificCause();require(sql instanceof SQLException && ((SQLException)sql).getErrorCode()==1142,"Expected only audit1142");result=Map.of("status","EXPECTED_AUDIT_PRIVILEGE_FAILURE","sqlCode",1142,"level","SERVICE_TRANSACTION_REAL_MYSQL_NOT_HTTP");}
                    }
                }
                case "snapshot" -> {
                    var scope=UUID.fromString(value("scope")).toString();
                    try(var c=connect("df_observer","observerPassword")) {
                        var out=new LinkedHashMap<String,Object>();
                        for(var table:TABLES) out.put(table,query(c,"SELECT * FROM "+table+" WHERE scope_key='"+scope+"' ORDER BY id"));
                        result=out;
                    }
                }
                default -> throw new IllegalArgumentException("Unknown mode");
            }
            System.out.println("B2B_RESULT="+JSON.writeValueAsString(result));
        } catch(Throwable failure) {
            System.err.println("B2B_TOOL_FAILURE="+failure.getClass().getSimpleName());
            Throwable cause=failure;while(cause.getCause()!=null)cause=cause.getCause();
            if(cause instanceof SQLException sql)System.err.println("SQL_STATE="+sql.getSQLState()+" CODE="+sql.getErrorCode());
            System.exit(1);
        }
    }
}
