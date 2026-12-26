package vn.utbridora.auth.modules.matching;

import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import vn.utbridora.auth.modules.matching.domain.AcademicPriority;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier.MatchResult;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.AcademicProgress;

class AcademicPriorityTest {
    private MatchResult row(String id,String status,String score) {return new MatchResult(id,"snapshot",1,"hash",status,score==null?null:new BigDecimal(score),List.of());}
    @Test void equalScoresUseYearThenCreditsAndStableIdWithoutDroppingUnknownFacts() {
        var unknown=row("a","MATCH","80");var junior=row("b","MATCH","80");var senior=row("c","MATCH","80");var moreCredits=row("d","MATCH","80");
        var facts=Map.of("b",new AcademicProgress(3,new BigDecimal("150")),"c",new AcademicProgress(4,new BigDecimal("90")),"d",new AcademicProgress(4,new BigDecimal("110")));
        var ranked=List.of(unknown,junior,senior,moreCredits).stream().sorted(AcademicPriority.ranking(facts)).toList();
        assertEquals(List.of(moreCredits,senior,junior,unknown),ranked);
        assertEquals(4,ranked.size());assertTrue(ranked.stream().allMatch(r->r.overallStatus().equals("MATCH") && r.fitScore()!=null && r.fitScore().compareTo(new BigDecimal("80"))==0));
        assertEquals(List.of(unknown,junior),List.of(junior,unknown).stream().sorted(AcademicPriority.ranking(Map.of())).toList());
    }
    @Test void academicsNeverOverrideHigherFitScoresOrRankNonMatchingStudents() {
        var higherScore=row("a","MATCH","90");var senior=row("b","MATCH","80");
        var facts=Map.of("a",new AcademicProgress(1,BigDecimal.ZERO),"b",new AcademicProgress(5,new BigDecimal("200")));
        assertEquals(List.of(higherScore,senior),List.of(senior,higherScore).stream().sorted(AcademicPriority.ranking(facts)).toList());
        var missing=row("a","MISSING_DATA",null);var failed=row("b","NOT_MATCH",null);
        assertEquals(List.of(missing,failed),List.of(failed,missing).stream().sorted(AcademicPriority.ranking(facts)).toList());
    }
}
