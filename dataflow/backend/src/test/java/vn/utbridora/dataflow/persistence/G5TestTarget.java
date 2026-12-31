package vn.utbridora.dataflow.persistence;

import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.utbridora.dataflow.ingestion.IngestionJson;
import java.nio.file.*;import java.sql.*;import java.util.*;import javax.sql.DataSource;

/** Test classpath only. Independent G5 role/endpoint/owner proof before every socket and TLS identity after it. */
public final class G5TestTarget {
    public enum Role {
        DATAFLOW(13338,"utb_dataflow_demo",Set.of("df_app","df_migrator","df_provisioner","df_g5_observer")),
        NATIVE(13339,"utbridora_df_demo",Set.of("g5_native_app","g5_native_migrator","g5_native_observer"));
        public final int port;public final String schema;final Set<String> accounts;Role(int port,String schema,Set<String> accounts){this.port=port;this.schema=schema;this.accounts=accounts;}
    }
    public static final String INDEX=G4ATestTarget.INDEX;
    public static final String PLATFORM="sha256:ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8";
    public final Path root;public final Role role;public final UUID serverUuid;public final String containerId,owner,networkId,volume,project,image,resourceRunId;
    @FunctionalInterface public interface Metadata {void verify(G5TestTarget target)throws Exception;}
    @FunctionalInterface public interface ConnectionOpener{Connection open(Properties properties)throws SQLException;}
    private final Metadata metadata;
    public G5TestTarget(Path root,Role role,String host,int port,UUID uuid,String optIn,Metadata metadata)throws Exception{
        if(!"true".equals(optIn)||role==null||!"127.0.0.1".equals(host)||port!=role.port||uuid==null||uuid.equals(new UUID(0,0)))throw new IllegalArgumentException("G5 target denied");
        this.root=root.toAbsolutePath().normalize();this.role=role;serverUuid=uuid;
        if(!this.root.equals(this.root.toRealPath())||!this.root.getFileName().toString().matches("g5-[A-Za-z0-9-]+")||!this.root.getParent().getFileName().toString().equals("target")||!this.root.getParent().getParent().getFileName().toString().equals("runtime"))throw new IllegalArgumentException("G5 path denied");
        Path manifest=this.root.resolve("authorization.json");if(!Files.isRegularFile(manifest,LinkOption.NOFOLLOW_LINKS)||!manifest.equals(manifest.toRealPath())||Files.size(manifest)>32768)throw new IllegalArgumentException("G5 manifest missing");var authorization=new IngestionJson().tree(Files.readAllBytes(manifest));if(!"G5".equals(authorization.path("phase").asString())||!"USER_EXPLICIT_G4_CLOSEOUT_G5".equals(authorization.path("authorizedBy").asString())||!this.root.getFileName().toString().equals(authorization.path("runId").asString())||authorization.path("dataflowPort").asInt()!=13338||authorization.path("nativePort").asInt()!=13339||authorization.path("reservePercent").asInt()!=5||authorization.path("maximumInstancesPerRole").asInt()!=1||!authorization.path("oldDatabasesProhibited").asBoolean())throw new IllegalArgumentException("G5 manifest scope denied");
        Path file=this.root.resolve(role.name().toLowerCase(Locale.ROOT)+"-target-public.json");if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.toRealPath().equals(file)||Files.size(file)>32768)throw new IllegalArgumentException("G5 proof denied");
        var p=new IngestionJson().tree(Files.readAllBytes(file));if(!"G5".equals(p.path("phase").asString())||!"NEW_G5_INSTANCE".equals(p.path("purpose").asString())||!role.name().equals(p.path("role").asString())||!this.root.getFileName().toString().equals(p.path("runId").asString())||p.path("hostPort").asInt()!=port||!role.schema.equals(p.path("schema").asString())||!uuid.toString().equals(p.path("serverUuid").asString())||!INDEX.equals(p.path("repositoryDigest").asString())||!PLATFORM.equals(p.path("platformDigest").asString()))throw new IllegalArgumentException("G5 immutable binding denied");
        containerId=p.path("containerId").asString();owner=p.path("owner").asString();networkId=p.path("networkId").asString();volume=p.path("volume").asString();project=p.path("project").asString();image=p.path("image").asString();
        UUID.fromString(owner);if(!containerId.matches("[a-f0-9]{64}")||!networkId.matches("[a-f0-9]{64}")||!project.startsWith("utb-dataflow-g5-")||!project.endsWith("-"+role.name().toLowerCase(Locale.ROOT))||!volume.equals(project+"_db")||!Set.of(INDEX,PLATFORM).contains(image))throw new IllegalArgumentException("G5 resource denied");
        resourceRunId=this.root.getFileName().toString();if(p.has("originRunId")||p.has("resumeOriginalProofHash"))throw new IllegalArgumentException("G5 requires new resources");this.metadata=Objects.requireNonNull(metadata);metadata.verify(this);
    }
    public static G5TestTarget environment(Role role)throws Exception{
        if(!"new-g5-only".equals(System.getenv("DF_G5_RESOURCE_APPROVED")))throw new IllegalArgumentException("G5 approval missing");
        String prefix="DF_G5_"+role.name()+"_";return new G5TestTarget(Path.of(System.getenv("DF_G5_NEW_RUN_ROOT")),role,System.getenv(prefix+"HOST"),Integer.parseInt(System.getenv(prefix+"PORT")),UUID.fromString(System.getenv(prefix+"SERVER_UUID")),System.getenv("DF_G5_MYSQL_IT"),G5TestTarget::live);
    }
    public String jdbcUrl(){return "jdbc:mysql://127.0.0.1:"+role.port+"/"+role.schema+"?sslMode=REQUIRED&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&connectTimeout=3000&socketTimeout=10000&allowMultiQueries=false&allowPublicKeyRetrieval=false";}
    public DataSource source(String account,String password){return source(account,password,null);}
    public DataSource source(String account,String password,ConnectionOpener opener){
        if(!role.accounts.contains(account)||password==null||password.isBlank())throw new IllegalArgumentException("G5 account denied");
        return new DriverManagerDataSource(jdbcUrl(),account,password){@Override protected Connection getConnectionFromDriver(Properties props)throws SQLException{
            Connection connection=null;String stage="PROPERTIES";try{
                if(props.size()!=2||!props.stringPropertyNames().equals(Set.of("user","password"))||!account.equals(props.getProperty("user"))||!password.equals(props.getProperty("password"))||!jdbcUrl().equals(getUrl())||!account.equals(getUsername())||!password.equals(getPassword()))throw new SQLException("Override denied");stage="LIVE_METADATA";metadata.verify(G5TestTarget.this);
                stage="OPEN_SOCKET";connection=opener==null?super.getConnectionFromDriver(props):opener.open(props);stage="SQL_IDENTITY";
                try(var s=connection.prepareStatement("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port");var r=s.executeQuery()){if(!r.next()||!serverUuid.toString().equals(r.getString(1))||!role.schema.equals(r.getString(2))||!(account+"@%").equals(r.getString(3))||r.getInt(4)!=3306)throw new SQLException("Identity denied");}
                stage="TLS_CIPHER";try(var s=connection.prepareStatement("SHOW SESSION STATUS LIKE 'Ssl_cipher'");var r=s.executeQuery()){if(!r.next()||r.getString(2)==null||r.getString(2).isBlank())throw new SQLException("TLS denied");}return connection;
            }catch(Exception failure){if(connection!=null)try{connection.close();}catch(SQLException close){failure.addSuppressed(close);}String kind=failure.getClass().getSimpleName();String detail=failure instanceof SQLException sql?";sqlState="+sql.getSQLState()+";vendor="+sql.getErrorCode():"";if(failure.getCause()!=null)detail+=";cause="+failure.getCause().getClass().getSimpleName();String reason=switch(String.valueOf(failure.getMessage())){case "Metadata deadline"->"METADATA_DEADLINE";case "Metadata unavailable"->"METADATA_PROCESS_FAILURE";case "G5 live immutable metadata mismatch"->"METADATA_BINDING_MISMATCH";case "Resource guard requested stop"->"OWNER_STOP_REQUESTED";case "Identity denied"->"SQL_IDENTITY_MISMATCH";case "TLS denied"->"TLS_CIPHER_MISSING";case "Override denied"->"PROPERTY_OVERRIDE";default->"SANITIZED_PROVIDER_FAILURE";};throw new SQLNonTransientConnectionException("G5 identity, role, target or TLS unavailable;stage="+stage+";kind="+kind+detail+";reason="+reason,"08004");}
        }};
    }
    public static void live(G5TestTarget t)throws Exception{
        if(Files.exists(t.root.resolve("stop-sql-request"))||Files.exists(t.root.resolve(t.role.name().toLowerCase(Locale.ROOT)+"-stop-sql-request")))throw new IllegalStateException("Resource guard requested stop");
        String format="{{.Id}}|{{.Image}}|{{.State.Running}}|{{index .Config.Labels `org.utbridora.dataflow.owner`}}|{{index .Config.Labels `com.docker.compose.project`}}|{{.HostConfig.Memory}}|{{.HostConfig.NanoCpus}}|{{range .NetworkSettings.Networks}}{{.NetworkID}}{{end}}|{{range .Mounts}}{{if eq .Destination `/var/lib/mysql`}}{{.Name}}{{end}}{{end}}|{{range .Mounts}}{{.Type}};{{end}}|{{index .Config.Labels `org.utbridora.dataflow.phase`}}|{{index .Config.Labels `org.utbridora.dataflow.run`}}|{{index .Config.Labels `org.utbridora.dataflow.role`}}|{{.HostConfig.MemorySwap}}|{{.HostConfig.NetworkMode}}|{{.HostConfig.Privileged}}|{{.HostConfig.AutoRemove}}|{{len .HostConfig.PortBindings}}|{{.State.OOMKilled}}|{{.RestartCount}}";
        var p=new ProcessBuilder("docker.exe","--config="+t.root.resolve("docker-cli-config"),"--host=npipe:////./pipe/dockerDesktopLinuxEngine","inspect","--format",format,t.containerId).start();if(!p.waitFor(10,java.util.concurrent.TimeUnit.SECONDS)){p.destroy();throw new IllegalStateException("Metadata deadline");}if(p.exitValue()!=0)throw new IllegalStateException("Metadata unavailable");
        var m=new String(p.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8).strip().split("\\|",-1);
        if(m.length!=20||!t.containerId.equals(m[0])||!t.image.equals(m[1])||!m[2].equals("true")||!t.owner.equals(m[3])||!t.project.equals(m[4])||!m[5].equals("1073741824")||!m[6].equals("1000000000")||!t.networkId.equals(m[7])||!t.volume.equals(m[8])||m[9].contains("bind")||!m[10].equals("G5")||!m[11].equals(t.resourceRunId)||!m[12].equals("g5-"+t.role.name().toLowerCase(Locale.ROOT)+"-mysql")||!m[13].equals("1073741824")||!m[14].equals(t.project+"_private")||!m[15].equals("false")||!m[16].equals("false")||!m[17].equals("0")||!m[18].equals("false")||!m[19].equals("0"))throw new IllegalStateException("G5 live immutable metadata mismatch");
    }
}
