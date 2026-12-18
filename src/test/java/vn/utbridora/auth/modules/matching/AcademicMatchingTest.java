package vn.utbridora.auth.modules.matching;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import vn.utbridora.auth.modules.matching.domain.AcademicMatching;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier.*;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.AcademicProgress;

class AcademicMatchingTest {
    private MatchResult match() {return new MatchResult("student","snapshot",1,"hash","MATCH",new BigDecimal("66.67"),List.of(new CriterionEvaluation("JAVA","REQUIRED","SKILL",Status.PASS,"SATISFIED")));}
    @Test void thresholdsAreInclusiveAndNeverInflateScore() {
        var criteria=new AcademicMatching.Criteria(3,4,new BigDecimal("90"));criteria.validate();
        var result=AcademicMatching.apply(match(),criteria,new AcademicProgress(3,new BigDecimal("90.00")));
        assertEquals("MATCH",result.overallStatus());assertEquals(new BigDecimal("66.67"),result.fitScore());
        assertEquals(3,result.details().size());assertTrue(result.details().stream().allMatch(c->c.status()==Status.PASS));
    }
    @Test void missingFactsAreUnknownAndFailureWinsOverUnknown() {
        var criteria=new AcademicMatching.Criteria(3,4,new BigDecimal("90"));
        assertEquals("MISSING_DATA",AcademicMatching.apply(match(),criteria,null).overallStatus());
        var missing=AcademicMatching.apply(match(),criteria,new AcademicProgress(3,null));
        assertNull(missing.fitScore());assertEquals(Status.UNKNOWN,missing.details().getLast().status());
        assertEquals("NOT_MATCH",AcademicMatching.apply(match(),criteria,new AcademicProgress(2,null)).overallStatus());
        assertEquals("NOT_MATCH",AcademicMatching.apply(match(),criteria,new AcademicProgress(5,new BigDecimal("100"))).overallStatus());
        var failed=new MatchResult("student","snapshot",1,"hash","NOT_MATCH",null,List.of(new CriterionEvaluation("JAVA","REQUIRED","SKILL",Status.FAIL,"REQUIRED_NOT_SATISFIED")));
        assertEquals("NOT_MATCH",AcademicMatching.apply(failed,criteria,null).overallStatus());
    }
    @Test void absentCriteriaKeepLegacyResultAndInvalidRangesAreRejected() {
        var original=match();assertSame(original,AcademicMatching.apply(original,null,null));
        for(var criteria:List.of(new AcademicMatching.Criteria(0,null,null),new AcademicMatching.Criteria(4,2,null),new AcademicMatching.Criteria(null,13,null),new AcademicMatching.Criteria(null,null,new BigDecimal("-1")),new AcademicMatching.Criteria(null,null,new BigDecimal("1.001"))))
            assertThrows(vn.utbridora.auth.operations.OperationFailure.class,criteria::validate);
    }
}
