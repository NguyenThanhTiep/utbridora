package vn.utbridora.auth.freelance;
import org.springframework.stereotype.Component;import org.springframework.beans.factory.annotation.Value;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;import org.springframework.scheduling.annotation.Scheduled;import org.springframework.transaction.support.TransactionTemplate;import org.springframework.transaction.PlatformTransactionManager;
@Component @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceExpiry {
 final FreelanceStore s;final TransactionTemplate tx;final boolean enabled;
 public FreelanceExpiry(FreelanceStore s,PlatformTransactionManager tm,@Value("${app.freelance.worker-enabled:false}")boolean enabled){this.s=s;tx=new TransactionTemplate(tm);this.enabled=enabled;}
 @Scheduled(fixedDelay=10000)public void tick(){if(enabled)expire();}
 public void expire(){for(String id:s.jdbc.queryForList("SELECT DISTINCT a.project_id FROM freelance_applications a JOIN freelance_offers o ON o.application_id=a.id WHERE o.state='PENDING' AND o.confirm_by<=UTC_TIMESTAMP(6) ORDER BY a.project_id LIMIT 100",String.class))tx.executeWithoutResult(t->s.expire(s.project(id)));}
}
