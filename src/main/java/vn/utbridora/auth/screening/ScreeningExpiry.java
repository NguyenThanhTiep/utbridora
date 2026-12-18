package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import static vn.utbridora.auth.meetings.MeetingData.*;
@Component @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningExpiry {
    private final ScreeningStore s;private final AuthorizationPolicy core;private final TransactionTemplate tx;private final boolean enabled;private String after="";
    public ScreeningExpiry(ScreeningStore s,AuthorizationPolicy core,PlatformTransactionManager manager,@Value("${app.screening.worker-enabled:false}")boolean enabled){this.s=s;this.core=core;tx=new TransactionTemplate(manager);this.enabled=enabled;}
    @Scheduled(fixedDelayString="${app.screening.worker-delay-ms:3000}")public void tick(){if(enabled)expire();}
    public synchronized void expire(){var ids=s.jdbc.queryForList("SELECT id FROM screening_cases WHERE id>? AND state NOT IN ('DECLINED','EXPIRED','WITHDRAWN','CANCELLED') ORDER BY id LIMIT 100",String.class,after);after=ids.size()<100?"":ids.getLast();for(String id:ids)tx.executeWithoutResult(status->{var c=s.screenCase(id);if(s.jdbc.queryForObject("SELECT COUNT(*) FROM proposal_items WHERE id=? AND state IN ('ENTERPRISE_ACCEPTED','PLACED')",Integer.class,c.get("proposal_item_id"))>0)return;var p=s.plan(str(c,"plan_id"));boolean expired;try{var subject=core.currentSubject(str(c,"student_user_id")).orElseThrow();expired=!core.isSelf(subject,str(c,"student_user_id"))||!core.holdOrganization(subject,str(p,"school_org_id"),vn.utbridora.auth.user.Role.STUDENT,"student:consent:self:manage");if(!expired)try{s.live(subject,p,c);}catch(vn.utbridora.auth.operations.OperationFailure denied){if(!Set.of("SCREENING_PREVIOUS_ROUND_REQUIRED","SCREENING_PLAN_ACCEPTANCE_REQUIRED").contains(denied.code))expired=true;}}catch(NoSuchElementException missing){expired=true;}for(var a:s.jdbc.queryForList("SELECT * FROM screening_attempts WHERE screening_case_id=? FOR UPDATE",id)){Instant due=a.get("state").equals("IN_PROGRESS")?time(a,"submit_by"):Set.of("REVISION_REQUIRED","SUPPLEMENT_IN_PROGRESS").contains(a.get("state"))?time(a,"supplement_due_at"):null;if(due!=null&&!Instant.now().isBefore(due))expired=true;}if(expired){boolean timed=!Instant.now().isBefore(time(c,"latest_allowed_at"));for(var a:s.jdbc.queryForList("SELECT * FROM screening_attempts WHERE screening_case_id=?",id)){Instant due=a.get("state").equals("IN_PROGRESS")?time(a,"submit_by"):Set.of("REVISION_REQUIRED","SUPPLEMENT_IN_PROGRESS").contains(a.get("state"))?time(a,"supplement_due_at"):null;if(due!=null&&!Instant.now().isBefore(due))timed=true;}String next=timed?"EXPIRED":"CANCELLED";s.transition(null,c,next,next,timed?"DEADLINE_ENDED":"ACCESS_REVOKED",null);s.jdbc.update("UPDATE screening_attempts SET state=?,version=version+1 WHERE screening_case_id=? AND state IN ('IN_PROGRESS','REVISION_REQUIRED','SUPPLEMENT_IN_PROGRESS')",next,id);}});}
}
