package vn.utbridora.auth.modules.cooperation.application;

import java.sql.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.beans.factory.ObjectProvider;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.cooperation.integration.JdbcProfileShareRead;
import vn.utbridora.auth.modules.internship.infrastructure.PlacementCandidateIdentity;
import vn.utbridora.auth.modules.student.application.*;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.UserRepository;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

/** Actual Spring projection proxies and MySQL actor locks; entirely synthetic isolated database. */
class ProfileReadTransactionMysqlTest {
 static AnnotationConfigApplicationContext context;
 static JdbcTemplate jdbc;static TransactionTemplate tx;static ProfileAccessPort access;static PlacementCandidateIdentity identity;static JdbcProfileShareRead shares;static UserRepository users;static Long expectedConnection;
 static final String USER=DemandReadLockMysqlTest.USER,ORG=DemandReadLockMysqlTest.ORG,STUDENT="33333333-3333-4333-8333-333333333333",TERM="44444444-4444-4444-8444-444444444444",SHARE="55555555-5555-4555-8555-555555555555";
 @Configuration(proxyBeanMethods=false)
 @Import(DemandReadLockMysqlTest.Config.class)
 static class Config {
  @Bean JdbcTemplate jdbc(){return new JdbcTemplate(DemandReadLockMysqlTest.data);}
  @Bean ProfileAccessPort profileAccess(){return mock(ProfileAccessPort.class);}
  @Bean StudentProfileProjectionService projections(JdbcTemplate jdbc,ProfileAccessPort access){return new StudentProfileProjectionService(mock(StudentProfileRepository.class),jdbc,access,mock(AuditService.class),mock(ObjectProvider.class),mock(StudentAcademicIdentity.class));}
  @Bean PlacementCandidateIdentity identity(StudentProfileProjectionService profiles){return new PlacementCandidateIdentity(profiles);}
  @Bean JdbcProfileShareRead shares(JdbcTemplate jdbc){return new JdbcProfileShareRead(jdbc);}
 }
 @BeforeAll static void start()throws Exception{
  DemandReadLockMysqlTest.start();context=new AnnotationConfigApplicationContext(Config.class);jdbc=context.getBean(JdbcTemplate.class);tx=new TransactionTemplate(context.getBean(PlatformTransactionManager.class));access=context.getBean(ProfileAccessPort.class);identity=context.getBean(PlacementCandidateIdentity.class);shares=context.getBean(JdbcProfileShareRead.class);users=context.getBean(UserRepository.class);
  jdbc.execute("CREATE TABLE IF NOT EXISTS read_lock_probe(id INT PRIMARY KEY) ENGINE=InnoDB");jdbc.execute("CREATE TABLE IF NOT EXISTS profile_shares(id VARCHAR(36) PRIMARY KEY,data_json LONGTEXT NOT NULL) ENGINE=InnoDB");
 }
 @AfterAll static void stop(){if(context!=null)context.close();DemandReadLockMysqlTest.stop();}
 @BeforeEach void seed()throws Exception{new DemandReadLockMysqlTest().seed();jdbc.update("DELETE FROM read_lock_probe");jdbc.update("DELETE FROM profile_shares");reset(access);expectedConnection=null;}
 static void actorShared(){assertEquals(USER,jdbc.queryForObject("SELECT id FROM users WHERE id=? FOR SHARE",String.class,USER));}
 static OperationFailure denied(){return assertThrows(OperationFailure.class,()->identity.read(DemandReadLockMysqlTest.actor,ORG,STUDENT,TERM,SHARE));}
 void denyWithRealProjection(){when(access.decide(any(),any())).thenAnswer(invocation->{if(expectedConnection!=null)assertEquals(expectedConnection,jdbc.queryForObject("SELECT CONNECTION_ID()",Long.class),"Projection must share outer transaction connection");actorShared();return new ProfileAccessPort.Decision(false,List.of(),null,null,null,0L,"DENIED");});}
 @Test void identityUsesSameConnectionEvenWhenAnActualLoginWriterIsQueued()throws Exception{
  denyWithRealProjection();var executor=Executors.newSingleThreadExecutor();var waiting=new java.util.concurrent.atomic.AtomicReference<Future<Boolean>>();boolean[] completed={false};
  try{
   tx.execute(status->{actorShared();long connection=jdbc.queryForObject("SELECT CONNECTION_ID()",Long.class);expectedConnection=connection;
    waiting.set(executor.submit(()->tx.execute(writer->{users.findByIdForUpdate(USER).orElseThrow();return true;})));
    try{long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(2);while(DemandReadLockMysqlTest.queuedExclusive()==0&&System.nanoTime()<end)Thread.sleep(10);assertTrue(DemandReadLockMysqlTest.queuedExclusive()>0);
     assertEquals(403,denied().status);assertEquals(connection,jdbc.queryForObject("SELECT CONNECTION_ID()",Long.class));jdbc.update("INSERT INTO read_lock_probe VALUES(1)");completed[0]=true;
    }catch(Exception e){throw new IllegalStateException("Projection must share outer transaction connection",e);}return null;});
   assertTrue(completed[0],"Projection must share outer transaction connection");assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM read_lock_probe",Integer.class));assertTrue(waiting.get().get(5,TimeUnit.SECONDS));
  }finally{executor.shutdownNow();executor.awaitTermination(6,TimeUnit.SECONDS);}
 }
 @Test void expectedAccessDeniedDoesNotMarkListRollbackOnly(){denyWithRealProjection();assertDoesNotThrow(()->tx.execute(s->{assertEquals(403,denied().status);jdbc.update("INSERT INTO read_lock_probe VALUES(2)");return null;}));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM read_lock_probe",Integer.class));}
 @Test void missingShareIsHiddenWithoutPoisoningCallerTransaction(){when(access.decide(any(),any())).thenAnswer(i->{shares.readCurrent(i.getArgument(0),SHARE);throw new AssertionError("Missing synthetic share was accepted");});assertDoesNotThrow(()->tx.execute(s->{assertEquals(404,denied().status);jdbc.update("INSERT INTO read_lock_probe VALUES(3)");return null;}));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM read_lock_probe",Integer.class));}
 @Test void unexpectedInfrastructureFailureStillRollsBackCaller(){when(access.decide(any(),any())).thenThrow(new IllegalStateException("synthetic infrastructure failure"));assertThrows(UnexpectedRollbackException.class,()->tx.execute(s->{try{identity.read(DemandReadLockMysqlTest.actor,ORG,STUDENT,TERM,SHARE);}catch(IllegalStateException expected){}jdbc.update("INSERT INTO read_lock_probe VALUES(4)");return null;}));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM read_lock_probe",Integer.class));}
}
