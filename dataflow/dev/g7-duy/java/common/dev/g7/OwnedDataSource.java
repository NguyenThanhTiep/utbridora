package dev.g7;

import java.io.IOException;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.jdbc.datasource.AbstractDataSource;

/** DEV-only adapter: authenticated TLS, exact owner/run/schema/account/UUID on every connection. */
public final class OwnedDataSource extends AbstractDataSource {
    private final Properties configuration;
    private final String side, role;

    public OwnedDataSource(String side, String role) {
        if (!Set.of("native", "dataflow").contains(side) || !Set.of("app", "migrator", "observer", "provisioner").contains(role))
            throw new IllegalArgumentException("Unknown owned database role");
        this.side = side;
        this.role = role;
        configuration = load(Path.of("/run/g7/" + side + "/database.properties"));
        if (!"true".equals(configuration.getProperty("enabled"))
                || !required("owner").equals(System.getenv("G7_OWNER_ID"))
                || !required("run").equals(System.getenv("G7_RUN_ID"))
                || !required("host").equals(side + "-db")
                || !required("schema").matches((side.equals("native") ? "g7_native_" : "g7_df_") + "[a-f0-9]{8}"))
            throw new IllegalStateException("G7 database ownership/target mismatch");
        UUID.fromString(required("serverUuid"));
        String expected = side.equals("dataflow") && role.equals("provisioner") ? "df_provisioner"
                : side.equals("dataflow") && role.equals("app") ? "df_app" : "g7_" + side + "_" + role;
        if (!expected.equals(required(role + ".user"))) throw new IllegalStateException("Unexpected G7 account");
    }

    public static Properties load(Path path) {
        try {
            if (!path.isAbsolute() || !Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)
                    || !path.equals(path.toRealPath()) || Files.size(path) > 262144)
                throw new IllegalStateException("Protected regular configuration file required");
            var result = new Properties();
            try (var input = Files.newInputStream(path, LinkOption.NOFOLLOW_LINKS)) { result.load(input); }
            return result;
        } catch (IOException failure) { throw new IllegalStateException("Protected G7 configuration unavailable"); }
    }
    public static void configureTls(String side) {
        var p = load(Path.of("/run/g7/" + side + "/database.properties"));
        System.setProperty("javax.net.ssl.trustStore", "/run/g7/" + side + "/trust.p12");
        System.setProperty("javax.net.ssl.trustStoreType", "PKCS12");
        System.setProperty("javax.net.ssl.trustStorePassword", p.getProperty("trustPassword"));
    }
    private String required(String key) {
        String value = configuration.getProperty(key);
        if (value == null || value.isBlank()) throw new IllegalStateException("Missing G7 database binding: " + key);
        return value;
    }
    @Override public Connection getConnection() throws SQLException {
        var options = new Properties();
        options.setProperty("user", required(role + ".user"));
        options.setProperty("password", required(role + ".password"));
        options.setProperty("sslMode", "VERIFY_IDENTITY");
        options.setProperty("trustCertificateKeyStoreUrl", "file:/run/g7/" + side + "/trust.p12");
        options.setProperty("trustCertificateKeyStoreType", "PKCS12");
        options.setProperty("trustCertificateKeyStorePassword", required("trustPassword"));
        options.setProperty("fallbackToSystemTrustStore", "false");
        options.setProperty("connectionTimeZone", "UTC");
        options.setProperty("forceConnectionTimeZoneToSession", "true");
        options.setProperty("characterEncoding", "UTF-8");
        options.setProperty("connectTimeout", "3000");
        options.setProperty("socketTimeout", "30000");
        Connection connection = DriverManager.getConnection("jdbc:mysql://" + side + "-db:3306/" + required("schema"), options);
        try (var query = connection.createStatement()) {
            try (var rows = query.executeQuery("SELECT @@server_uuid,DATABASE(),CURRENT_USER()")) {
                if (!rows.next() || !required("serverUuid").equalsIgnoreCase(rows.getString(1))
                        || !required("schema").equals(rows.getString(2))
                        || !rows.getString(3).equals(required(role + ".user") + "@%"))
                    throw new SQLException("G7 database UUID/schema/account mismatch");
            }
            try (var rows = query.executeQuery("SHOW SESSION STATUS LIKE 'Ssl_cipher'")) {
                if (!rows.next() || rows.getString(2) == null || rows.getString(2).isBlank())
                    throw new SQLException("G7 database TLS missing");
            }
            return connection;
        } catch (SQLException | RuntimeException failure) {
            connection.close();
            throw failure;
        }
    }
    @Override public Connection getConnection(String user, String password) throws SQLException {
        throw new SQLException("G7 credential override prohibited");
    }
}
