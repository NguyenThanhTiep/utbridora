package vn.utbridora.auth.modules.internship.application;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.contracts.onboarding.TermDependencyPort;
@Component public class OnboardingTermDependencies implements TermDependencyPort {
    private final JdbcTemplate jdbc;public OnboardingTermDependencies(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public String owner(){return "T3";}
    public Map<String,Long> counts(String term){return Map.of("cases",jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases WHERE term_id=? AND state IN ('WAITING_START','IN_PROGRESS')",Long.class,term));}
}
