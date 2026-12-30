package vn.utbridora.dataflow.persistence;

import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLNonTransientConnectionException;
import java.util.Objects;
import java.util.Properties;
import java.util.UUID;

/**
 * Checks the actual server, selected schema and SQL account on every acquired connection,
 * before passing it to JdbcTemplate or Flyway. The host preflight establishes resource ownership.
 */
final class OwnedDataflowDataSource extends DriverManagerDataSource {
    enum Role {
        RUNTIME("df_app"),
        MIGRATION("df_migrator");

        private final String account;

        Role(String account) {
            this.account = account;
        }
    }

    private static final String IDENTITY_SQL = "SELECT @@server_uuid, DATABASE(), CURRENT_USER(), @@port";
    private final DataflowDatabaseTarget target;
    private final Role role;

    OwnedDataflowDataSource(DataflowDatabaseTarget target, Role role, String password) {
        if (password == null || password.isBlank()) throw new IllegalArgumentException("DataFlow database credential is required");
        this.target = Objects.requireNonNull(target);
        this.role = Objects.requireNonNull(role);
        setUrl(target.jdbcUrl());
        setUsername(role.account);
        setPassword(password);
    }

    @Override
    protected Connection getConnectionFromDriver(Properties properties) throws SQLException {
        if (!role.account.equals(properties.getProperty("user"))
                || !Objects.equals(getPassword(), properties.getProperty("password"))
                || !target.jdbcUrl().equals(getUrl())) {
            throw rejected();
        }
        Connection connection = null;
        try {
            connection = super.getConnectionFromDriver(properties);
            try (var statement = connection.prepareStatement(IDENTITY_SQL);
                 var result = statement.executeQuery()) {
                if (!result.next() || !identityMatches(target, role, result.getString(1),
                        result.getString(2), result.getString(3), result.getInt(4))) {
                    throw rejected();
                }
            }
            return connection;
        } catch (SQLException failure) {
            if (connection != null) {
                try {
                    connection.close();
                } catch (SQLException ignored) {
                    // The original, sanitized SQL state is retained.
                }
            }
            throw new SQLNonTransientConnectionException("DataFlow database identity or connection check failed",
                    failure.getSQLState(), failure.getErrorCode());
        }
    }

    static boolean identityMatches(DataflowDatabaseTarget target, Role role, String server, String schema,
                                   String account, int internalPort) {
        if (server == null || server.length() != 36 || account == null) return false;
        int separator = account.indexOf('@');
        try {
            return target.serverUuid().equals(UUID.fromString(server)) && target.schema().equals(schema)
                    && separator > 0 && role.account.equals(account.substring(0, separator))
                    && internalPort == 3306;
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private static SQLException rejected() {
        return new SQLNonTransientConnectionException("Unverified DataFlow connection target", "08004");
    }
}
