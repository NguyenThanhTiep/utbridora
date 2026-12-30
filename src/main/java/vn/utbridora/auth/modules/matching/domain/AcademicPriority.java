package vn.utbridora.auth.modules.matching.domain;

import java.util.Comparator;
import java.util.Map;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier.MatchResult;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.AcademicProgress;

/** School-confirmed facts break ties only; no thresholds, eligibility changes or score inflation. */
public final class AcademicPriority {
    private AcademicPriority() {}

    public static Comparator<MatchResult> tieBreaker(Map<String,AcademicProgress> facts) {
        return Comparator.comparing((MatchResult row)->progress(row,facts).studyYear(),Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(row->progress(row,facts).accumulatedCredits(),Comparator.nullsLast(Comparator.reverseOrder()));
    }

    public static Comparator<MatchResult> ranking(Map<String,AcademicProgress> facts) {
        return Comparator.comparing((MatchResult row)->"MATCH".equals(row.overallStatus())?row.fitScore():null,Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(tieBreaker(facts)).thenComparing(MatchResult::studentUserId);
    }

    private static final AcademicProgress UNKNOWN=new AcademicProgress(null,null);
    private static AcademicProgress progress(MatchResult row,Map<String,AcademicProgress> facts) {
        if(!"MATCH".equals(row.overallStatus()) || facts==null) return UNKNOWN;
        AcademicProgress value=facts.get(row.studentUserId());
        return value!=null?value:UNKNOWN;
    }
}
