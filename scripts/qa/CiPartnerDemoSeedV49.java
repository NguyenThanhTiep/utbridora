import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.bootstrap.SyntheticDatasetImporter;

/**
 * CI-only helper for `.github/workflows/qa-fullweb.yml`:
 * Migrates an empty MySQL schema to V49 (required by SyntheticDatasetImporter),
 * imports the 2,080 synthetic demo accounts, records partner_demo_scope + runtime properties,
 * so the backend container can then migrate V50..latest and boot PartnerDemoBootstrap cleanly.
 */
public final class CiPartnerDemoSeedV49 {
    private CiPartnerDemoSeedV49() {}

    public static void main(String[] args) throws Exception {
        String url = required("DB_URL");
        String user = required("DB_USER");
        String password = required("DB_PASSWORD");
        String demoPassword = required("DEMO_PASSWORD");
        String emailMode = System.getenv().getOrDefault("DATASET_EMAIL_MODE", "test");
        String gmailBase = System.getenv().getOrDefault("DATASET_GMAIL_BASE", "");

        var binding = new SyntheticDatasetImporter.EmailBinding(emailMode, gmailBase);
        SyntheticDatasetImporter.preflight(demoPassword, binding);

        var ds = new DriverManagerDataSource(url, user, password);
        var jdbc = new JdbcTemplate(ds);

        int tables = jdbc.queryForObject(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()",
            Integer.class
        );
        if (tables == 0) {
            Flyway.configure()
                .dataSource(ds)
                .locations("classpath:db/migration")
                .target("49")
                .cleanDisabled(true)
                .load()
                .migrate();
        }

        var tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
        var result = new SyntheticDatasetImporter(jdbc, tx, ds, new BCryptPasswordEncoder())
            .load(demoPassword, binding);

        if ("EXISTING_DATABASE_PRESERVED".equals(result.status())) {
            throw new IllegalStateException("Target contains existing data; refusing to overwrite");
        }

        if (tables == 0) {
            jdbc.execute(
                "CREATE TABLE partner_demo_scope("
                    + "id INT PRIMARY KEY,"
                    + "scope_id VARCHAR(64) NOT NULL,"
                    + "server_uuid VARCHAR(64) NOT NULL,"
                    + "created_at DATETIME(6) NOT NULL)"
            );
            jdbc.update(
                "INSERT INTO partner_demo_scope VALUES(1,'PARTNER_DEMO_20261130',@@server_uuid,UTC_TIMESTAMP(6))"
            );
        }

        String serverUuid = jdbc.queryForObject("SELECT @@server_uuid", String.class);
        Path runtimeRoot = Path.of("/data/partner-demo");
        if (Files.isDirectory(runtimeRoot)) {
            Path tmp = Files.createTempFile(runtimeRoot, "scope-", ".properties");
            try {
                Files.writeString(
                    tmp,
                    "app.demo.partner.expected-server-uuid=" + serverUuid + "\n",
                    StandardCharsets.UTF_8
                );
                Files.move(
                    tmp,
                    runtimeRoot.resolve("partner-demo.properties"),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE
                );
            } finally {
                Files.deleteIfExists(tmp);
            }
        }
        System.out.println(
            "CI_V49_DATASET_IMPORT_OK status=" + result.status()
                + " accounts=" + result.accounts()
                + " rows=" + result.rows()
        );
    }

    private static String required(String key) {
        String val = System.getenv(key);
        if (val == null || val.isBlank()) {
            throw new IllegalArgumentException("Missing env " + key);
        }
        return val;
    }
}
