package vn.utbridora.auth.modules.internship.ai;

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
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.ai.G2bMysqlFixture;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.application.WorkspaceService;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Real MySQL ledger, row contention and rollback. Authority/source adapters are synthetic, not live grants. */
class TaskBatchMysqlProof {
    static JdbcTemplate jdbc;
    final UUID actor=UUID.randomUUID(),group=UUID.randomUUID(),cohort=UUID.randomUUID(),caseId=UUID.randomUUID(),school=UUID.randomUUID(),enterprise=UUID.randomUUID(),term=UUID.randomUUID();
    final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);
    final WorkspaceService workspace=mock(WorkspaceService.class);
    final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    final JdbcWorkspaceSession session=mock(JdbcWorkspaceSession.class);
    final AtomicInteger effects=new AtomicInteger();
    final AtomicBoolean failSecond=new AtomicBoolean();
    final AtomicReference<CountDownLatch> entered=new AtomicReference<>(),release=new AtomicReference<>();
    TestingAuthenticationToken auth;TransactionTemplate tx;WorkspaceRuntime runtime;
    @BeforeAll static void schema() {
        jdbc=G2bMysqlFixture.connect();
        // Reuse the F02 fixture tables, without touching any pre-existing row.
        WeeklyDraftMysqlProof.schema();
        jdbc.execute("CREATE TABLE IF NOT EXISTS users(id VARCHAR(36) PRIMARY KEY)");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='operation_records'",Integer.class)==0)
            new ResourceDatabasePopulator(new ClassPathResource("db/migration/base/V8__common_operation_records.sql")).execute(jdbc.getDataSource());
    }
    @BeforeEach void prepare() {
        jdbc.update("INSERT INTO users VALUES (?)",actor.toString());
        auth=new TestingAuthenticationToken(new AppPrincipal(actor.toString(),"mentor@synthetic.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
        tx=new TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
        var scope=new WorkspaceScope(enterprise,school,term);
        when(authority.selected(auth)).thenReturn(new WorkspaceAuthority.Assignment(UUID.randomUUID().toString(),"MENTOR",actor.toString(),new WorkspaceAuthority.Scope(school.toString(),enterprise.toString(),term.toString(),group.toString(),null),true,Instant.EPOCH,null,1,null,null));
        when(core.holdOrganization(eq(auth),anyString(),eq(Role.ENTERPRISE),eq("internship:enterprise:task_write"))).thenReturn(true);
        when(core.hasOrganization(eq(auth),anyString(),eq(Role.ENTERPRISE),eq("internship:enterprise:task_write"))).thenReturn(true);
        when(session.group(group)).thenReturn(new InternshipGroup(group,cohort,"GROUP",List.of(caseId),List.of(actor),1));
        when(session.cohort(cohort)).thenReturn(new Cohort(cohort,scope,"COHORT","Synthetic cohort",1));
        when(workspace.createTask(eq(auth),any())).thenAnswer(call->{
            CreateTask input=call.getArgument(1);int count=effects.incrementAndGet();UUID task=UUID.randomUUID(),assignment=UUID.randomUUID();
            jdbc.update("INSERT INTO internship_tasks(id,group_id,title,description,due_at,priority,late_allowed,version) VALUES (?,?,?,?,?,?,?,1)",task.toString(),group.toString(),input.title(),input.description(),LocalDateTime.ofInstant(input.dueAt(),ZoneOffset.UTC),input.priority().name(),input.lateAllowed());
            jdbc.update("INSERT INTO internship_task_assignments(id,task_id,case_id,student_user_id,state,version) VALUES (?,?,?,?,'NEW',1)",assignment.toString(),task.toString(),caseId.toString(),actor.toString());
            jdbc.update("INSERT INTO audit_logs(id,resource_id,resource_type,action,result,created_at,metadata_json) VALUES (?,?,'task_assignment','TASK_ASSIGNED','SUCCESS',UTC_TIMESTAMP(6),'{}')",UUID.randomUUID().toString(),assignment.toString());
            if(count==1&&entered.get()!=null){entered.get().countDown();if(!release.get().await(12,TimeUnit.SECONDS))throw new IllegalStateException("Proof latch timed out");}
            if(count==2&&failSecond.get())throw new IllegalStateException("Synthetic second task/audit failure");
            return new TaskDto(task,group,input.title(),input.description(),input.dueAt(),input.priority(),input.lateAllowed(),1L,List.of(new AssignmentDto(assignment,caseId,actor,AssignmentState.NEW,1L,null)));
        });
        runtime=new WorkspaceRuntime(jdbc,session,workspace,authority,null,null,core,null,new OperationLedger(jdbc),null,null,null);
    }
    CreateTask task(String title){return new CreateTask(group,title,"Synthetic requirements",Instant.parse("2026-12-25T10:00:00Z"),TaskPriority.NORMAL,List.of(caseId),true);}
    WorkspaceRuntime.TaskBatch run(String key,List<CreateTask> tasks){return tx.execute(status->runtime.createTaskBatch(auth,key,group,tasks));}
    void counts(int tasks,int ledger) {
        assertEquals(tasks,jdbc.queryForObject("SELECT COUNT(*) FROM internship_tasks WHERE group_id=?",Integer.class,group.toString()));
        assertEquals(tasks,jdbc.queryForObject("SELECT COUNT(*) FROM internship_task_assignments WHERE case_id=?",Integer.class,caseId.toString()));
        assertEquals(tasks,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs l JOIN internship_task_assignments a ON a.id=l.resource_id WHERE a.case_id=?",Integer.class,caseId.toString()));
        assertEquals(ledger,jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE actor_id=?",Integer.class,actor.toString()));
    }
    @Test void lostResponseAfterCommitReplaysExactlyOneBatch() {
        String key=UUID.randomUUID().toString();var input=List.of(task("One"),task("Two"));var committed=run(key,input);
        // Caller loses the response after the transaction has committed; its next delivery reconciles the receipt.
        assertEquals(committed,run(key,input));assertEquals(2,effects.get());counts(2,3);
        System.out.println("G2B_F04_MYSQL lostResponseReplay=PASS tasks=2 assignments=2 audits=2 batchReceipts=1");
    }
    @Test void concurrentDoubleDeliveryCreatesOneSet() throws Exception {
        String key=UUID.randomUUID().toString();var input=List.of(task("One"),task("Two"));entered.set(new CountDownLatch(1));release.set(new CountDownLatch(1));
        try(var pool=Executors.newFixedThreadPool(2)) {
            var a=pool.submit(()->run(key,input));assertTrue(entered.get().await(8,TimeUnit.SECONDS));var attempting=new CountDownLatch(1);
            var b=pool.submit(()->{attempting.countDown();return run(key,input);});assertTrue(attempting.await(5,TimeUnit.SECONDS));
            assertThrows(TimeoutException.class,()->b.get(150,TimeUnit.MILLISECONDS));assertEquals(1,effects.get());
            release.get().countDown();assertEquals(a.get(15,TimeUnit.SECONDS),b.get(15,TimeUnit.SECONDS));assertEquals(2,effects.get());counts(2,3);
        }finally{release.get().countDown();}
    }
    @Test void lockWaitTimeoutDoesNotAuthorizeAnotherOperationOrDuplicateASet() throws Exception {
        String key=UUID.randomUUID().toString();var input=List.of(task("One"),task("Two"));entered.set(new CountDownLatch(1));release.set(new CountDownLatch(1));
        try(var pool=Executors.newFixedThreadPool(2)) {
            var first=pool.submit(()->run(key,input));assertTrue(entered.get().await(8,TimeUnit.SECONDS));
            var waiter=pool.submit(()->assertThrows(OperationFailure.class,()->run(key,input)));
            assertEquals("REQUEST_IN_PROGRESS",waiter.get(9,TimeUnit.SECONDS).code);assertEquals(1,effects.get());release.get().countDown();
            assertEquals(first.get(10,TimeUnit.SECONDS),run(key,input));counts(2,3);
        }finally{release.get().countDown();}
    }
    @Test void changedWholeBatchCannotReuseAKeyEvenForAnUnchangedPrefix() {
        String key=UUID.randomUUID().toString();run(key,List.of(task("One")));
        assertEquals("IDEMPOTENCY_KEY_REUSED",assertThrows(OperationFailure.class,()->run(key,List.of(task("One"),task("Two")))).code);
        assertEquals("IDEMPOTENCY_KEY_REUSED",assertThrows(OperationFailure.class,()->run(key,List.of(task("Changed")))).code);counts(1,2);
    }
    @Test void shortenedBatchCannotReuseAKey() {
        String key=UUID.randomUUID().toString();run(key,List.of(task("One"),task("Two")));
        assertEquals("IDEMPOTENCY_KEY_REUSED",assertThrows(OperationFailure.class,()->run(key,List.of(task("One")))).code);counts(2,3);
    }
    @Test void secondWriteFailureRollsBackAllThenTheSameAttemptCanSucceed() {
        String key=UUID.randomUUID().toString();var input=List.of(task("One"),task("Two"));failSecond.set(true);
        assertThrows(IllegalStateException.class,()->run(key,input));counts(0,0);failSecond.set(false);assertEquals(2,run(key,input).tasks().size());counts(2,3);
    }
    @Test void revokedMentorCannotReadACachedReceiptOrWriteAgain() {
        String key=UUID.randomUUID().toString();var input=List.of(task("One"));run(key,input);
        doThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED)).when(authority).requireMentor(eq(auth),any(),eq(group),eq(caseId));
        assertThrows(WorkspaceRuleException.class,()->run(key,input));counts(1,2);assertEquals(1,effects.get());
    }
    @Test void aNewConfirmedOperationHasANewKey() {
        var input=List.of(task("One"));assertNotEquals(run(UUID.randomUUID().toString(),input),run(UUID.randomUUID().toString(),input));counts(2,4);
    }
    @Test void expiredReceiptNeverRepeatsBusinessWrites() {
        String key=UUID.randomUUID().toString();var input=List.of(task("One"));run(key,input);
        jdbc.update("UPDATE operation_records SET response_expires_at=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE actor_id=? AND operation_code='T3_TASK_BATCH_CREATE'",actor.toString());
        assertEquals("IDEMPOTENCY_RESPONSE_EXPIRED",assertThrows(OperationFailure.class,()->run(key,input)).code);counts(1,2);
    }
}
