package vn.utbridora.auth.partner;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.ai.G2bMysqlFixture;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import static vn.utbridora.auth.partner.AssistantController.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Explicit-only physical SQL proof, on a separate synthetic schema in the owned MySQL process. */
class AssistantStatsMysqlProof {
    static JdbcTemplate jdbc;
    final String actor=key(),school=key(),otherSchool=key(),term=key(),otherTerm=key(),org=key(),otherOrg=key();
    static String key(){return UUID.randomUUID().toString();}
    final AuthorizationPolicy core=mock(AuthorizationPolicy.class);final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);
    final StudentTermScopePort links=mock(StudentTermScopePort.class);final TermReferencePort terms=mock(TermReferencePort.class);
    AppPrincipal principal;AssistantLiveStatsService service;AssistantKnowledge knowledge;
    @BeforeAll static void schema(){
        jdbc=G2bMysqlFixture.connect("utbridora_g2b_stats_isolated");
        jdbc.execute("CREATE TABLE IF NOT EXISTS student_profiles(id VARCHAR(36) PRIMARY KEY,user_id VARCHAR(36) UNIQUE,skills_declared BOOLEAN)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS student_profile_skills(profile_id VARCHAR(36),skill_code VARCHAR(64),level INT,years_practice TEXT,ordinal INT,PRIMARY KEY(profile_id,skill_code),FOREIGN KEY(profile_id) REFERENCES student_profiles(id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS demands(id VARCHAR(36) PRIMARY KEY,enterprise_org_id VARCHAR(36),school_org_id VARCHAR(36),term_id VARCHAR(36),data_json JSON,soft_deleted_at DATETIME(6))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS cooperations(id VARCHAR(36) PRIMARY KEY,demand_id VARCHAR(36),enterprise_org_id VARCHAR(36),school_org_id VARCHAR(36),term_id VARCHAR(36),state VARCHAR(32),published_at DATETIME(6),closed_at DATETIME(6),FOREIGN KEY(demand_id) REFERENCES demands(id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_cohorts(id VARCHAR(36) PRIMARY KEY,enterprise_org_id VARCHAR(36),school_org_id VARCHAR(36),term_id VARCHAR(36))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_groups(id VARCHAR(36) PRIMARY KEY,cohort_id VARCHAR(36),FOREIGN KEY(cohort_id) REFERENCES internship_cohorts(id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_cases(id VARCHAR(36) PRIMARY KEY,enterprise_org_id VARCHAR(36),school_org_id VARCHAR(36),term_id VARCHAR(36),student_user_id VARCHAR(36),state VARCHAR(32))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_tasks(id VARCHAR(36) PRIMARY KEY,group_id VARCHAR(36),due_at DATETIME(6),FOREIGN KEY(group_id) REFERENCES internship_groups(id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_task_assignments(id VARCHAR(36) PRIMARY KEY,task_id VARCHAR(36),case_id VARCHAR(36),student_user_id VARCHAR(36),state VARCHAR(32),UNIQUE(task_id,case_id),FOREIGN KEY(task_id) REFERENCES internship_tasks(id),FOREIGN KEY(case_id) REFERENCES internship_cases(id))");
    }
    @BeforeEach void authority(){
        principal=new AppPrincipal(actor,"synthetic@synthetic.test",null,1,List.of());knowledge=new AssistantKnowledge(jdbc);
        when(core.isSelf(any(),eq(actor))).thenReturn(true);when(core.hasOrganization(any(),eq(org),any(),anyString())).thenReturn(true);when(core.hasOrganization(any(),eq(school),any(),anyString())).thenReturn(true);
        when(links.schoolOfLinkedTerm(actor,term)).thenReturn(Optional.of(school));when(terms.findById(term)).thenReturn(Optional.of(new TermReferencePort.TermReference(term,"Synthetic",school,LocalDate.of(2026,12,1),LocalDate.of(2026,12,31),TermReferencePort.Status.ACTIVE,1)));
        when(authority.assignments(any())).thenReturn(List.of(new WorkspaceAuthority.Assignment(key(),"HR",actor,new WorkspaceAuthority.Scope(school,org,term,null,null),true,Instant.EPOCH,null,1,key(),null)));
        service=new AssistantLiveStatsService(jdbc,new AssistantStatsAccess(jdbc,core,mock(SchoolDelegationAccess.class),authority,links,terms));
    }
    void profile(){jdbc.update("INSERT INTO student_profiles VALUES (?,?,true)",key(),actor);}
    void demand(String enterprise,String targetSchool,String targetTerm,String code){
        String id=key();String raw=AssistantSkillGapTest.data(targetSchool,targetTerm,code==null?List.of():List.of(new SkillCriterion(code,null,null)),List.of());
        jdbc.update("INSERT INTO demands VALUES (?,?,?,?,?,NULL)",id,enterprise,targetSchool,targetTerm,raw);
        jdbc.update("INSERT INTO cooperations VALUES (?,?,?,?,?,'APPROVED',UTC_TIMESTAMP(6)-INTERVAL 1 DAY,UTC_TIMESTAMP(6)+INTERVAL 1 DAY)",key(),id,enterprise,targetSchool,targetTerm);
    }
    Answer student(String message){return service.tryAnswer(principal,knowledge.portalContext(Set.of("STUDENT"),"/ho-so",null),new Chat(message,List.of(),null,"/ho-so",null,null,new StatsSelection(null,school,term,null,null,"STUDENT"))).orElseThrow();}
    @Test void skillQueryReads145RowsAcrossTwoOrganizationsAndExcludesOtherSchoolsTermsAndUnpublishedData(){
        profile();for(int i=0;i<145;i++)demand(i%2==0?org:otherOrg,school,term,i==144?"AFTER100":null);
        demand(org,otherSchool,term,"FOREIGN_SCHOOL");demand(org,school,otherTerm,"FOREIGN_TERM");demand(org,school,term,"UNPUBLISHED");
        jdbc.update("UPDATE cooperations c JOIN demands d ON d.id=c.demand_id SET c.published_at=UTC_TIMESTAMP(6)+INTERVAL 1 DAY WHERE d.enterprise_org_id=? AND JSON_UNQUOTE(JSON_EXTRACT(d.data_json,'$.required.skills[0].skillCode'))='UNPUBLISHED'",org);
        var result=student("Tôi thiếu kỹ năng gì?");assertTrue(result.coverage().complete());assertEquals(145L,result.coverage().evaluatedRecords());assertEquals(145L,result.coverage().totalRecords());
        assertTrue(result.reply().contains("AFTER100"));assertFalse(result.reply().contains("FOREIGN_"));assertFalse(result.reply().contains("UNPUBLISHED"));
        System.out.println("G2B_F09_MYSQL rows=145 pages=2 organizations=2 foreignSchoolTermAndUnpublished=EXCLUDED");
    }
    @Test void enterpriseCountsUseTheSelectedOrganizationSchoolAndTerm(){
        for(int i=0;i<3;i++)demand(org,school,term,null);for(int i=0;i<4;i++)demand(otherOrg,school,term,null);for(int i=0;i<5;i++)demand(org,school,otherTerm,null);
        jdbc.update("INSERT INTO internship_cohorts VALUES (?,?,?,?)",key(),org,school,term);jdbc.update("INSERT INTO internship_cohorts VALUES (?,?,?,?)",key(),otherOrg,school,term);jdbc.update("INSERT INTO internship_cohorts VALUES (?,?,?,?)",key(),org,school,otherTerm);
        jdbc.update("INSERT INTO internship_cases VALUES (?,?,?,?,?,'IN_PROGRESS')",key(),org,school,term,actor);
        var ctx=knowledge.portalContext(Set.of("ENTERPRISE"),"/enterprise/overview",null);
        var chat=new Chat("Doanh nghiệp tôi có bao nhiêu nhu cầu và đợt?",List.of(),null,"/enterprise/overview",null,null,new StatsSelection(org,school,term,null,null,"ENTERPRISE"));
        var r=service.tryAnswer(principal,ctx,chat).orElseThrow();assertTrue(r.coverage().complete());assertTrue(r.reply().contains("Nhu cầu thực tập: 3"));assertTrue(r.reply().contains("Đợt thực tập đang quản lý: 1"));assertTrue(r.reply().contains("đang thực hiện: 1"));
        var forged=new Chat(chat.message(),List.of(),null,chat.currentPath(),null,null,new StatsSelection(otherOrg,school,term,null,null,"ENTERPRISE"));
        var denied=service.tryAnswer(principal,ctx,forged).orElseThrow();assertFalse(denied.coverage().complete());assertFalse(denied.reply().contains("Nhu cầu thực tập: 4"));
    }
    String group(String targetTerm){String cohort=key(),group=key();jdbc.update("INSERT INTO internship_cohorts VALUES (?,?,?,?)",cohort,org,school,targetTerm);jdbc.update("INSERT INTO internship_groups VALUES (?,?)",group,cohort);return group;}
    void tasks(String owner,String targetTerm,int count){String group=group(targetTerm),caseId=key();jdbc.update("INSERT INTO internship_cases VALUES (?,?,?,?,?,'IN_PROGRESS')",caseId,org,school,targetTerm,owner);for(int i=0;i<count;i++){String task=key();jdbc.update("INSERT INTO internship_tasks VALUES (?,?,UTC_TIMESTAMP(6)+INTERVAL 1 DAY)",task,group);jdbc.update("INSERT INTO internship_task_assignments VALUES (?,?,?,?,'NEW')",key(),task,caseId,owner);}}
    @Test void studentTaskPaginationDoesNotIncludeOtherStudentsOrTerms(){tasks(actor,term,145);tasks(key(),term,3);tasks(actor,otherTerm,4);var r=student("Tôi có bao nhiêu nhiệm vụ chưa nộp?");assertTrue(r.coverage().complete());assertEquals(145L,r.coverage().evaluatedRecords());assertEquals(145L,r.coverage().totalRecords());assertTrue(r.reply().contains("145 nhiệm vụ"));System.out.println("G2B_F11_MYSQL taskRows=145 pages=2 otherStudentsAndTerms=EXCLUDED");}
    @Test void structurallyInvalidJsonCannotProduceACompleteSkillResult(){profile();demand(org,school,term,null);jdbc.update("UPDATE demands SET data_json='{\"requiredSkills\":[]}' WHERE enterprise_org_id=? AND school_org_id=? AND term_id=?",org,school,term);var r=student("Tôi thiếu kỹ năng gì?");assertFalse(r.coverage().complete());assertEquals(0L,r.coverage().evaluatedRecords());assertTrue(r.reply().contains("chưa đầy đủ"));}
}
