package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.files.*;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.contracts.ActorContext;
import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@Component @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningAnswerPolicy implements FileResourcePolicy {
    private final ScreeningStore s;public ScreeningAnswerPolicy(ScreeningStore s){this.s=s;}
    public ResourceType resourceType(){return ResourceType.ASSESSMENT_ATTEMPT;}
    public Grant check(ActorContext actor,ResourceRef ref,FilePurpose purpose,Action action,Instant now){if(purpose!=FilePurpose.ASSESSMENT_ANSWER)return Grant.deny();var a=s.attempt(ref.resourceId());var c=s.screenCase(str(a,"screening_case_id"));var p=s.plan(str(c,"plan_id"));boolean own=Objects.equals(c.get("student_user_id"),actor.actorId());
        if(own){s.authority.student(actor.authentication(),p,c);if(action==Action.UPLOAD){s.live(actor.authentication(),p,c);ScreeningStore.state(a,"IN_PROGRESS","SUPPLEMENT_IN_PROGRESS");Instant due=a.get("state").equals("SUPPLEMENT_IN_PROGRESS")?time(a,"supplement_due_at"):time(a,"submit_by");if(!now.isBefore(due)||!"FILES".equals(s.template(str(a,"template_id")).get("answer_mode")))throw failure(409,"ASSESSMENT_CLOSED");}}
        else{if(action==Action.UPLOAD)return Grant.deny();s.authority.require(actor.authentication(),p,"ASSESS");s.live(actor.authentication(),p,c);if(num(a,"latest_submission_version")==0)return Grant.deny();}return Grant.owner(num(a,"version"),str(p,"school_org_id"),true);
    }
    public boolean mayReadFile(ActorContext actor,String file,String uploader,ResourceRef ref,FilePurpose purpose){return actor.actorId().equals(uploader)||s.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submission_files b JOIN screening_submissions f ON f.id=b.submission_id WHERE b.file_id=? AND f.attempt_id=?",Integer.class,file,ref.resourceId())>0;}
}
