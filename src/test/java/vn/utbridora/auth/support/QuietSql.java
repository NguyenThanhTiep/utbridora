package vn.utbridora.auth.support;
/** Fixture SQL values are not useful test output; avoid logging pressure during provider timing checks. */
public final class QuietSql {
    private QuietSql(){}
    public static void apply(){var logging=org.springframework.boot.logging.LoggingSystem.get(QuietSql.class.getClassLoader());for(String name:java.util.List.of("org.springframework.jdbc","org.springframework.jdbc.core","org.springframework.jdbc.core.JdbcTemplate","org.springframework.jdbc.core.StatementCreatorUtils"))logging.setLogLevel(name,org.springframework.boot.logging.LogLevel.WARN);}
}
