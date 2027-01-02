package vn.utbridora.auth.modules.internship.infrastructure;
import java.nio.file.Path;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
/** Test only: refuse every ordinary application address, port, schema and datadir. */
final class G4aMysqlFixture {
    private G4aMysqlFixture(){}
    static JdbcTemplate connect(){
        if(!"true".equals(System.getProperty("g4a.mysql.enabled")))throw new IllegalStateException("Explicit G4A proof flag required");
        int port=Integer.parseInt(System.getProperty("g4a.mysql.port"));if(port!=34074)throw new IllegalStateException("Not the G4A isolated port");
        Path expected=Path.of(System.getProperty("g4a.mysql.datadir")).toAbsolutePath().normalize();
        if(!expected.getFileName().toString().equals("mysql-data")||!expected.getParent().getFileName().toString().startsWith("ai-v3-g4a-"))throw new IllegalStateException("Not an owned G4A directory");
        String address="jdbc:mysql://127.0.0.1:"+port+"/";String options="?useSSL=false&allowPublicKeyRetrieval=true&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true";
        var root=new JdbcTemplate(new DriverManagerDataSource(address+options,"root",""));
        if(!Path.of(root.queryForObject("SELECT @@datadir",String.class)).toAbsolutePath().normalize().equals(expected)||root.queryForObject("SELECT @@port",Integer.class)!=port)throw new IllegalStateException("Datadir/port mismatch: no writes permitted");
        root.execute("CREATE DATABASE IF NOT EXISTS utbridora_g4a_isolated CHARACTER SET utf8mb4");
        return new JdbcTemplate(new DriverManagerDataSource(address+"utbridora_g4a_isolated"+options,"root",""));
    }
}
