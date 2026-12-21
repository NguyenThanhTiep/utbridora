package vn.utbridora.auth.partner;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AssistantSkillGapTest {
    static final String SCHOOL=AssistantStatsAccessTest.id(2),TERM=AssistantStatsAccessTest.id(4),ACTOR=AssistantStatsAccessTest.id(1);
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final AssistantStatsAccess.Scope scope=new AssistantStatsAccess.Scope("STUDENT",null,null,SCHOOL,TERM,null,null);
    @BeforeEach void declared(){when(jdbc.queryForList(contains("FROM student_profiles"),eq(ACTOR))).thenReturn(List.of(Map.of("skills_declared",true)));when(jdbc.queryForObject(contains("FROM demands"),eq(Long.class),any(Object[].class))).thenReturn(1L);}
    static String data(String school,String term,List<SkillCriterion> required,List<SkillCriterion> preferred){return DemandJson.write(new DemandInput(school,term,"Synthetic",1,"Synthetic requirements",null,null,Instant.parse("2026-12-31T00:00:00Z"),new RequiredCriteria(List.of("IT"),required,new DateRange(LocalDate.of(2026,12,1),LocalDate.of(2026,12,31))),preferred,"synthetic","synthetic"));}
    String valid(){return data(SCHOOL,TERM,List.of(new SkillCriterion("JAVA",2,null)),List.of());}
    void rows(String raw){when(jdbc.queryForList(contains("FROM demands"),any(Object[].class))).thenReturn(List.of(Map.of("id","synthetic-demand","data_json",raw)));}
    @Test void comparesLevelsAndYearsWithoutTurningPreferredIntoRequired(){
        when(jdbc.queryForList(contains("FROM student_profile_skills"),eq(ACTOR))).thenReturn(List.of(Map.of("skill_code","JAVA","level",2,"years_practice","1"),Map.of("skill_code","SQL","level",5,"years_practice","3")));
        rows(data(SCHOOL,TERM,List.of(new SkillCriterion("JAVA",3,null),new SkillCriterion("SQL",2,new BigDecimal("2"))),List.of(new SkillCriterion("UX",null,null))));
        var result=new AssistantSkillGap(jdbc).answer(ACTOR,scope);assertTrue(result.coverage().complete());
        assertTrue(result.reply().contains("bắt buộc cần bổ sung/kiểm chứng: JAVA"));assertTrue(result.reply().contains("ưu tiên cần bổ sung/kiểm chứng: UX"));assertFalse(result.reply().contains("SQL ("));
    }
    @Test void insufficientPracticeIsNotEnoughEvenWhenTheSkillCodeExists(){when(jdbc.queryForList(contains("FROM student_profile_skills"),eq(ACTOR))).thenReturn(List.of(Map.of("skill_code","JAVA","level",5,"years_practice","0.5")));rows(data(SCHOOL,TERM,List.of(new SkillCriterion("JAVA",null,BigDecimal.ONE)),List.of()));assertTrue(new AssistantSkillGap(jdbc).answer(ACTOR,scope).reply().contains("JAVA (1 nhu cầu)"));}
    @Test void acceptsCanonicalTextCodesIncludingPunctuationInsteadOfInventingAnAsciiOnlySchema(){rows(data(SCHOOL,TERM,List.of(new SkillCriterion("C#",null,null)),List.of()));var r=new AssistantSkillGap(jdbc).answer(ACTOR,scope);assertTrue(r.coverage().complete());assertTrue(r.reply().contains("C#"));}
    @Test void zeroIsNotACanonicalLevelForEitherDemandOrProfile(){rows(data(SCHOOL,TERM,List.of(new SkillCriterion("JAVA",0,null)),List.of()));assertFalse(new AssistantSkillGap(jdbc).answer(ACTOR,scope).coverage().complete());rows(valid());when(jdbc.queryForList(contains("FROM student_profile_skills"),eq(ACTOR))).thenReturn(List.of(Map.of("skill_code","JAVA","level",0,"years_practice","1")));var r=new AssistantSkillGap(jdbc).answer(ACTOR,scope);assertFalse(r.coverage().complete());assertTrue(r.reply().contains("JAVA (1 nhu cầu)"));}
    @ParameterizedTest @ValueSource(strings={"broken","null","array","oldAliases","nullRequired","nullPreferred","badSkill","coercedLevel","negativeLevel","duplicateSkill","foreignSchool","foreignTerm","oversized"})
    void invalidDataIsPartialAndNeverAnEnoughSkillsConclusion(String kind){
        String raw=switch(kind){case "broken"->"{broken";case "null"->"null";case "array"->"[]";case "oldAliases"->"{\"requiredSkills\":[],\"preferredSkills\":[]}";case "nullRequired"->valid().replace(DemandJson.write(new RequiredCriteria(List.of("IT"),List.of(new SkillCriterion("JAVA",2,null)),new DateRange(LocalDate.of(2026,12,1),LocalDate.of(2026,12,31)))),"null");case "nullPreferred"->valid().replace("\"preferred\":[]","\"preferred\":null");case "badSkill"->data(SCHOOL,TERM,List.of(new SkillCriterion("",null,null)),List.of());case "coercedLevel"->valid().replace("\"minLevel\":2","\"minLevel\":\"2\"");case "negativeLevel"->data(SCHOOL,TERM,List.of(new SkillCriterion("JAVA",-1,null)),List.of());case "duplicateSkill"->data(SCHOOL,TERM,List.of(new SkillCriterion("JAVA",null,null),new SkillCriterion("JAVA",null,null)),List.of());case "foreignSchool"->data(AssistantStatsAccessTest.id(99),TERM,List.of(),List.of());case "foreignTerm"->data(SCHOOL,AssistantStatsAccessTest.id(99),List.of(),List.of());default->valid().replace("Synthetic requirements","x".repeat(128_001));};
        assertNotEquals(valid(),raw);rows(raw);var result=new AssistantSkillGap(jdbc).answer(ACTOR,scope);
        assertFalse(result.coverage().complete());assertEquals(0L,result.coverage().evaluatedRecords());assertTrue(result.reply().contains("chưa đầy đủ"));assertFalse(result.reply().contains("phủ hầu hết"));assertTrue(result.reply().contains("Chưa đủ dữ liệu tiêu chí"));
    }
    @Test void aMalformedOwnSkillDoesNotBecomeEvidenceOfMastery(){when(jdbc.queryForList(contains("FROM student_profile_skills"),eq(ACTOR))).thenReturn(List.of(Map.of("skill_code","JAVA","level","bad","years_practice","NaN")));rows(valid());var r=new AssistantSkillGap(jdbc).answer(ACTOR,scope);assertFalse(r.coverage().complete());assertTrue(r.reply().contains("JAVA (1 nhu cầu)"));}
    @Test void anUndeclaredProfileRemainsPartialEvenWhenCriteriaAreReadable(){when(jdbc.queryForList(contains("FROM student_profiles"),eq(ACTOR))).thenReturn(List.of(Map.of("skills_declared",false)));rows(valid());assertFalse(new AssistantSkillGap(jdbc).answer(ACTOR,scope).coverage().complete());}
    @Test void readsTheSecondPageAndReportsItsActualCoverage(){
        var offsets=new ArrayList<Integer>();when(jdbc.queryForObject(contains("FROM demands"),eq(Long.class),any(Object[].class))).thenReturn(145L);
        when(jdbc.queryForList(contains("FROM demands"),any(Object[].class))).thenAnswer(call->{var args=call.getArguments();int offset=((Number)args[args.length-1]).intValue();offsets.add(offset);var rows=new ArrayList<Map<String,Object>>();for(int i=offset;i<Math.min(offset+100,145);i++)rows.add(Map.of("id","d-"+i,"data_json",i==144?data(SCHOOL,TERM,List.of(new SkillCriterion("AFTER100",null,null)),List.of()):data(SCHOOL,TERM,List.of(),List.of())));return rows;});
        var r=new AssistantSkillGap(jdbc).answer(ACTOR,scope);assertTrue(r.coverage().complete());assertEquals(145L,r.coverage().evaluatedRecords());assertEquals(List.of(0,100),offsets);assertTrue(r.reply().contains("AFTER100"));
    }
    @Test void aBoundedScanCannotClaimItCoveredMoreThanItsLimit(){
        when(jdbc.queryForObject(contains("FROM demands"),eq(Long.class),any(Object[].class))).thenReturn(1001L);
        when(jdbc.queryForList(contains("FROM demands"),any(Object[].class))).thenAnswer(call->{var args=call.getArguments();int offset=((Number)args[args.length-1]).intValue();var rows=new ArrayList<Map<String,Object>>();for(int i=offset;i<offset+100;i++)rows.add(Map.of("id","d-"+i,"data_json",data(SCHOOL,TERM,List.of(),List.of())));return rows;});
        var r=new AssistantSkillGap(jdbc).answer(ACTOR,scope);assertFalse(r.coverage().complete());assertEquals(1000L,r.coverage().evaluatedRecords());assertEquals(1001L,r.coverage().totalRecords());assertTrue(r.reply().contains("1000/1001"));
    }
    @Test void aChangedPageCountCannotBecomeACompleteResult(){when(jdbc.queryForObject(contains("FROM demands"),eq(Long.class),any(Object[].class))).thenReturn(2L);rows(valid());assertFalse(new AssistantSkillGap(jdbc).answer(ACTOR,scope).coverage().complete());}
}
