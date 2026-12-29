package vn.utbridora.auth.modules.cooperation.application;

import java.sql.*;
import java.util.*;
import java.util.concurrent.*;
import javax.sql.DataSource;
import jakarta.persistence.EntityManagerFactory;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.*;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactoryBean;
import org.springframework.orm.jpa.*;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.*;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

/** Native isolated MySQL locks, actual Hibernate repository and Spring transactions; no live DB or provider. */
class DemandReadLockMysqlIT {
    static final String USER="11111111-1111-4111-8111-111111111111",ORG="22222222-2222-4222-8222-222222222222";
    static HikariDataSource data;
    static final org.testcontainers.containers.MySQLContainer<?> MYSQL = new org.testcontainers.containers.MySQLContainer<>("mysql:8.4")
        .withDatabaseName("lock_fixture").withUsername("root").withPassword(UUID.randomUUID().toString());
    static AnnotationConfigApplicationContext context;
    static DemandService service;static UserRepository users;static PlatformTransactionManager manager;
    static final Authentication actor=UsernamePasswordAuthenticationToken.authenticated(new AppPrincipal(USER,"synthetic-lock@example.test","",0,List.of()),null,List.of());

    @TestConfiguration(proxyBeanMethods=false)
    @EnableTransactionManagement(proxyTargetClass=true)
    static class Config {
        @Bean DataSource dataSource(){return data;}
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource source){
            var bean=new LocalContainerEntityManagerFactoryBean();bean.setDataSource(source);bean.setPackagesToScan("vn.utbridora.auth.user");
            bean.setJpaVendorAdapter(new HibernateJpaVendorAdapter());bean.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto","none","hibernate.show_sql","false","hibernate.dialect","org.hibernate.dialect.MySQLDialect"));return bean;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory factory,DataSource source){var tx=new JpaTransactionManager(factory);tx.setDataSource(source);return tx;}
        @Bean JpaRepositoryFactoryBean<UserRepository,UserAccount,String> userRepository(EntityManagerFactory factory){
            var bean=new JpaRepositoryFactoryBean<UserRepository,UserAccount,String>(UserRepository.class);bean.setEntityManager(SharedEntityManagerCreator.createSharedEntityManager(factory));return bean;
        }
        @Bean DemandService demandService(UserRepository repository){
            var policy=mock(AuthorizationPolicy.class);when(policy.hasOrganization(any(),eq(ORG),eq(Role.ENTERPRISE),eq("cooperation:enterprise:create"))).thenReturn(true);
            return new DemandService(mock(DemandRepository.class),mock(DemandReferencePort.class),policy,repository,mock(AuditService.class),mock(OperationLedger.class),mock(SchoolDelegationAccess.class),true);
        }
    }
    @BeforeAll static void start()throws Exception{
        MYSQL.start();
        // Only use the address and credential of the container created by this fixture.
        data=new HikariDataSource();data.setJdbcUrl(MYSQL.getJdbcUrl());data.setUsername(MYSQL.getUsername());data.setPassword(MYSQL.getPassword());data.setMaximumPoolSize(4);data.setMinimumIdle(0);data.setConnectionTimeout(3000);data.setConnectionInitSql("SET SESSION innodb_lock_wait_timeout=5");data.setPoolName("isolated-read-lock-test");
        try(var connection=data.getConnection();var sql=connection.createStatement()){
            try(var r=sql.executeQuery("SELECT DATABASE()")){assertTrue(r.next());assertEquals("lock_fixture",r.getString(1));}
            sql.execute("CREATE TABLE IF NOT EXISTS users(id VARCHAR(36) PRIMARY KEY,email VARCHAR(254) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,display_name VARCHAR(255) NOT NULL,status VARCHAR(32) NOT NULL,security_version BIGINT NOT NULL,failed_attempts INT NOT NULL,locked_until DATETIME(6),created_at DATETIME(6) NOT NULL,updated_at DATETIME(6) NOT NULL) ENGINE=InnoDB");
        }
        context=new AnnotationConfigApplicationContext(Config.class);service=context.getBean(DemandService.class);users=context.getBean(UserRepository.class);manager=context.getBean(PlatformTransactionManager.class);
    }
    @AfterAll static void stop(){if(context!=null)context.close();if(data!=null)data.close();MYSQL.stop();}
    @BeforeEach void seed()throws Exception{
        try(var c=data.getConnection();var s=c.prepareStatement("INSERT INTO users VALUES(?,'synthetic-lock@example.test','not-a-credential','Synthetic lock fixture','ACTIVE',0,0,NULL,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE status='ACTIVE',security_version=0")){s.setString(1,USER);s.executeUpdate();}
        service.checkWorkspaceAccess(actor,ORG); // Warm repository/query compilation before timing lock behavior.
    }
    static void shared(Connection c)throws Exception{try(var q=c.prepareStatement("SELECT id FROM users WHERE id=? FOR SHARE")){q.setString(1,USER);try(var rows=q.executeQuery()){assertTrue(rows.next());}}}
    static int queuedExclusive()throws Exception{
        try(var c=data.getConnection();var q=c.createStatement();var rows=q.executeQuery("SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='lock_fixture' AND OBJECT_NAME='users' AND LOCK_STATUS='WAITING' AND LOCK_MODE LIKE 'X%'")){rows.next();return rows.getInt(1);}
    }
    @Test void referenceReadsDoNotQueueExclusiveActorLockAndBlockNestedProjection()throws Exception{
        var pool=Executors.newFixedThreadPool(2);boolean nestedCompleted=false;
        try(var outer=data.getConnection()){
            outer.setAutoCommit(false);shared(outer);
            var reference=pool.submit(()->service.checkWorkspaceAccess(actor,ORG));
            long until=System.nanoTime()+TimeUnit.SECONDS.toNanos(2);
            while(!reference.isDone()&&queuedExclusive()==0&&System.nanoTime()<until)Thread.sleep(10);
            var nested=pool.submit(()->{try(var c=data.getConnection()){c.setAutoCommit(false);shared(c);c.rollback();}return true;});
            try{nestedCompleted=nested.get(1500,TimeUnit.MILLISECONDS);}catch(TimeoutException blocked){nestedCompleted=false;}
            finally{outer.rollback();}
            reference.get(5,TimeUnit.SECONDS);nested.get(5,TimeUnit.SECONDS);
        }finally{pool.shutdownNow();assertTrue(pool.awaitTermination(5,TimeUnit.SECONDS));}
        assertTrue(nestedCompleted,"Read-only references must not queue an actor write lock behind the outer projection read");
    }
    @Test void sharedAuthorizationStillHoldsSecurityRevocationUntilCommitAndRejectsNextRead()throws Exception{
        var pool=Executors.newFixedThreadPool(2);var held=new CountDownLatch(1);var release=new CountDownLatch(1);
        try{
            var reader=pool.submit(()->new TransactionTemplate(manager).execute(status->{service.checkWorkspaceAccess(actor,ORG);held.countDown();try{if(!release.await(5,TimeUnit.SECONDS))throw new IllegalStateException("release timeout");}catch(InterruptedException e){Thread.currentThread().interrupt();throw new IllegalStateException(e);}return true;}));
            assertTrue(held.await(3,TimeUnit.SECONDS));
            var revoke=pool.submit(()->{try(var c=data.getConnection();var s=c.prepareStatement("UPDATE users SET security_version=security_version+1 WHERE id=?")){s.setString(1,USER);return s.executeUpdate();}});
            Thread.sleep(150);assertFalse(revoke.isDone(),"Revocation must wait for the guarded read transaction");release.countDown();assertTrue(reader.get(3,TimeUnit.SECONDS));assertEquals(1,revoke.get(3,TimeUnit.SECONDS));
            assertEquals(401,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(actor,ORG)).status());
        }finally{release.countDown();pool.shutdownNow();assertTrue(pool.awaitTermination(5,TimeUnit.SECONDS));}
    }
    @Test void commandAccountLockRemainsExclusive()throws Exception{
        var pool=Executors.newSingleThreadExecutor();
        try(var outer=data.getConnection()){
            outer.setAutoCommit(false);shared(outer);
            var writer=pool.submit(()->new TransactionTemplate(manager).execute(status->users.findByIdForUpdate(USER).isPresent()));
            long until=System.nanoTime()+TimeUnit.SECONDS.toNanos(2);while(!writer.isDone()&&queuedExclusive()==0&&System.nanoTime()<until)Thread.sleep(10);
            assertFalse(writer.isDone());assertTrue(queuedExclusive()>0);outer.rollback();assertTrue(writer.get(3,TimeUnit.SECONDS));
        }finally{pool.shutdownNow();assertTrue(pool.awaitTermination(5,TimeUnit.SECONDS));}
    }
}
