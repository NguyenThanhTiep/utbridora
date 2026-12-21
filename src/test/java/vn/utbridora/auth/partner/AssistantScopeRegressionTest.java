package vn.utbridora.auth.partner;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.student.port.TermReferencePort;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.partner.AssistantController.*;

class AssistantScopeRegressionTest {
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final AppPrincipal principal=new AppPrincipal("00000000-0000-4000-8000-000000000001","student@synthetic.test",null,1,List.of());
    final AssistantKnowledge knowledge=new AssistantKnowledge(jdbc);
    final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    final StudentTermScopePort links=mock(StudentTermScopePort.class);
    final AssistantStatsAccess access=new AssistantStatsAccess(jdbc,core,mock(SchoolDelegationAccess.class),mock(WorkspaceAuthority.class),links,mock(TermReferencePort.class));
    final String school="00000000-0000-4000-8000-000000000002",term="00000000-0000-4000-8000-000000000003";
    @BeforeEach void currentAuthority(){when(core.isSelf(any(),eq(principal.userId()))).thenReturn(true);when(core.hasOrganization(any(),anyString(),any(),anyString())).thenReturn(true);when(links.schoolOfLinkedTerm(principal.userId(),term)).thenReturn(Optional.of(school));when(jdbc.queryForObject(contains("FROM demands"),eq(Long.class),any(Object[].class))).thenReturn(1L);}
    AssistantLiveStatsService service(){return new AssistantLiveStatsService(jdbc,access);}
    Chat studentChat(){return new Chat("Tôi còn thiếu kỹ năng gì?",List.of(),null,"/ho-so",null,null,new StatsSelection(null,school,term,null,null,"STUDENT"));}
    String data(List<SkillCriterion> required,List<SkillCriterion> preferred){return DemandJson.write(new DemandInput(school,term,"Synthetic demand",1,"Synthetic description",null,null,java.time.Instant.parse("2026-12-25T00:00:00Z"),new RequiredCriteria(List.of("IT"),required,new DateRange(java.time.LocalDate.parse("2026-12-01"),java.time.LocalDate.parse("2026-12-31"))),preferred,"synthetic","synthetic"));}
    @Test void readsRequiredAndPreferredFromTheActualDemandShape() {
        when(jdbc.queryForList(anyString(),any(Object[].class))).thenAnswer(call->{String sql=call.getArgument(0);
            if(sql.contains("FROM demands"))return List.of(Map.of("id","demand-1","data_json",data(List.of(new SkillCriterion("JAVA",2,null)),List.of(new SkillCriterion("SQL",null,null)))));
            if(sql.contains("FROM student_profiles"))return List.of(Map.of("skills_declared",true));
            return List.of();});
        var result=service().tryAnswer(principal,knowledge.portalContext(Set.of("STUDENT"),"/ho-so",null),studentChat()).orElseThrow();
        assertTrue(result.reply().contains("JAVA"),"The required.skills collection must be read");
        assertTrue(result.reply().contains("SQL"),"The preferred collection must be read");
        assertTrue(result.reply().contains("bắt buộc"));assertTrue(result.reply().contains("ưu tiên"));
    }
    @Test void unreadableDemandMustNotBecomeAnEnoughSkillsClaim() {
        when(jdbc.queryForList(anyString(),any(Object[].class))).thenAnswer(call->((String)call.getArgument(0)).contains("FROM demands")?List.of(Map.of("id","demand-1","data_json","{broken")):List.of());
        var result=service().tryAnswer(principal,knowledge.portalContext(Set.of("STUDENT"),"/ho-so",null),studentChat()).orElseThrow();
        assertFalse(result.reply().contains("phủ hầu hết"));assertTrue(result.reply().contains("chưa đầy đủ"));
    }
    @Test void theFortyFirstDemandMustNotBeSilentlyOmitted() {
        when(jdbc.queryForObject(contains("FROM demands"),eq(Long.class),any(Object[].class))).thenReturn(45L);
        when(jdbc.queryForList(anyString(),any(Object[].class))).thenAnswer(call->{String sql=call.getArgument(0);
            if(!sql.contains("FROM demands"))return List.of();
            var rows=new ArrayList<Map<String,Object>>();for(int i=0;i<45;i++)rows.add(Map.of("id","demand-"+i,"data_json",data(i==44?List.of(new SkillCriterion("AFTER40",null,null)):List.of(),List.of())));
            return sql.contains("LIMIT 40")?rows.subList(0,40):rows;});
        var result=service().tryAnswer(principal,knowledge.portalContext(Set.of("STUDENT"),"/ho-so",null),studentChat()).orElseThrow();
        assertTrue(result.reply().contains("AFTER40"));assertTrue(result.reply().contains("45"));
    }
    @Test void ambiguousEnterpriseScopeCannotExposeAggregatedCountsFromEveryMembership() {
        when(jdbc.queryForList(anyString(),eq(String.class),any(Object[].class))).thenReturn(List.of("00000000-0000-4000-8000-000000000010","00000000-0000-4000-8000-000000000020"));
        when(jdbc.queryForObject(anyString(),eq(Long.class),any(Object[].class))).thenReturn(999L);
        var result=service().tryAnswer(principal,knowledge.portalContext(Set.of("ENTERPRISE"),"/enterprise/overview",null),new Chat("Doanh nghiệp tôi đang có bao nhiêu đợt?",List.of(),null,"/enterprise/overview",null)).orElseThrow();
        assertFalse(result.reply().contains("999"));assertTrue(result.reply().contains("chọn"));
    }
}
