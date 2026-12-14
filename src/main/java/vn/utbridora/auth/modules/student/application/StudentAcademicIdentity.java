package vn.utbridora.auth.modules.student.application;

import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Academic identity only. Callers must first authorize the owner or the requested profile fields. */
@Component
public class StudentAcademicIdentity {
    public record Identity(String fullName, String studentCode) {}
    private final JdbcTemplate jdbc;
    public StudentAcademicIdentity(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    public Optional<Identity> find(String student, String school, String term) {
        return jdbc.query("""
            SELECT r.full_name,r.student_code
            FROM student_term_eligibilities e
            JOIN student_rosters r ON r.id=e.student_roster_id
              AND r.user_id=e.user_id AND r.school_org_id=e.school_org_id
            JOIN terms t ON t.id=e.term_id AND t.school_org_id=e.school_org_id
            WHERE e.user_id=? AND e.school_org_id=? AND e.term_id=?
            """,(row,n)->new Identity(row.getString("full_name"),row.getString("student_code")),student,school,term)
            .stream().findFirst();
    }
}
