package vn.utbridora.auth.modules.matching.domain;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.AcademicProgress;

import static org.junit.jupiter.api.Assertions.*;

class AcademicPriorityNullFactRegressionTest {

    @Test
    void rankingTreatsExplicitNullMapValueAndNullMapAsUnknownWithoutNpe() {
        Map<String, AcademicProgress> facts = new HashMap<>();
        facts.put("stu-1", null);
        facts.put("stu-2", new AcademicProgress(4, new BigDecimal("120")));

        StrictClassifier.MatchResult r1 = new StrictClassifier.MatchResult(
            "stu-1", "s1", 1L, "h1", "MATCH", new BigDecimal("90"), List.of());
        StrictClassifier.MatchResult r2 = new StrictClassifier.MatchResult(
            "stu-2", "s2", 1L, "h2", "MATCH", new BigDecimal("90"), List.of());

        var comparator = AcademicPriority.ranking(facts);
        int cmp = assertDoesNotThrow(() -> comparator.compare(r1, r2));
        assertTrue(cmp > 0, "Student with known academic progress should rank ahead of student with null progress");

        assertDoesNotThrow(() -> AcademicPriority.ranking(null).compare(r1, r2));
    }
}
