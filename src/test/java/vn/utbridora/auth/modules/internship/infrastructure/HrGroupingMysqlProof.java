package vn.utbridora.auth.modules.internship.infrastructure;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.junit.jupiter.api.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.*;
import vn.utbridora.auth.modules.internship.application.WorkspaceService;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
/** Native MySQL subset: actual Runtime, JdbcWorkspaceSession, CaseRuntime and OperationLedger.
 * Authority/placement/audit/conversation ports are synthetic. Not full Flyway/authentication proof. */
class HrGroupingMysqlProof {
    static JdbcTemplate jdbc;TransactionTemplate tx;WorkspaceRuntime runtime;TestingAuthenticationToken auth;
    final UUID actor=UUID.randomUUID(),enterprise=UUID.randomUUID(),school=UUID.randomUUID(),term=UUID.randomUUID(),cohort=UUID.randomUUID();
    final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);final PlacementReadPort placements=mock(PlacementReadPort.class);
    final AtomicInteger auditCalls=new AtomicInteger();final AtomicBoolean failMidway=new AtomicBoolean();
    final AtomicReference<CountDownLatch> entered=new AtomicReference<>(),release=new AtomicReference<>();
    final List<UUID> selected=new ArrayList<>();
    @BeforeAll static void schema(){jdbc=G4aMysqlFixture.connect();new ResourceDatabasePopulator(new ClassPathResource("hr-grouping-proof.sql")).execute(jdbc.getDataSource());if(jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='operation_records'",Integer.class)==0)new ResourceDatabasePopulator(new ClassPathResource("db/migration/base/V8__common_operation_records.sql")).execute(jdbc.getDataSource());}
    @BeforeEach void setup(){
        jdbc.update("INSERT INTO users VALUES (?)",actor.toString());jdbc.update("INSERT INTO internship_cohorts VALUES (?,?,?,?,?,?,1)",cohort.toString(),enterprise.toString(),school.toString(),term.toString(),"SYN-"+cohort,"Synthetic G4A");
        for(int i=0;i<20;i++){
            UUID c=UUID.randomUUID(),p=UUID.randomUUID(),student=UUID.randomUUID();selected.add(c);
            jdbc.update("INSERT INTO internship_cases VALUES (?,?,?,?,?,?,?,1)",c.toString(),p.toString(),student.toString(),school.toString(),enterprise.toString(),term.toString(),"WAITING_START");jdbc.update("INSERT INTO internship_cohort_cases VALUES (?,?,NULL)",c.toString(),cohort.toString());
            when(placements.readCurrentForGuard(p.toString())).thenReturn(Optional.of(new PlacementReadPort.PlacementView(p.toString(),student.toString(),school.toString(),enterprise.toString(),term.toString(),null,null,null,"ACTIVE",1,Instant.now().minusSeconds(10),LocalDate.of(2027,2,1),LocalDate.of(2027,4,25),Instant.now().minusSeconds(20),null,null,"synthetic")));
        }
        selected.sort(Comparator.naturalOrder());
        auth=new TestingAuthenticationToken(new AppPrincipal(actor.toString(),"hr@synthetic.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
        when(authority.selected(auth)).thenReturn(new WorkspaceAuthority.Assignment(UUID.randomUUID().toString(),"HR",actor.toString(),new WorkspaceAuthority.Scope(school.toString(),enterprise.toString(),term.toString(),null,null),true,Instant.EPOCH,Instant.now().plusSeconds(3600),1,null,"synthetic"));
        var audit=mock(AuditService.class,invocation->{if(invocation.getMethod().getName().equals("groupMembershipChanged")){
            int count=auditCalls.incrementAndGet();if(count==1&&entered.get()!=null){entered.get().countDown();if(!release.get().await(12,TimeUnit.SECONDS))throw new IllegalStateException("Proof latch timeout");}if(failMidway.get()&&count==7)throw new IllegalStateException("Synthetic seventh membership failure");
        }return RETURNS_DEFAULTS.answer(invocation);});
        var cases=new CaseRuntime(jdbc,placements);var session=new JdbcWorkspaceSession(jdbc,audit,cases);
        runtime=new WorkspaceRuntime(jdbc,session,mock(WorkspaceService.class),authority,cases,placements,mock(AuthorizationPolicy.class),mock(SchoolDelegationAccess.class),new OperationLedger(jdbc),audit,mock(PlacementIntakeService.class),mock(OperationsAccess.class));
        tx=new TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
    }
    WorkspaceRuntime.GroupingPlan preview(){return tx.execute(status->{SecurityContextHolder.getContext().setAuthentication(auth);try{return runtime.previewSelection(auth,cohort,UUID.randomUUID().toString(),selected,4,1);}finally{SecurityContextHolder.clearContext();}});}
    GroupDto[] confirm(String key,UUID plan,List<GroupName> names){return tx.execute(status->{SecurityContextHolder.getContext().setAuthentication(auth);try{return runtime.confirm(auth,cohort,key,plan,1,names);}finally{SecurityContextHolder.clearContext();}});}
    void counts(int groups,int members,int history){assertEquals(groups,jdbc.queryForObject("SELECT COUNT(*) FROM internship_groups WHERE cohort_id=?",Integer.class,cohort.toString()));assertEquals(members,jdbc.queryForObject("SELECT COUNT(*) FROM internship_cohort_cases WHERE cohort_id=? AND group_id IS NOT NULL",Integer.class,cohort.toString()));assertEquals(history,jdbc.queryForObject("SELECT COUNT(*) FROM internship_group_history WHERE cohort_id=?",Integer.class,cohort.toString()));}
    @Test void previewOnlyWritesReceiptNotBusinessGroups(){var p=preview();counts(0,0,0);assertEquals(4,p.groups().size());assertEquals(20,p.groups().stream().flatMap(g->g.caseIds().stream()).distinct().count());}
    @Test void exactPreviewNamesAndMembersStored(){var p=preview();var result=confirm(UUID.randomUUID().toString(),p.planId(),List.of(new GroupName(1,"Nhóm mô phỏng A")));counts(4,20,20);for(int i=0;i<4;i++)assertEquals(p.groups().get(i).caseIds(),result[i].caseIds());assertEquals("Nhóm mô phỏng A",jdbc.queryForObject("SELECT name FROM internship_groups WHERE id=?",String.class,result[0].groupId().toString()));assertEquals(20,jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases i JOIN internship_cohort_cases b ON b.case_id=i.id WHERE b.cohort_id=? AND i.version=2",Integer.class,cohort.toString()));}
    @Test void lostResponseSameKeyReplaysOneSet(){var p=preview();String key=UUID.randomUUID().toString();var first=confirm(key,p.planId(),List.of());assertArrayEquals(first,confirm(key,p.planId(),List.of()));counts(4,20,20);assertEquals(20,auditCalls.get());}
    @Test void concurrentDoubleDeliveryOneSet()throws Exception{var p=preview();String key=UUID.randomUUID().toString();entered.set(new CountDownLatch(1));release.set(new CountDownLatch(1));try(var executor=Executors.newFixedThreadPool(2)){var first=executor.submit(()->confirm(key,p.planId(),List.of()));assertTrue(entered.get().await(8,TimeUnit.SECONDS));var second=executor.submit(()->confirm(key,p.planId(),List.of()));assertThrows(TimeoutException.class,()->second.get(150,TimeUnit.MILLISECONDS));release.get().countDown();assertArrayEquals(first.get(15,TimeUnit.SECONDS),second.get(15,TimeUnit.SECONDS));counts(4,20,20);assertEquals(20,auditCalls.get());}finally{release.get().countDown();}}
    @Test void midBatchFailureRollsBackGroupsMembershipHistoryVersionsAndReceipt(){var p=preview();String key=UUID.randomUUID().toString();failMidway.set(true);assertThrows(IllegalStateException.class,()->confirm(key,p.planId(),List.of()));counts(0,0,0);assertEquals(20,jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases i JOIN internship_cohort_cases b ON b.case_id=i.id WHERE b.cohort_id=? AND i.version=1",Integer.class,cohort.toString()));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE actor_id=? AND operation_code='T3_GROUP_CONFIRM'",Integer.class,actor.toString()));failMidway.set(false);confirm(key,p.planId(),List.of());counts(4,20,20);}
    @Test void changedBodyCannotReuseCommittedKey(){var p=preview();String key=UUID.randomUUID().toString();confirm(key,p.planId(),List.of());assertEquals("IDEMPOTENCY_KEY_REUSED",assertThrows(OperationFailure.class,()->confirm(key,p.planId(),List.of(new GroupName(1,"Đổi nội dung")))).code);counts(4,20,20);}
    @Test void expiredPreviewCannotWriteGroups(){var p=preview();jdbc.update("UPDATE internship_grouping_plans SET expires_at=? WHERE id=?",LocalDateTime.now(ZoneOffset.UTC).minusSeconds(2),p.planId().toString());assertEquals("GROUPING_PLAN_EXPIRED",assertThrows(OperationFailure.class,()->confirm(UUID.randomUUID().toString(),p.planId(),List.of())).code);counts(0,0,0);}
    @Test void changedCaseVersionRollsBackCreatedGroup(){var p=preview();jdbc.update("UPDATE internship_cases SET version=version+1 WHERE id=?",selected.getFirst().toString());assertThrows(WorkspaceRuleException.class,()->confirm(UUID.randomUUID().toString(),p.planId(),List.of()));counts(0,0,0);}
    @Test void revokedHrBeforeConfirmCannotWrite(){var p=preview();doThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED)).when(authority).requireHr(eq(auth),any(),isNull());assertThrows(WorkspaceRuleException.class,()->confirm(UUID.randomUUID().toString(),p.planId(),List.of()));counts(0,0,0);}
    @Test void staleCohortVersionCannotWrite(){var p=preview();jdbc.update("UPDATE internship_cohorts SET version=2 WHERE id=?",cohort.toString());assertThrows(WorkspaceRuleException.class,()->confirm(UUID.randomUUID().toString(),p.planId(),List.of()));counts(0,0,0);}
}
