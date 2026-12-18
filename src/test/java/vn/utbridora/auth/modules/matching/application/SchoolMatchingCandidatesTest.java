package vn.utbridora.auth.modules.matching.application;

import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier.MatchResult;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.*;

class SchoolMatchingCandidatesTest {
    private MatchResult result(String id,String state,String score) {return new MatchResult(id,"snapshot",1,"h",state,score==null?null:new BigDecimal(score),List.of());}
    @Test void bothPriorityModesPreserveScoresAndUseReviewedOnlyInsideMatch() {
        var a=result("a","MATCH","40");var b=result("b","MATCH","90");var c=result("c","MATCH","90");
        var context=new Context(Map.of(),Set.of("a","c"),true,true,true);
        assertEquals(List.of(c,a,b),SchoolMatchingCandidates.select(List.of(b,a,c),context,"","ALL","REVIEWED_FIRST"));
        assertEquals(List.of(c,b,a),SchoolMatchingCandidates.select(List.of(a,b,c),context,"","ALL","SCORE_FIRST"));
        assertEquals(new BigDecimal("40"),a.fitScore());
        var missingA=result("a","MISSING_DATA",null);var missingB=result("b","MISSING_DATA",null);
        assertEquals(List.of(missingA,missingB),SchoolMatchingCandidates.select(List.of(missingB,missingA),new Context(Map.of(),Set.of("b"),true,true,true),"","ALL","REVIEWED_FIRST"));
    }
    @Test void searchReviewFiltersAndVietnameseNamesApplyAcrossTheWholeList() {
        var a=result("a","MATCH","40");var b=result("b","MATCH","90");
        var context=new Context(Map.of("a",new Identity("Đặng Anh","SV001"),"b",new Identity("Trần Bình","SV002")),Set.of("b"),true,true,true);
        assertEquals(List.of(a,b),SchoolMatchingCandidates.select(List.of(b,a),context,"","ALL","NAME_ASC"));
        assertEquals(List.of(a),SchoolMatchingCandidates.select(List.of(b,a),context,"dang","ALL","NAME_ASC"));
        assertEquals(List.of(b),SchoolMatchingCandidates.select(List.of(a,b),context,"sv002","REVIEWED","SCORE_FIRST"));
        assertEquals(List.of(a),SchoolMatchingCandidates.select(List.of(b,a),context,"","OTHER","SCORE_FIRST"));
    }
    @Test void bothModesUseAcademicFactsOnlyAfterScoreAndReviewedPriorityAreEqual() {
        var highScore=result("a","MATCH","95");var reviewed=result("b","MATCH","80");
        var senior=result("c","MATCH","80");var moreCredits=result("d","MATCH","80");
        var rows=List.of(senior,reviewed,moreCredits,highScore);
        var context=new Context(Map.of("c",new Identity("Anh","3"),"d",new Identity("Bình","4")),Set.of("b"),true,true,true);
        var facts=Map.of("a",new AcademicProgress(1,BigDecimal.TEN),"b",new AcademicProgress(2,new BigDecimal("60")),"c",new AcademicProgress(4,new BigDecimal("100")),"d",new AcademicProgress(4,new BigDecimal("120")));
        assertEquals(List.of(reviewed,highScore,moreCredits,senior),SchoolMatchingCandidates.select(rows,context,"","ALL","REVIEWED_FIRST",facts));
        assertEquals(List.of(highScore,reviewed,moreCredits,senior),SchoolMatchingCandidates.select(rows,context,"","ALL","SCORE_FIRST",facts));
        assertEquals(List.of(senior,moreCredits),SchoolMatchingCandidates.select(List.of(moreCredits,senior),context,"","ALL","NAME_ASC",facts));
    }
}
