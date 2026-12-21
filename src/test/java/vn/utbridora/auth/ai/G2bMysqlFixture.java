package vn.utbridora.auth.ai;

import java.nio.file.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** Explicit-only proof harness. Refuses ordinary application ports and any non-owned data directory. */
public final class G2bMysqlFixture {
    private G2bMysqlFixture() {}
    public static JdbcTemplate connect() {
        return connect("utbridora_g2b_isolated");
    }
    public static JdbcTemplate connect(String database) {
        if(!java.util.Set.of("utbridora_g2b_isolated","utbridora_g2b_stats_isolated").contains(database))throw new IllegalArgumentException("Not an owned proof database");
        if(!"true".equals(System.getProperty("g2b.mysql.enabled")))throw new IllegalStateException("Owned MySQL proof must be explicitly enabled");
        int port=Integer.parseInt(System.getProperty("g2b.mysql.port"));
        if(port<34000||port>35000)throw new IllegalStateException("Not an isolated proof port");
        Path expected=Path.of(System.getProperty("g2b.mysql.datadir")).toAbsolutePath().normalize();
        if(!expected.getFileName().toString().equals("mysql-data")||!expected.getParent().getFileName().toString().startsWith("ai-v3-g2b-"))throw new IllegalStateException("Not an owned proof directory");
        var source=new DriverManagerDataSource("jdbc:mysql://127.0.0.1:"+port+"/?useSSL=false&allowPublicKeyRetrieval=true&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true","root","");
        var root=new JdbcTemplate(source);
        if(!Path.of(root.queryForObject("SELECT @@datadir",String.class)).toAbsolutePath().normalize().equals(expected))throw new IllegalStateException("Isolated datadir differs: no mutations allowed");
        root.execute("CREATE DATABASE IF NOT EXISTS "+database+" CHARACTER SET utf8mb4");
        return new JdbcTemplate(new DriverManagerDataSource("jdbc:mysql://127.0.0.1:"+port+"/"+database+"?useSSL=false&allowPublicKeyRetrieval=true&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true","root",""));
    }
}
