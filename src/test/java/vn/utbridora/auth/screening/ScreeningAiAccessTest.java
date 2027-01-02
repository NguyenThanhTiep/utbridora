package vn.utbridora.auth.screening;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.screening.ScreeningAiModels.*;
import static vn.utbridora.auth.screening.ScreeningAiDraftsTest.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ScreeningAiAccessTest {
    final String org=UUID.randomUUID().toString(),school=UUID.randomUUID().toString(),term=UUID.randomUUID().toString(),demandId=UUID.randomUUID().toString();
    final ScreeningStore store=mock(ScreeningStore.class);final JdbcTemplate jdbc=mock(JdbcTemplate.class);final ScreeningAuthority authority=mock(ScreeningAuthority.class);final DemandRepository demands=mock(DemandRepository.class);final Authentication auth=mock(Authentication.class);
    ScreeningAiAccess access;Map<String,Object> coop,plan,template;Map<String,Object> termRow;
    final Set<String> caps=new HashSet<>(Set.of("SCREENING_MANAGE","SCREENING_TEMPLATE_MANAGE","INTERVIEW","ASSESS"));
    @BeforeEach void init(){
        // Real store only supplies dependencies; owner reads and canonical guards are isolated mocks.
        var actual=new ScreeningStore(jdbc,authority,mock(vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort.class),mock(vn.utbridora.auth.operations.OperationLedger.class),mock(vn.utbridora.auth.audit.AuditService.class));
        access=new ScreeningAiAccess(spy(actual),demands);var s=access.store;
        when(auth.isAuthenticated()).thenReturn(true);when(auth.getPrincipal()).thenReturn(new vn.utbridora.auth.security.AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",0,List.of()));
        coop=new HashMap<>(Map.of("id",COOP.toString(),"enterprise_org_id",org,"school_org_id",school,"term_id",term,"demand_id",demandId,"state","APPROVED","term_status","ACTIVE","version",1L));
        doReturn(coop).when(s).cooperation(COOP.toString());
        plan=new HashMap<>(Map.of("id",PLAN.toString(),"cooperation_id",COOP.toString(),"enterprise_org_id",org,"school_org_id",school,"version",1L,"state","DRAFT"));doReturn(plan).when(s).plan(PLAN.toString());
        doReturn(List.of(new HashMap<>(Map.of("roundNo",1,"method","INTERVIEW")))).when(s).rounds(plan);
        template=new HashMap<>(Map.of("id",TEMPLATE.toString(),"enterprise_org_id",org,"school_org_id",school,"state","PUBLISHED","version",1L,"duration_minutes",45,"instructions","Hãy thiết kế truy vấn SQL theo yêu cầu."));doReturn(template).when(s).template(TEMPLATE.toString());
        termRow=new HashMap<>(Map.of("school_org_id",school,"status","ACTIVE","end_date",java.sql.Date.valueOf("2030-12-31")));when(jdbc.queryForMap(contains("FROM terms"),eq(term))).thenReturn(termRow);
        var data=new DemandInput(school,term,"Thực tập Java","1".length(),"Cần tuyển sinh viên thực tập Java và SQL",null,null,Instant.now().plusSeconds(3600),new RequiredCriteria(List.of(),List.of(),new DateRange(LocalDate.of(2027,1,1),LocalDate.of(2027,4,1))),List.of(),"academic-v1","skills-v1");
        when(demands.findForRead(demandId,org)).thenReturn(Optional.of(new DemandRepository.StoredDemand(demandId,org,"READY",1,1,"hash",data,Instant.now(),Instant.now(),null,COOP.toString())));
        when(authority.mandate(eq(auth),eq(org),eq(school),anyString())).thenAnswer(i->{if(!caps.contains(i.getArgument(3)))throw failure(404,"RESOURCE_NOT_FOUND");return Map.of("id","mandate");});
        doAnswer(i->{if(!caps.contains(i.getArgument(2)))throw failure(404,"RESOURCE_NOT_FOUND");return null;}).when(authority).require(eq(auth),anyMap(),anyString());
    }
    @Test void planRequiresManageButNeverInterviewOrAssess(){caps.clear();caps.add("SCREENING_MANAGE");assertDoesNotThrow(()->access.plan(auth,request(2)));verify(authority,never()).require(any(),anyMap(),anyString());verify(jdbc,never()).update(anyString(),any(Object[].class));verifyNoInteractions(access.store.source,access.store.ledger,access.store.audit);}
    @Test void manageDoesNotGrantQuestionOrScoringRights(){caps.clear();caps.add("SCREENING_MANAGE");for(String part:List.of("QUESTIONS","SCORING"))assertThrows(OperationFailure.class,()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),part,"")));verifyNoInteractions(demands);}
    @Test void interviewerCanOnlyRequestInterviewQuestions(){caps.clear();caps.add("INTERVIEW");assertDoesNotThrow(()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),"QUESTIONS","")));assertThrows(OperationFailure.class,()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),"SCORING","")));assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));}
    @Test void assessorCanOnlyRequestScoreSuggestions(){caps.clear();caps.add("ASSESS");assertDoesNotThrow(()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),"SCORING","")));assertThrows(OperationFailure.class,()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),"QUESTIONS","")));}
    @Test void templateAuthorDoesNotRequireOrAcquireManage(){caps.clear();caps.add("SCREENING_TEMPLATE_MANAGE");var r=access.content(auth,new ContentRequest(CONTEXT,new Spec(1,"WRITTEN",45,TEMPLATE,"Java SQL"),"QUESTIONS",""));assertTrue(r.narrative().contains("truy vấn SQL"));assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));}
    @Test void planDoesNotReadTemplateInstructionsForManager(){caps.clear();caps.add("SCREENING_MANAGE");assertFalse(access.plan(auth,request(2)).narrative().contains("truy vấn SQL"));}
    @Test void noPlanAssignmentCannotAuthorInterviewOrScore(){for(String part:List.of("QUESTIONS","SCORING"))assertThrows(OperationFailure.class,()->access.content(auth,new ContentRequest(CONTEXT,specs(1).getFirst(),part,"")));verifyNoInteractions(demands);}
    @Test void absentPermissionIsCheckedBeforeDemandRead(){caps.clear();assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));verifyNoInteractions(demands);}
    @ParameterizedTest @ValueSource(strings={"SUBMITTED","REJECTED","CLOSED"}) void onlyApprovedCooperations(String state){coop.put("state",state);assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));verifyNoInteractions(demands);}
    @Test void inactiveTermDenied(){coop.put("term_status","CLOSED");assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));}
    @Test void expiredActiveTermDenied(){termRow.put("end_date",java.sql.Date.valueOf("2020-01-01"));assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));verifyNoInteractions(demands);}
    @Test void foreignSchoolTermDenied(){termRow.put("school_org_id",UUID.randomUUID().toString());assertThrows(OperationFailure.class,()->access.plan(auth,request(1)));}
    @Test void crossCooperationPlanDenied(){plan.put("cooperation_id",UUID.randomUUID().toString());assertThrows(OperationFailure.class,()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),"QUESTIONS","")));}
    @Test void staleVersionDenied(){plan.put("version",2L);assertEquals(409,assertThrows(OperationFailure.class,()->access.content(auth,new ContentRequest(new Context(COOP,PLAN,1L),specs(1).getFirst(),"QUESTIONS",""))).status);}
    @Test void templateMissingBlocksWrittenButNotInterview(){assertThrows(OperationFailure.class,()->access.plan(auth,new Request(CONTEXT,window(30),"AUTO",List.of(new Spec(1,"WRITTEN",45,null,"Java")),"")));assertDoesNotThrow(()->access.plan(auth,request(1)));}
    @ParameterizedTest @ValueSource(strings={"DRAFT","CLOSED"}) void unpublishedTemplateDenied(String state){template.put("state",state);assertThrows(OperationFailure.class,()->access.plan(auth,request(2)));}
    @Test void foreignTemplateAndMismatchedDurationDenied(){template.put("school_org_id",UUID.randomUUID().toString());assertThrows(OperationFailure.class,()->access.plan(auth,request(2)));template.put("school_org_id",school);template.put("duration_minutes",30);assertThrows(OperationFailure.class,()->access.plan(auth,request(2)));}
    @Test void currentSnapshotChangesWhenTemplateVersionChanges(){var old=access.plan(auth,request(2));template.put("version",2L);assertNotEquals(old.stamp(),access.plan(auth,request(2)).stamp());}
    @Test void fakeSpringTransactionsEndBeforeProviderHttp(){
        var manager=new org.springframework.transaction.support.AbstractPlatformTransactionManager(){protected Object doGetTransaction(){return new Object();}protected void doBegin(Object t,org.springframework.transaction.TransactionDefinition d){}protected void doCommit(org.springframework.transaction.support.DefaultTransactionStatus s){}protected void doRollback(org.springframework.transaction.support.DefaultTransactionStatus s){}};
        var f=new org.springframework.aop.framework.ProxyFactory(access);f.setProxyTargetClass(true);f.addAdvice(new org.springframework.transaction.interceptor.TransactionInterceptor(manager,new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()));
        var proxied=(ScreeningAiAccess)f.getProxy();var c=vn.utbridora.auth.ai.AiTestConnections.create(vn.utbridora.auth.ai.AiTestConnections.environment(),(q,b)->{assertFalse(TransactionSynchronizationManager.isActualTransactionActive());return ScreeningAiDraftsTest.wire("{\"rounds\":[{\"roundNo\":1,\"title\":\"API\",\"objective\":\"Đánh giá chuyên môn\",\"criteria\":[\"Đúng yêu cầu\"]}]}");});
        assertEquals("gemini",new ScreeningAiDrafts(proxied,c).plan(auth,request(1)).source());
    }
}
