package vn.utbridora.dataflow.persistence;

import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.utbridora.dataflow.ingestion.IngestionJson;
import java.nio.file.*;import java.sql.*;import java.util.*;import javax.sql.DataSource;

/** Test classpath only. Independent G4-FINAL role/endpoint/owner proof before every socket and TLS identity after it. */
public final class G4FinalTestTarget {
    public enum Role {
        DATAFLOW(13328,"utb_dataflow_demo",Set.of("df_app","df_migrator","df_provisioner","df_g4a_observer")),
        NATIVE(13329,"utbridora_df_demo",Set.of("g4_native_app","g4_native_migrator","g4_native_observer"));
        public final int port;public final String schema;final Set<String> accounts;Role(int port,String schema,Set<String> accounts){this.port=port;this.schema=schema;this.accounts=accounts;}
    }
    public static final String INDEX=G4ATestTarget.INDEX;
    public static final String PLATFORM="sha256:ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8";
    public final Path root;public final Role role;public final UUID serverUuid;public final String containerId,owner,networkId,volume,project,image,resourceRunId;
    @FunctionalInterface public interface Metadata {void verify(G4FinalTestTarget target)throws Exception;}
    @FunctionalInterface public interface ConnectionOpener{Connection open(Properties properties)throws SQLException;}
    private final Metadata metadata;
    public G4FinalTestTarget(Path root,Role role,String host,int port,UUID uuid,String optIn,Metadata metadata)throws Exception{
        if(!"true".equals(optIn)||role==null||!"127.0.0.1".equals(host)||port!=role.port||uuid==null||uuid.equals(new UUID(0,0)))throw new IllegalArgumentException("G4-FINAL target denied");
        this.root=root.toAbsolutePath().normalize();this.role=role;serverUuid=uuid;
        if(!this.root.equals(this.root.toRealPath())||!this.root.getFileName().toString().matches("g4-final-[A-Za-z0-9-]+")||!this.root.getParent().getFileName().toString().equals("target")||!this.root.getParent().getParent().getFileName().toString().equals("runtime"))throw new IllegalArgumentException("G4-FINAL path denied");
        Path file=this.root.resolve(role.name().toLowerCase(Locale.ROOT)+"-target-public.json");if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file)||Files.size(file)>32768)throw new IllegalArgumentException("G4-FINAL proof denied");
        var p=new IngestionJson().tree(Files.readAllBytes(file));if(!"G4-FINAL".equals(p.path("phase").asString())||!"NEW_G4_FINAL_INSTANCE".equals(p.path("purpose").asString())||!role.name().equals(p.path("role").asString())||!this.root.getFileName().toString().equals(p.path("runId").asString())||p.path("hostPort").asInt()!=port||!role.schema.equals(p.path("schema").asString())||!uuid.toString().equals(p.path("serverUuid").asString())||!INDEX.equals(p.path("repositoryDigest").asString())||!PLATFORM.equals(p.path("platformDigest").asString()))throw new IllegalArgumentException("G4-FINAL immutable binding denied");
        containerId=p.path("containerId").asString();owner=p.path("owner").asString();networkId=p.path("networkId").asString();volume=p.path("volume").asString();project=p.path("project").asString();image=p.path("image").asString();
        UUID.fromString(owner);if(!containerId.matches("[a-f0-9]{64}")||!networkId.matches("[a-f0-9]{64}")||!project.startsWith("utb-dataflow-g4-final-")||!project.endsWith("-"+role.name().toLowerCase(Locale.ROOT))||!volume.equals(project+"_db")||!Set.of(INDEX,PLATFORM).contains(image))throw new IllegalArgumentException("G4-FINAL resource denied");
        resourceRunId=parentRun(p);this.metadata=Objects.requireNonNull(metadata);metadata.verify(this);
    }
    private String parentRun(tools.jackson.databind.JsonNode proof)throws Exception{
        if(proof.has("resumeOriginalProofHash"))return resumeRun(proof);
        if(!proof.has("originRunId"))return root.getFileName().toString();
        if(role!=Role.DATAFLOW||!containerId.equals("e5f991fdf6873cedd0a3ebdab9740fe6cf5d32bf297eeaea29258574b9075376")||!root.getFileName().toString().startsWith("g4-final-r1-"))throw new IllegalArgumentException("R1 parent role denied");
        Path file=root.resolve("r1-authorization.json");if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file)||Files.size(file)>32768)throw new IllegalArgumentException("R1 authorization missing");var a=new IngestionJson().tree(Files.readAllBytes(file));
        if(!"G4-FINAL-NATIVE-RECOVERY-R1".equals(a.path("phase").asString())||!"USER_EXPLICIT_R1".equals(a.path("authorizedBy").asString())||!root.getFileName().toString().equals(a.path("runId").asString())||!proof.path("originRunId").asString().equals(a.path("parentRunId").asString()))throw new IllegalArgumentException("R1 parent run denied");
        Path parent=Path.of(a.path("parentRoot").asString()).toAbsolutePath().normalize();if(!parent.equals(parent.toRealPath())||!parent.getParent().equals(root.getParent())||!parent.getFileName().toString().equals(a.path("parentRunId").asString()))throw new IllegalArgumentException("R1 parent path denied");Path original=parent.resolve("dataflow-target-public.json");String digest=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(original)));if(!digest.equals(a.path("parentProofSha256").asString())||!digest.equals(proof.path("parentProofSha256").asString()))throw new IllegalArgumentException("R1 parent proof drift");
        var old=new IngestionJson().tree(Files.readAllBytes(original));for(String key:List.of("containerId","serverUuid","owner","project","networkId","volume","image","schema","hostPort"))if(!proof.path(key).equals(a.path("parentDataflow").path(key))||!proof.path(key).equals(old.path(key)))throw new IllegalArgumentException("R1 parent resource drift");return a.path("parentRunId").asString();
    }
    private String resumeRun(tools.jackson.databind.JsonNode proof)throws Exception{
        if(!root.getFileName().toString().startsWith("g4-final-r1-resume-"))throw new IllegalArgumentException("Resume path denied");
        String expected=role==Role.NATIVE?"d214d11d6498161e28fe45b2fedb07a50df799459445030b87555a3f7d329690":"e5f991fdf6873cedd0a3ebdab9740fe6cf5d32bf297eeaea29258574b9075376";
        String expectedUuid=role==Role.NATIVE?"d53c7113-03a5-11f2-b74a-de2bb0960bfc":"39c1cdce-0396-11f2-83b8-aa0531c72d81";
        if(!expected.equals(containerId)||!expectedUuid.equals(serverUuid.toString()))throw new IllegalArgumentException("Resume target denied");
        Path manifest=root.resolve("resume-authorization.json");if(!Files.isRegularFile(manifest,LinkOption.NOFOLLOW_LINKS)||!manifest.equals(manifest.toRealPath())||Files.size(manifest)>32768)throw new IllegalArgumentException("Resume manifest denied");
        var a=new IngestionJson().tree(Files.readAllBytes(manifest));if(!"USER_EXPLICIT_G4_R1_RESUME".equals(a.path("authorizedBy").asString())||!root.getFileName().toString().equals(a.path("runId").asString()))throw new IllegalArgumentException("Resume authorization denied");
        var binding=a.path("targets").path(role.name());Path original=Path.of(binding.path("originalFile").asString()).toAbsolutePath().normalize();
        if(!original.equals(original.toRealPath())||!original.getParent().getParent().equals(root.getParent())||!original.getFileName().toString().equals(role.name().toLowerCase(Locale.ROOT)+"-target-public.json"))throw new IllegalArgumentException("Resume original denied");
        byte[] bytes=Files.readAllBytes(original);String digest=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        if(!digest.equals(binding.path("sha256").asString())||!digest.equals(proof.path("resumeOriginalProofHash").asString()))throw new IllegalArgumentException("Resume proof drift");
        var old=new IngestionJson().tree(bytes);for(String key:List.of("containerId","serverUuid","owner","project","networkId","volume","image","schema","hostPort","repositoryDigest","platformDigest"))if(!proof.path(key).equals(old.path(key)))throw new IllegalArgumentException("Resume immutable mismatch");
        return old.has("originRunId")?old.path("originRunId").asString():old.path("runId").asString();
    }
    public static G4FinalTestTarget environment(Role role)throws Exception{
        if(!"new-g4-final-only".equals(System.getenv("DF_G4_FINAL_RESOURCE_APPROVED")))throw new IllegalArgumentException("G4-FINAL approval missing");
        String prefix="DF_G4_FINAL_"+role.name()+"_";return new G4FinalTestTarget(Path.of(System.getenv("DF_G4_FINAL_NEW_RUN_ROOT")),role,System.getenv(prefix+"HOST"),Integer.parseInt(System.getenv(prefix+"PORT")),UUID.fromString(System.getenv(prefix+"SERVER_UUID")),System.getenv("DF_G4_FINAL_MYSQL_IT"),G4FinalTestTarget::live);
    }
    public String jdbcUrl(){return "jdbc:mysql://127.0.0.1:"+role.port+"/"+role.schema+"?sslMode=REQUIRED&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&connectTimeout=3000&socketTimeout=10000&allowMultiQueries=false&allowPublicKeyRetrieval=false";}
    public DataSource source(String account,String password){return source(account,password,null);}
    public DataSource source(String account,String password,ConnectionOpener opener){
        if(!role.accounts.contains(account)||password==null||password.isBlank())throw new IllegalArgumentException("G4-FINAL account denied");
        return new DriverManagerDataSource(jdbcUrl(),account,password){@Override protected Connection getConnectionFromDriver(Properties props)throws SQLException{
            Connection connection=null;String stage="PROPERTIES";try{
                if(props.size()!=2||!props.stringPropertyNames().equals(Set.of("user","password"))||!account.equals(props.getProperty("user"))||!password.equals(props.getProperty("password"))||!jdbcUrl().equals(getUrl())||!account.equals(getUsername())||!password.equals(getPassword()))throw new SQLException("Override denied");stage="LIVE_METADATA";metadata.verify(G4FinalTestTarget.this);
                stage="OPEN_SOCKET";connection=opener==null?super.getConnectionFromDriver(props):opener.open(props);stage="SQL_IDENTITY";
                try(var s=connection.prepareStatement("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port");var r=s.executeQuery()){if(!r.next()||!serverUuid.toString().equals(r.getString(1))||!role.schema.equals(r.getString(2))||!(account+"@%").equals(r.getString(3))||r.getInt(4)!=3306)throw new SQLException("Identity denied");}
                stage="TLS_CIPHER";try(var s=connection.prepareStatement("SHOW SESSION STATUS LIKE 'Ssl_cipher'");var r=s.executeQuery()){if(!r.next()||r.getString(2)==null||r.getString(2).isBlank())throw new SQLException("TLS denied");}return connection;
            }catch(Exception failure){if(connection!=null)try{connection.close();}catch(SQLException close){failure.addSuppressed(close);}String kind=failure.getClass().getSimpleName();String detail=failure instanceof SQLException sql?";sqlState="+sql.getSQLState()+";vendor="+sql.getErrorCode():"";if(failure.getCause()!=null)detail+=";cause="+failure.getCause().getClass().getSimpleName();String reason=switch(String.valueOf(failure.getMessage())){case "Metadata deadline"->"METADATA_DEADLINE";case "Metadata unavailable"->"METADATA_PROCESS_FAILURE";case "G4-FINAL live immutable metadata mismatch"->"METADATA_BINDING_MISMATCH";case "Resource guard requested stop"->"OWNER_STOP_REQUESTED";case "Identity denied"->"SQL_IDENTITY_MISMATCH";case "TLS denied"->"TLS_CIPHER_MISSING";case "Override denied"->"PROPERTY_OVERRIDE";default->"SANITIZED_PROVIDER_FAILURE";};throw new SQLNonTransientConnectionException("G4-FINAL identity, role, target or TLS unavailable;stage="+stage+";kind="+kind+detail+";reason="+reason,"08004");}
        }};
    }
    public static void live(G4FinalTestTarget t)throws Exception{
        if(Files.exists(t.root.resolve("stop-sql-request"))||Files.exists(t.root.resolve(t.role.name().toLowerCase(Locale.ROOT)+"-stop-sql-request")))throw new IllegalStateException("Resource guard requested stop");
        String format="{{.Id}}|{{.Image}}|{{.State.Running}}|{{index .Config.Labels `org.utbridora.dataflow.owner`}}|{{index .Config.Labels `com.docker.compose.project`}}|{{.HostConfig.Memory}}|{{.HostConfig.NanoCpus}}|{{range .NetworkSettings.Networks}}{{.NetworkID}}{{end}}|{{range .Mounts}}{{if eq .Destination `/var/lib/mysql`}}{{.Name}}{{end}}{{end}}|{{range .Mounts}}{{.Type}};{{end}}|{{index .Config.Labels `org.utbridora.dataflow.phase`}}|{{index .Config.Labels `org.utbridora.dataflow.run`}}|{{index .Config.Labels `org.utbridora.dataflow.role`}}|{{.HostConfig.MemorySwap}}|{{.HostConfig.NetworkMode}}|{{.HostConfig.Privileged}}|{{.HostConfig.AutoRemove}}|{{len .HostConfig.PortBindings}}|{{.State.OOMKilled}}|{{.RestartCount}}";
        var p=new ProcessBuilder("docker.exe","--config="+t.root.resolve("docker-cli-config"),"--host=npipe:////./pipe/dockerDesktopLinuxEngine","inspect","--format",format,t.containerId).start();if(!p.waitFor(10,java.util.concurrent.TimeUnit.SECONDS)){p.destroy();throw new IllegalStateException("Metadata deadline");}if(p.exitValue()!=0)throw new IllegalStateException("Metadata unavailable");
        var m=new String(p.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8).strip().split("\\|",-1);
        if(m.length!=20||!t.containerId.equals(m[0])||!t.image.equals(m[1])||!m[2].equals("true")||!t.owner.equals(m[3])||!t.project.equals(m[4])||!m[5].equals("1073741824")||!m[6].equals("1000000000")||!t.networkId.equals(m[7])||!t.volume.equals(m[8])||m[9].contains("bind")||!m[10].equals("G4-FINAL")||!m[11].equals(t.resourceRunId)||!m[12].equals("g4-final-"+t.role.name().toLowerCase(Locale.ROOT)+"-mysql")||!m[13].equals("1073741824")||!m[14].equals(t.project+"_private")||!m[15].equals("false")||!m[16].equals("false")||!m[17].equals("0")||!m[18].equals("false")||!m[19].equals("0"))throw new IllegalStateException("G4-FINAL live immutable metadata mismatch");
    }
    static void configureLegacy()throws Exception{
        if(!"VALIDATED".equals(System.getenv("DF_G4_FINAL_SCHEMA_MODE")))throw new IllegalArgumentException("Legacy suite requires validated new G4-FINAL schema");
        var t=environment(Role.DATAFLOW);DataflowG4AMySqlIT.parent=t.root;DataflowG4AMySqlIT.setup=t.source("df_migrator",System.getenv("DF_G4A_NEW_SETUP_PASSWORD"));DataflowG4AMySqlIT.runtime=t.source("df_app",System.getenv("DF_G4A_NEW_APP_PASSWORD"));
        var jdbc=new org.springframework.jdbc.core.JdbcTemplate(DataflowG4AMySqlIT.setup);org.junit.jupiter.api.Assertions.assertEquals(Integer.parseInt(System.getenv("DF_G4A_EXPECTED_SOURCE_CONNECTIONS")),jdbc.queryForObject("SELECT COUNT(*) FROM source_connection",Integer.class));org.junit.jupiter.api.Assertions.assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1",Integer.class));
        DataflowG4AMySqlIT.observer=new G4AFix02SqlEvidence(t,t.root,System.getenv("DF_G4A_NEW_OBSERVER_PASSWORD"));
    }
}
