package vn.utbridora.auth.onboarding;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.contracts.onboarding.TermDependencyPort;
@Component public class ImportTermDependencies implements TermDependencyPort {
    private final JdbcTemplate jdbc;public ImportTermDependencies(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public String owner(){return "T1_IMPORT";}
    public Map<String,Long> counts(String term){return Map.of("imports",jdbc.queryForObject("SELECT COUNT(*) FROM student_import_jobs WHERE term_id=? AND (state IN ('VALIDATING','PROCESSING') OR state='PREVIEW_READY' AND preview_expires_at>UTC_TIMESTAMP(6))",Long.class,term));}
}
