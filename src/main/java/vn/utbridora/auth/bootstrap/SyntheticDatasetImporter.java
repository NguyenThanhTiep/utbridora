package vn.utbridora.auth.bootstrap;

import java.io.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.*;
import java.util.*;
import java.util.zip.GZIPInputStream;
import javax.sql.DataSource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.core.PasswordPolicy;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Empty-schema fixture loader. No DROP, UPDATE of existing business data, mail or model calls. */
public final class SyntheticDatasetImporter {
    public static final String ID="UTBRIDORA_DATASET_20261128_V1";
    public static final String ROOT="demo/dataset-20261128/";
    public static final String SOURCE_SHA="426f38c3ec84ce945ee7a642892cd47be422fd58c7622ffda993267487a6a3fe";
    private static final Set<String> SYSTEM=Set.of("permissions","role_permissions","core_locks","flyway_schema_history","taxonomy_catalog_state","matching_advisory_control","matching_privacy_release_settings","portable_demo_receipts","org_verification_policies","network_policies");
    private static final Set<String> FORBIDDEN=Set.of("one_time_tokens","invitation_claims","SPRING_SESSION","SPRING_SESSION_ATTRIBUTES","activation_mail_outbox","operation_records","files","file_bindings","audit_logs","flyway_schema_history","enterprise_verifications");
    private record Column(String name,String type) {}
    private record Table(String name,List<Column> columns,List<String> keys,int count) {}
    private record Prepared(byte[] bytes,JsonNode fixture,Map<String,Table> tables) {
        @Override public boolean equals(Object o){return o instanceof Prepared p&&Arrays.equals(bytes,p.bytes)&&Objects.equals(fixture,p.fixture)&&Objects.equals(tables,p.tables);}
        @Override public int hashCode(){return 31*Objects.hash(fixture,tables)+Arrays.hashCode(bytes);}
        @Override public String toString(){return "Prepared[bytes="+(bytes==null?0:bytes.length)+"B, tables="+tables+"]";}
    }
    public record Outcome(String status,int accounts,long rows,String fixtureHash) {}
    public record EmailBinding(String mode,String gmailBase) {
        public EmailBinding {
            mode=Objects.requireNonNull(mode).trim().toLowerCase(Locale.ROOT);
            gmailBase=gmailBase==null?"":gmailBase.trim().toLowerCase(Locale.ROOT);
            if(!Set.of("test","gmail").contains(mode))throw new IllegalArgumentException("Dataset email mode must be test or gmail");
            if(mode.equals("gmail") && !gmailBase.matches("[a-z0-9][a-z0-9._-]*@gmail\\.com"))throw new IllegalArgumentException("A private user-controlled Gmail base is required; do not use a made-up mailbox");
            if(mode.equals("test") && !gmailBase.isEmpty())throw new IllegalArgumentException("Do not configure Gmail in test-domain mode");
        }
        public String email(String slot) {
            if(!slot.matches("[a-z0-9][a-z0-9._-]{0,50}"))throw new IllegalArgumentException("Invalid account slot");
            String local=mode.equals("gmail")?gmailBase.substring(0,gmailBase.indexOf('@'))+"+utb-synth-20261128-v1."+slot:"utb20261128."+slot;
            String address=local+(mode.equals("gmail")?"@gmail.com":"@demo.utbridora.test");
            if(local.length()>64 || address.length()>254)throw new IllegalArgumentException("Dataset alias exceeds email length; do not truncate it");
            return address;
        }
        String bind(String value) {
            if(value.startsWith("${DATASET_EMAIL:") && value.endsWith("}"))return email(value.substring(16,value.length()-1));
            if(value.contains("${DATASET_EMAIL:"))throw new IllegalArgumentException("Email placeholders must occupy the complete SQL field");
            return value;
        }
        String fingerprint(){return hash((mode+"\n"+gmailBase).getBytes(StandardCharsets.UTF_8));}
    }
    private final JdbcTemplate jdbc;private final TransactionTemplate tx;private final DataSource ds;private final PasswordEncoder passwords;
    public SyntheticDatasetImporter(JdbcTemplate jdbc,TransactionTemplate tx,DataSource ds,PasswordEncoder passwords){this.jdbc=jdbc;this.tx=tx;this.ds=ds;this.passwords=passwords;}

    private static Prepared prepare(EmailBinding binding)throws IOException {
        byte[] bytes=new ClassPathResource(ROOT+"dataset-v1.json.gz").getContentAsByteArray();
        var manifest=JSON.readTree(new ClassPathResource(ROOT+"manifest.json").getContentAsByteArray());
        if(!ID.equals(manifest.path("fixtureId").asText()) || !SOURCE_SHA.equals(manifest.path("sourceDatasetSha256").asText()) || !hash(bytes).equals(manifest.path("sha256").asText()))throw new IllegalStateException("Dataset resource checksum/identity mismatch");
        JsonNode fixture;try(var stream=new GZIPInputStream(new ByteArrayInputStream(bytes))){fixture=JSON.readTree(stream);}
        if(fixture.path("format").asInt()!=1 || !fixture.path("synthetic").asBoolean() || !ID.equals(fixture.path("fixtureId").asText()))throw new IllegalStateException("Unsupported dataset format");
        var tables=definitions(fixture);validateEmails(fixture,tables,binding);
        var counts=new HashMap<String,Integer>();
        for(var batch:fixture.path("batches")){
            var table=tables.get(batch.path("table").asText());if(table==null)throw new IllegalStateException("Unknown fixture table");
            for(var r:batch.path("rows"))if(r.size()!=table.columns().size())throw new IllegalStateException("Invalid fixture row width");
            counts.merge(table.name(),batch.path("rows").size(),Integer::sum);
        }
        for(var t:tables.values())if(counts.getOrDefault(t.name(),0)!=t.count())throw new IllegalStateException("Fixture table count mismatch");
        return new Prepared(bytes,fixture,tables);
    }
    public static void preflight(String password,EmailBinding binding)throws IOException {PasswordPolicy.requireValid(password);prepare(binding);}
    public Outcome load(String password,EmailBinding binding) throws IOException {
        var prepared=prepare(binding);byte[] bytes=prepared.bytes();var fixture=prepared.fixture();var tables=prepared.tables();
        String boundHash=hash((hash(bytes)+"\n"+binding.fingerprint()).getBytes(StandardCharsets.UTF_8));
        if(!"utbridora".equals(jdbc.queryForObject("SELECT DATABASE()",String.class)))throw new IllegalStateException("Dataset requires the explicitly selected utbridora schema");
        if(jdbc.queryForObject("SELECT @@FOREIGN_KEY_CHECKS",Integer.class)!=1)throw new IllegalStateException("Foreign keys must remain enabled");
        int version=jdbc.queryForObject("SELECT MAX(CAST(version AS UNSIGNED)) FROM flyway_schema_history WHERE success=true",Integer.class);
        boolean importBaseline=version==44||version==49;
        if(!importBaseline&&(version<49||jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='portable_demo_receipts'",Integer.class)!=1))
            throw new IllegalStateException("Dataset supports reviewed V44 or integrated V49 only; seed before upgrading the schema");
        if(version>=49&&jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('organization_mandates','partner_profiles','network_connections')",Integer.class)!=3)throw new IllegalStateException("Incomplete V49 integration");
        if(importBaseline)jdbc.execute("CREATE TABLE IF NOT EXISTS portable_demo_receipts (fixture_id VARCHAR(64) PRIMARY KEY,sha256 CHAR(64) NOT NULL,state VARCHAR(16) NOT NULL,created_at DATETIME(6) NOT NULL)");
        return tx.execute(status->{
            jdbc.queryForObject("SELECT lock_name FROM core_locks WHERE lock_name='GLOBAL_ADMIN' FOR UPDATE",String.class);
            var receipts=jdbc.queryForList("SELECT sha256,state FROM portable_demo_receipts WHERE fixture_id=?",ID);
            if(!receipts.isEmpty()){
                if(!boundHash.equals(receipts.getFirst().get("sha256")) || !"DONE".equals(receipts.getFirst().get("state")))throw new IllegalStateException("Dataset receipt/email binding changed; use a reviewed explicit replacement, never delete the receipt");
                return new Outcome("ALREADY_IMPORTED_NO_CHANGE",2080,0,hash(bytes));
            }
            if(!importBaseline)throw new IllegalStateException("Dataset supports reviewed V44 or integrated V49 only; seed before upgrading the schema");
            for(String table:jdbc.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE'",String.class)){
                if(!SYSTEM.contains(table) && hasExistingData(table))return new Outcome("EXISTING_DATABASE_PRESERVED",0,0,hash(bytes));
            }
            PasswordPolicy.requireValid(password);String passwordHash=passwords.encode(password);
            Connection connection=DataSourceUtils.getConnection(ds);long rows=0;
            try {
                for(var batch:fixture.path("batches")){
                    var table=Objects.requireNonNull(tables.get(batch.path("table").asText()),"Unknown dataset table");
                    String sql="INSERT INTO "+q(table.name())+" ("+String.join(",",table.columns().stream().map(c->q(c.name())).toList())+") VALUES ("+String.join(",",Collections.nCopies(table.columns().size(),"?"))+")";
                    if(table.name().equals("taxonomy_catalog_state"))sql+=" ON DUPLICATE KEY UPDATE taxonomy_version=VALUES(taxonomy_version),changed_at=VALUES(changed_at)";
                    try(var statement=connection.prepareStatement(sql)){
                        for(var row:batch.path("rows")){
                            if(row.size()!=table.columns().size())throw new IllegalStateException("Dataset row width differs");
                            for(int i=0;i<row.size();i++)bind(statement,i+1,table.columns().get(i),row.get(i),passwordHash,binding);
                            statement.addBatch();rows++;
                        }
                        statement.executeBatch();
                    }
                }
                for(var update:fixture.path("deferredUpdates")){
                    var t=Objects.requireNonNull(tables.get(update.path("table").asText()));var values=update.path("values");var keys=update.path("key");
                    var cols=t.columns().stream().filter(c->values.has(c.name())).toList();var pk=t.columns().stream().filter(c->t.keys().contains(c.name())).toList();
                    if(cols.isEmpty() || pk.isEmpty() || keys.size()!=pk.size() || values.size()!=cols.size())throw new IllegalStateException("Invalid dataset back reference");
                    for(var c:cols)if(!allowedBackReference(t.name(),c.name()))throw new IllegalStateException("Unreviewed dataset back reference");
                    try(var s=connection.prepareStatement("UPDATE "+q(t.name())+" SET "+String.join(",",cols.stream().map(c->q(c.name())+"=?").toList())+" WHERE "+String.join(" AND ",pk.stream().map(c->q(c.name())+"=?").toList()))){
                        int pos=1;for(var c:cols)bind(s,pos++,c,values.get(c.name()),passwordHash,binding);for(var c:pk)bind(s,pos++,c,keys.get(c.name()),passwordHash,binding);
                        if(s.executeUpdate()!=1)throw new IllegalStateException("Dataset reference restoration failed");
                    }
                }
                for(var t:tables.values())if(jdbc.queryForObject("SELECT COUNT(*) FROM "+q(t.name()),Long.class)!=t.count())throw new IllegalStateException("Dataset row count differs: "+t.name());
                if(jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE status<>'PENDING'",Integer.class)!=0)throw new IllegalStateException("Dataset must not manufacture verified legal entities");
                jdbc.update("INSERT INTO portable_demo_receipts VALUES (?,?,'DONE',UTC_TIMESTAMP(6))",ID,boundHash);
                return new Outcome("NEW_DATASET_IMPORTED",2080,rows,hash(bytes));
            } catch(SQLException e){throw new IllegalStateException("New dataset import rolled back",e);}
            finally {DataSourceUtils.releaseConnection(connection,ds);}
        });
    }
    private boolean hasExistingData(String table) {
        String query = "SELECT COUNT(*) FROM " + q(table);
        if (table.equals("public_articles")) {
            // The V52 migration populates these articles even on an empty database.
            query += """
                WHERE NOT (id IN ('00000000-0000-4000-8000-00000000a001',
                                  '00000000-0000-4000-8000-00000000a002',
                                  '00000000-0000-4000-8000-00000000a003')
                    AND created_by IS NULL AND updated_at = created_at AND published_at <=> created_at)
                """;
        }
        return jdbc.queryForObject(query, Long.class) != 0;
    }
    private static Map<String,Table> definitions(JsonNode fixture){
        var out=new LinkedHashMap<String,Table>();
        for(var t:fixture.path("tables")){
            String name=t.path("name").asText();q(name);if(FORBIDDEN.contains(name))throw new IllegalStateException("Forbidden fixture table");
            var columns=new ArrayList<Column>();var seen=new HashSet<String>();for(var c:t.path("columns")){String n=c.path("name").asText();q(n);if(!seen.add(n))throw new IllegalStateException("Duplicate dataset column");columns.add(new Column(n,c.path("type").asText()));}
            var keys=new ArrayList<String>();for(var k:t.path("primaryKey")){if(!seen.contains(k.asText()))throw new IllegalStateException("Invalid dataset key");keys.add(k.asText());}
            if(keys.isEmpty() || columns.isEmpty() || out.put(name,new Table(name,columns,keys,t.path("rowCount").asInt()))!=null)throw new IllegalStateException("Invalid dataset definition");
        }
        return out;
    }
    private static void validateEmails(JsonNode fixture,Map<String,Table> tables,EmailBinding binding){
        var emails=new HashSet<String>();int count=0;
        for(var b:fixture.path("batches"))if(b.path("table").asText().equals("users")){
            var t=tables.get("users");int col=0;while(!t.columns().get(col).name().equals("email"))col++;
            for(var r:b.path("rows")){
                String address=binding.bind(r.get(col).asText()).toLowerCase(Locale.ROOT);
                if(address.equalsIgnoreCase(System.getenv().getOrDefault("BOOTSTRAP_ADMIN_EMAIL","")))throw new IllegalStateException("Bootstrap admin email collides with a dataset slot");
                if(!emails.add(address))throw new IllegalStateException("Duplicate bound dataset email");count++;
            }
        }
        if(count!=2080)throw new IllegalStateException("Dataset must contain exactly 2080 account slots");
    }
    static boolean allowedBackReference(String t,String c){return t.equals("demands") && c.equals("cooperation_id") || t.equals("internship_task_assignments") && c.equals("current_submission_id") || t.equals("internship_evaluations") && Set.of("current_version","published_version").contains(c);}
    private static void bind(PreparedStatement s,int pos,Column c,JsonNode node,String password,EmailBinding emails)throws SQLException{
        if(node==null || node.isNull()){s.setObject(pos,null);return;}String value=node.asText();
        if(c.name().equals("password_hash")){if(!value.equals("${LOCAL_DEMO_PASSWORD_HASH}"))throw new IllegalStateException("Reusable credential in dataset");s.setString(pos,password);return;}
        value=emails.bind(value);
        switch(c.type()){
            case "bit","boolean","tinyint","smallint","mediumint","int","bigint","decimal","numeric","float","double" -> s.setBigDecimal(pos,new BigDecimal(value));
            case "binary","varbinary","blob","longblob","mediumblob","tinyblob" -> s.setBytes(pos,Base64.getDecoder().decode(value));
            default -> s.setString(pos,value);
        }
    }
    private static String q(String id){if(!id.matches("[A-Za-z][A-Za-z0-9_]*"))throw new IllegalArgumentException("Invalid identifier");return "`"+id+"`";}
    private static String hash(byte[] bytes){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));}catch(Exception e){throw new IllegalStateException(e);}}
}
