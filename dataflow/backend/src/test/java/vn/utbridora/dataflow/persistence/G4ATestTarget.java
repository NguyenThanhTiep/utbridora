package vn.utbridora.dataflow.persistence;

import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.utbridora.dataflow.ingestion.IngestionJson;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import javax.sql.DataSource;

/** FIX03 only: never packaged in the application. Live metadata is rechecked before each socket. */
final class G4ATestTarget {
    static final String SCHEMA="utb_dataflow_demo";
    static final String INDEX="sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af";
    final Path root;
    final UUID serverUuid;
    final int port=13328;
    final String containerId,owner,networkId,volume,project;
    interface Metadata {void verify(G4ATestTarget target) throws Exception;}
    private final Metadata metadata;

    G4ATestTarget(Path root,String host,int port,UUID server,String optIn,Metadata metadata) throws Exception {
        if(!"true".equals(optIn)||!"127.0.0.1".equals(host)||port!=13328||server==null||server.equals(new UUID(0,0)))throw new IllegalArgumentException("FIX03 target denied");
        this.root=root.toAbsolutePath().normalize();
        if(!this.root.equals(this.root.toRealPath())||!this.root.getFileName().toString().matches("g4a-fix03-[A-Za-z0-9-]+")
                ||!this.root.getParent().getFileName().toString().equals("target")||!this.root.getParent().getParent().getFileName().toString().equals("runtime"))throw new IllegalArgumentException("FIX03 path denied");
        Path file=this.root.resolve("ownership-public.json");
        if(Files.isSymbolicLink(file)||!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.equals(file.toRealPath()))throw new IllegalArgumentException("FIX03 proof denied");
        var proof=new IngestionJson().mapper.readTree(Files.readAllBytes(file));
        if(!"G4A-FIX03".equals(proof.path("phase").asString())||!"FRESH_G4A_INSTANCE".equals(proof.path("purpose").asString())
                ||!this.root.getFileName().toString().equals(proof.path("runId").asString())||proof.path("hostPort").asInt()!=13328
                ||!SCHEMA.equals(proof.path("schema").asString())||!server.toString().equals(proof.path("serverUuid").asString())
                ||!INDEX.equals(proof.path("image").asString()))throw new IllegalArgumentException("FIX03 binding denied");
        serverUuid=server;containerId=proof.path("containerId").asString();owner=proof.path("owner").asString();networkId=proof.path("networkId").asString();volume=proof.path("volume").asString();project=proof.path("project").asString();
        if(!containerId.matches("[a-f0-9]{64}")||!networkId.matches("[a-f0-9]{64}")||!owner.matches("[a-f0-9-]{36}")||!project.startsWith("utb-dataflow-g4a-fix03-")||!volume.equals(project+"_db"))throw new IllegalArgumentException("FIX03 resource denied");
        this.metadata=Objects.requireNonNull(metadata);metadata.verify(this);
    }

    String jdbcUrl(){return "jdbc:mysql://127.0.0.1:13328/"+SCHEMA+"?sslMode=REQUIRED&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&connectTimeout=3000&socketTimeout=10000&allowMultiQueries=false&allowPublicKeyRetrieval=false";}
    DataSource source(String account,String password){
        return source(account,password,null);
    }
    @FunctionalInterface interface ConnectionOpener {Connection open(Properties properties)throws SQLException;}
    DataSource source(String account,String password,ConnectionOpener opener){
        if(!Set.of("df_app","df_migrator","df_g4a_observer").contains(account)||password==null||password.isBlank())throw new IllegalArgumentException("FIX03 account denied");
        return new DriverManagerDataSource(jdbcUrl(),account,password){
            @Override protected Connection getConnectionFromDriver(Properties properties)throws SQLException{
                Connection c=null;
                try{
                    if(!properties.stringPropertyNames().equals(Set.of("user","password"))||!account.equals(properties.getProperty("user"))||!password.equals(properties.getProperty("password"))||!jdbcUrl().equals(getUrl())||!account.equals(getUsername())||!password.equals(getPassword()))throw new SQLException("Override denied","08004");
                    metadata.verify(G4ATestTarget.this);
                    c=opener==null?super.getConnectionFromDriver(properties):opener.open(properties);
                    try(var s=c.prepareStatement("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port");var r=s.executeQuery()){
                        if(!r.next()||!serverUuid.toString().equals(r.getString(1))||!SCHEMA.equals(r.getString(2))||!(account+"@%").equals(r.getString(3))||r.getInt(4)!=3306)throw new SQLException("Identity denied","08004");
                    }
                    try(var s=c.prepareStatement("SHOW SESSION STATUS LIKE 'Ssl_cipher'");var r=s.executeQuery()){if(!r.next()||r.getString(2)==null||r.getString(2).isBlank())throw new SQLException("TLS denied","08004");}
                    return c;
                }catch(Exception failure){if(c!=null)try{c.close();}catch(SQLException close){failure.addSuppressed(close);}throw new SQLNonTransientConnectionException("FIX03 target, identity or TLS verification failed","08004");}
            }
        };
    }

    static void live(G4ATestTarget target)throws Exception{
        if(Files.exists(target.root.resolve("stop-sql-request")))throw new IllegalStateException("Resource guard requested stop");
        String format="{{.Id}}|{{.Image}}|{{.State.Running}}|{{index .Config.Labels `org.utbridora.dataflow.owner`}}|{{index .Config.Labels `com.docker.compose.project`}}|{{.HostConfig.Memory}}|{{.HostConfig.NanoCpus}}|{{range .NetworkSettings.Networks}}{{.NetworkID}}{{end}}|{{range .Mounts}}{{if eq .Destination `/var/lib/mysql`}}{{.Name}}{{end}}{{end}}|{{range .Mounts}}{{.Type}};{{end}}|{{index .Config.Labels `org.utbridora.dataflow.phase`}}|{{index .Config.Labels `org.utbridora.dataflow.run`}}";
        var p=new ProcessBuilder("docker.exe","--config="+target.root.resolve("docker-cli-config"),"--host=npipe:////./pipe/dockerDesktopLinuxEngine","inspect","--format",format,target.containerId).start();
        if(!p.waitFor(10,java.util.concurrent.TimeUnit.SECONDS)){p.destroy();throw new IllegalStateException("Metadata deadline");}
        if(p.exitValue()!=0)throw new IllegalStateException("Metadata unavailable: "+new String(p.getErrorStream().readNBytes(1200),java.nio.charset.StandardCharsets.UTF_8));
        var m=new String(p.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8).strip().split("\\|",-1);
        if(m.length!=12||!target.containerId.equals(m[0])||!INDEX.equals(m[1])||!m[2].equals("true")||!target.owner.equals(m[3])||!target.project.equals(m[4])||!m[5].equals("1073741824")||!m[6].equals("1000000000")||!target.networkId.equals(m[7])||!target.volume.equals(m[8])||m[9].contains("bind")||!m[10].equals("G4A-FIX03")||!m[11].equals(target.root.getFileName().toString()))throw new IllegalStateException("Live resource metadata mismatch");
    }
}
