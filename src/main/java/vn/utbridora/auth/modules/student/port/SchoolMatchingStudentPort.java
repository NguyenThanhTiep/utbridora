package vn.utbridora.auth.modules.student.port;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;
import org.springframework.security.core.Authentication;

/** School-only facts supplied by T2. Identities are transient, never matching snapshots. */
public interface SchoolMatchingStudentPort {
    record AcademicProgress(Integer studyYear, BigDecimal accumulatedCredits) {}
    record Identity(String displayName, String studentCode) {}
    record Context(Map<String, Identity> identities, Set<String> reviewedStudents,
                   boolean canSearchNames, boolean canReviewPreferences, boolean canManageAcademics) {}
    Map<String, AcademicProgress> academicProgress(Authentication auth, String school, String term);
    Context context(Authentication auth, String school, String term, String demandId, boolean loadIdentities);
}
