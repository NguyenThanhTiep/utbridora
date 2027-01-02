package vn.utbridora.auth.screening;

import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.*;
import java.util.function.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AccountSecurityPort;
import vn.utbridora.auth.operations.*;
import static vn.utbridora.auth.screening.ScreeningAiModels.*;
import static vn.utbridora.auth.screening.ScreeningAiDraftsTest.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ScreeningAiSaveTest {
    final String enterprise=UUID.randomUUID().toString(),school=UUID.randomUUID().toString(),term=UUID.randomUUID().toString();
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);final ScreeningAuthority authority=mock(ScreeningAuthority.class);final OperationLedger ledger=mock(OperationLedger.class);
    final ScreeningStore store=new ScreeningStore(jdbc,authority,mock(vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort.class),ledger,mock(vn.utbridora.auth.audit.AuditService.class));
    final ScreeningStore s=spy(store);final ScreeningPlans plans=spy(new ScreeningPlans(s,mock(AccountSecurityPort.class)));final Authentication auth=mock(Authentication.class);final ScreeningAiSave service=new ScreeningAiSave(s,plans);
    final String key=UUID.randomUUID().toString();
    @BeforeEach void init(){
        when(auth.isAuthenticated()).thenReturn(true);when(auth.getPrincipal()).thenReturn(new vn.utbridora.auth.security.AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",0,List.of()));
        var c=new HashMap<String,Object>(Map.of("id",COOP.toString(),"enterprise_org_id",enterprise,"school_org_id",school,"term_id",term,"state","APPROVED","term_status","ACTIVE"));doReturn(c).when(s).cooperation(COOP.toString());
        when(jdbc.queryForObject(contains("end_date FROM terms"),eq(java.sql.Date.class),eq(term))).thenReturn(java.sql.Date.valueOf("2030-12-31"));
        doReturn(new HashMap<>(Map.of("state","PUBLISHED","enterprise_org_id",enterprise,"school_org_id",school,"version",1L,"duration_minutes",45))).when(s).template(TEMPLATE.toString());
        when(ledger.execute(any(OperationLedger.Command.class),eq(Map.class),any(),any())).thenAnswer(i->((Supplier<?>)i.getArgument(2)).get());
        doReturn(new HashMap<>(Map.of("id",PLAN.toString(),"version",1L))).when(plans).create(eq(auth),anyString(),any(ScreeningInputs.Plan.class));
        doAnswer(i->{ScreeningInputs.Round in=i.getArgument(3);return new HashMap<>(Map.of("id",PLAN.toString(),"version",in.expectedVersion()+1));}).when(plans).addRound(eq(auth),eq(PLAN.toString()),anyString(),any(ScreeningInputs.Round.class));
    }
    Save save(int count){var specs=specs(count);var w=window(30);var rounds=specs.stream().map(r->new RoundDraft(r.roundNo(),"Tên vòng "+r.roundNo(),"Mục tiêu công khai",r.method(),r.durationMinutes(),r.templateId(),List.of("Tiêu chí công khai"))).toList();var first=rounds.getFirst();return new Save(new ScreeningInputs.Plan(COOP,first.method(),w.opensAt(),w.closesAt(),first.templateId(),first.criteria(),w.activityClosesAt(),w.decisionDueAt(),"MANAGER"),rounds);}
    @Test void fiveRoundsUseOneOuterLedgerAndFourCanonicalAddCommands(){var result=service.save(auth,key,save(5));assertEquals(5L,result.get("version"));verify(plans).create(eq(auth),eq(ScreeningAiSave.child(key,0)),any());for(int i=1;i<5;i++){final int round=i;verify(plans).addRound(eq(auth),eq(PLAN.toString()),eq(ScreeningAiSave.child(key,i)),argThat(r->r.expectedVersion()==round&&r.title().equals("Tên vòng "+(round+1))));}verify(ledger,times(1)).execute(argThat(c->c.operationCode().equals("SCREENING_DRAFT_BUNDLE")&&c.key().equals(key)),eq(Map.class),any(),any());verify(plans,never()).publish(any(),anyString(),anyString(),any());verifyNoInteractions(s.source,s.audit);}
    @Test void twoRoundSnapshotPreserves45And30MinutesInExplicitPayload(){var in=save(2);assertEquals(45,in.rounds().getFirst().durationMinutes());assertEquals(30,in.rounds().getLast().durationMinutes());service.save(auth,key,in);verify(ledger).execute(argThat(c->c.payload().equals(in)),eq(Map.class),any(),any());}
    @Test void rootManageIsRequiredBeforeLedgerEvenForReplay(){doThrow(failure(404,"RESOURCE_NOT_FOUND")).when(authority).mandate(eq(auth),eq(enterprise),eq(school),eq("SCREENING_MANAGE"));assertThrows(OperationFailure.class,()->service.save(auth,key,save(2)));verifyNoInteractions(ledger);verify(plans,never()).create(any(),anyString(),any());}
    @Test void fifteenMinuteGapRejectedBeforeWriter(){var in=save(2);var p=in.plan();var invalid=new ScreeningInputs.Plan(COOP,p.method(),p.opensAt(),p.closesAt(),p.templateId(),p.rubric(),p.activityClosesAt(),p.activityClosesAt().plusSeconds(900),p.progressionMode());assertThrows(OperationFailure.class,()->service.save(auth,key,new Save(invalid,in.rounds())));verifyNoInteractions(ledger);}
    @Test void mismatchedTemplateDurationRejectedBeforeWriter(){var in=save(2);var r=in.rounds().getFirst();var first=new RoundDraft(1,r.title(),r.objective(),r.method(),30,r.templateId(),r.criteria());assertThrows(OperationFailure.class,()->service.save(auth,key,new Save(in.plan(),List.of(first,in.rounds().getLast()))));verifyNoInteractions(ledger);}
    @Test void outerLedgerReplayDoesNotRepeatCanonicalMutation(){var count=new AtomicInteger();var saved=new AtomicReference<Object>();doAnswer(i->{count.incrementAndGet();if(saved.get()==null)saved.set(((Supplier<?>)i.getArgument(2)).get());return saved.get();}).when(ledger).execute(any(OperationLedger.Command.class),eq(Map.class),any(),any());var in=save(2);assertEquals(service.save(auth,key,in),service.save(auth,key,in));verify(plans,times(1)).create(any(),anyString(),any());verify(plans,times(1)).addRound(any(),anyString(),anyString(),any());assertEquals(2,count.get());}
    @Test void rollbackBoundaryCoversFailureInLaterCanonicalRound(){var rolledBack=new AtomicBoolean();var manager=new org.springframework.transaction.support.AbstractPlatformTransactionManager(){protected Object doGetTransaction(){return new Object();}protected void doBegin(Object t,org.springframework.transaction.TransactionDefinition d){}protected void doCommit(org.springframework.transaction.support.DefaultTransactionStatus s){}protected void doRollback(org.springframework.transaction.support.DefaultTransactionStatus s){rolledBack.set(true);}};var f=new org.springframework.aop.framework.ProxyFactory(service);f.setProxyTargetClass(true);f.addAdvice(new org.springframework.transaction.interceptor.TransactionInterceptor(manager,new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()));doThrow(failure(409,"VERSION_CONFLICT")).when(plans).addRound(eq(auth),anyString(),anyString(),any());assertThrows(OperationFailure.class,()->((ScreeningAiSave)f.getProxy()).save(auth,key,save(2)));assertTrue(rolledBack.get());}
    @Test void derivedOperationKeysAreStableDistinctValidUuids(){var set=new HashSet<String>();for(int i=0;i<5;i++){assertEquals(ScreeningAiSave.child(key,i),ScreeningAiSave.child(key,i));assertTrue(set.add(UUID.fromString(ScreeningAiSave.child(key,i)).toString()));}}
}
