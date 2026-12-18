package vn.utbridora.auth.modules.matching.domain;

import java.math.BigDecimal;
import java.util.ArrayList;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.AcademicProgress;
import static vn.utbridora.auth.modules.matching.domain.StrictClassifier.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Additional school requirements; preference ranking never changes eligibility or fitScore. */
public final class AcademicMatching {
    private AcademicMatching() {}
    public record Criteria(Integer minStudyYear,Integer maxStudyYear,BigDecimal minAccumulatedCredits) {
        public void validate() {
            if((minStudyYear!=null && (minStudyYear<1 || minStudyYear>12)) ||
               (maxStudyYear!=null && (maxStudyYear<1 || maxStudyYear>12)) ||
               (minStudyYear!=null && maxStudyYear!=null && minStudyYear>maxStudyYear) ||
               (minAccumulatedCredits!=null && (minAccumulatedCredits.signum()<0 || minAccumulatedCredits.compareTo(new BigDecimal("1000"))>0 || minAccumulatedCredits.stripTrailingZeros().scale()>2)))
                throw failure(400,"SCHEMA_VALIDATION");
        }
    }
    public static MatchResult apply(MatchResult base,Criteria criteria,AcademicProgress progress) {
        if(criteria==null) return base;
        var details=new ArrayList<>(base.details());
        if(criteria.minStudyYear()!=null || criteria.maxStudyYear()!=null) {
            Integer year=progress==null?null:progress.studyYear();
            Status status=year==null?Status.UNKNOWN:
                (criteria.minStudyYear()==null || year>=criteria.minStudyYear()) && (criteria.maxStudyYear()==null || year<=criteria.maxStudyYear())?Status.PASS:Status.FAIL;
            details.add(criterion("STUDY_YEAR",status));
        }
        if(criteria.minAccumulatedCredits()!=null) {
            BigDecimal credits=progress==null?null:progress.accumulatedCredits();
            details.add(criterion("ACCUMULATED_CREDITS",credits==null?Status.UNKNOWN:credits.compareTo(criteria.minAccumulatedCredits())>=0?Status.PASS:Status.FAIL));
        }
        String status=details.stream().anyMatch(d->d.type().equals("REQUIRED") && d.status()==Status.FAIL)?"NOT_MATCH":
            details.stream().anyMatch(d->d.type().equals("REQUIRED") && d.status()==Status.UNKNOWN)?"MISSING_DATA":"MATCH";
        return new MatchResult(base.studentUserId(),base.profileSnapshotId(),base.profileVersion(),base.relevantHash(),status,
            status.equals("MATCH")?base.fitScore():null,details);
    }
    private static CriterionEvaluation criterion(String code,Status status) {
        return new CriterionEvaluation(code,"REQUIRED",code,status,status==Status.PASS?"SATISFIED":status==Status.FAIL?"REQUIRED_NOT_SATISFIED":"DATA_NOT_DECLARED");
    }
}
