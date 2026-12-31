package vn.utbridora.auth.dataflow;

import org.springframework.context.annotation.*;import org.springframework.core.env.MapPropertySource;import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.orm.jpa.*;import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;import org.springframework.orm.jpa.support.PersistenceAnnotationBeanPostProcessor;import org.springframework.transaction.annotation.EnableTransactionManagement;import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.authentication.*;import org.springframework.security.authentication.dao.DaoAuthenticationProvider;import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;import org.springframework.session.web.http.SessionRepositoryFilter;
import vn.utbridora.auth.authorization.*;import vn.utbridora.auth.user.*;import vn.utbridora.auth.organization.*;import vn.utbridora.auth.security.AppUserDetailsService;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;import vn.utbridora.auth.modules.cooperation.integration.JdbcPlacementRead;import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime;
import vn.utbridora.dataflow.persistence.G4FinalTestTarget;
import javax.sql.DataSource;import jakarta.persistence.EntityManagerFactory;import java.util.*;

/** Real restricted native graph: no application scan, jobs, bootstrap users, mail, AI or native HTTP server. */
public final class G4FinalNativeContext implements AutoCloseable {
    public final AnnotationConfigApplicationContext application;public final JdbcTemplate setup;public final JdbcTemplate observer;
    public G4FinalNativeContext(Map<String,Object> publisherSettings)throws Exception{
        var target=G4FinalTestTarget.environment(G4FinalTestTarget.Role.NATIVE);setup=new JdbcTemplate(target.source("g4_native_migrator",System.getenv("DF_G4_FINAL_NATIVE_MIGRATOR_PASSWORD")));observer=new JdbcTemplate(target.source("g4_native_observer",System.getenv("DF_G4_FINAL_NATIVE_OBSERVER_PASSWORD")));
        application=new AnnotationConfigApplicationContext();application.getEnvironment().getPropertySources().addFirst(new MapPropertySource("g4-final-native-explicit",new LinkedHashMap<>(publisherSettings)));application.registerBean(DataSource.class,()->target.source("g4_native_app",System.getenv("DF_G4_FINAL_NATIVE_APP_PASSWORD")));application.register(Graph.class);if(!publisherSettings.isEmpty())application.register(DataflowG4PublisherConfiguration.class);try{application.refresh();}catch(RuntimeException failure){application.close();throw failure;}
    }
    public <T>T bean(Class<T> type){return application.getBean(type);}
    @Override public void close(){application.close();}
    @Configuration(proxyBeanMethods=false) @EnableTransactionManagement(proxyTargetClass=true)
    @EnableJpaRepositories(basePackageClasses={UserRepository.class,OrganizationRepository.class,MembershipRepository.class})
    static class Graph {
        @Bean JdbcTemplate jdbcTemplate(DataSource ds){return new JdbcTemplate(ds);}
        @Bean static PersistenceAnnotationBeanPostProcessor persistenceAnnotations(){return new PersistenceAnnotationBeanPostProcessor();}
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds){var factory=new LocalContainerEntityManagerFactoryBean();factory.setDataSource(ds);factory.setPackagesToScan("vn.utbridora.auth.user","vn.utbridora.auth.organization");var vendor=new HibernateJpaVendorAdapter();vendor.setGenerateDdl(false);factory.setJpaVendorAdapter(vendor);factory.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto","none","hibernate.jdbc.time_zone","UTC","hibernate.show_sql","false","hibernate.format_sql","false"));return factory;}
        @Bean JpaTransactionManager transactionManager(EntityManagerFactory factory,DataSource ds){var manager=new JpaTransactionManager(factory);manager.setDataSource(ds);return manager;}
        @Bean EmergencyAuthority emergencyAuthority(JdbcTemplate jdbc){return new EmergencyAuthority(jdbc);}
        @Bean PermissionCatalog permissionCatalog(JdbcTemplate jdbc){return new PermissionCatalog(jdbc);}
        @Bean ProfileVisibilityPort profileVisibility(){return new DenyAllProfileVisibility();}
        @Bean AuthorizationPolicy authorizationPolicy(MembershipRepository memberships,OrganizationRepository organizations,PermissionCatalog catalog,ProfileVisibilityPort profiles,UserRepository users){return new AuthorizationPolicy(memberships,organizations,catalog,profiles,users);}
        @Bean PlacementReadPort placements(JdbcTemplate jdbc){return new JdbcPlacementRead(jdbc);}
        @Bean CaseRuntime cases(JdbcTemplate jdbc,PlacementReadPort placements){return new CaseRuntime(jdbc,placements);}
        @Bean HttpSessionSecurityContextRepository sessionContexts(){return new HttpSessionSecurityContextRepository();}
        @Bean DataflowScopeAdapter scopeAdapter(HttpSessionSecurityContextRepository sessions,UserRepository users,AuthorizationPolicy authority,CaseRuntime cases,PlacementReadPort placements){return new DataflowScopeAdapter(sessions,users,authority,cases,placements);}
        @Bean AppUserDetailsService details(UserRepository users,MembershipRepository memberships){return new AppUserDetailsService(users,memberships);}
        @Bean AuthenticationManager authentication(AppUserDetailsService users){var provider=new DaoAuthenticationProvider(users);provider.setPasswordEncoder(new BCryptPasswordEncoder());return new ProviderManager(provider);}
        @Bean JdbcIndexedSessionRepository sessionRepository(JdbcTemplate jdbc,JpaTransactionManager manager){var repository=new JdbcIndexedSessionRepository(jdbc,new TransactionTemplate(manager));repository.setCleanupCron("-");return repository;}
        @Bean SessionRepositoryFilter<?> sessions(JdbcIndexedSessionRepository repository){return new SessionRepositoryFilter<>(repository);}
    }
}
