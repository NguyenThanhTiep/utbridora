package vn.utbridora.auth.screening;

import java.time.Instant;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.screening.ScreeningStore.*;
import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** One explicit candidate agreement; progression never changes a source stamp or starts an attempt. */
@Service @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningProgression {
    final ScreeningStore s;
    public ScreeningProgression(ScreeningStore s){this.s=s;}

    void invited(Map<String,Object> p,Map<String,Object> c){
        if(s.singleInvitation(p))s.jdbc.update("INSERT INTO screening_plan_enrollments(plan_id,proposal_item_id,invitation_case_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE invitation_case_id=VALUES(invitation_case_id),state='INVITED',accepted_snapshot=NULL,accepted_plan_version=NULL,accepted_at=NULL,version=version+1",p.get("id"),c.get("proposal_item_id"),c.get("id"));
    }
    void accepted(Authentication auth,Map<String,Object> p,Map<String,Object> c,long expectedPlanVersion){
        if(!s.singleInvitation(p))return;
        cas(p,expectedPlanVersion);
        var e=s.enrollment(p,str(c,"proposal_item_id")).orElseThrow(()->failure(409,"SCREENING_PLAN_ACCEPTANCE_REQUIRED"));
        if("STOPPED".equals(e.get("state")))throw failure(409,"SCREENING_PLAN_STOPPED");
        s.jdbc.update("UPDATE screening_plan_enrollments SET state='ACCEPTED',accepted_snapshot=?,accepted_plan_version=?,accepted_at=UTC_TIMESTAMP(6),version=version+1 WHERE plan_id=? AND proposal_item_id=?",s.snapshot(p),num(p,"version"),p.get("id"),c.get("proposal_item_id"));
        s.jdbc.update("INSERT INTO screening_plan_acceptances(id,plan_id,proposal_item_id,screening_case_id,student_user_id,plan_version,snapshot_hash,snapshot_json,accepted_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),p.get("id"),c.get("proposal_item_id"),c.get("id"),actor(auth),num(p,"version"),s.snapshot(p),JSON.writeValueAsString(s.snapshotValue(p)));
        s.event(auth,"CASE",str(c,"id"),"PLAN_ACCEPTED",num(c,"version"),null,s.snapshot(p));
    }
    void stop(Authentication auth,Map<String,Object> p,Map<String,Object> c){
        if(!s.singleInvitation(p))return;
        s.jdbc.update("UPDATE screening_plan_enrollments SET state='STOPPED',version=version+1 WHERE plan_id=? AND proposal_item_id=?",p.get("id"),c.get("proposal_item_id"));
        for(var other:s.jdbc.queryForList("SELECT * FROM screening_cases WHERE plan_id=? AND proposal_item_id=? AND id<>? AND state NOT IN ('RESULT_PUBLISHED','DECLINED','WITHDRAWN','EXPIRED','CANCELLED') ORDER BY round_no FOR UPDATE",p.get("id"),c.get("proposal_item_id"),c.get("id"))){
            s.transition(auth,other,"CANCELLED","PLAN_PARTICIPATION_STOPPED","PARTICIPATION_STOPPED",str(c,"id"));
            s.jdbc.update("UPDATE screening_attempts SET state='CANCELLED',version=version+1 WHERE screening_case_id=? AND state IN ('IN_PROGRESS','REVISION_REQUIRED','SUPPLEMENT_IN_PROGRESS')",other.get("id"));
        }
    }

    @Transactional public Map<String,Object> reconfirm(Authentication auth,String id,String key,ScreeningInputs.PlanAcceptance in){
        var c=s.screenCase(id);var p=s.casePlan(c);s.authority.student(auth,p,c);s.sourceLive(auth,p,c);s.undecided(c);
        return s.command(auth,str(p,"enterprise_org_id"),"SCREENING_PLAN_ACCEPT",key,object("id",id,"input",in),200,()->{
            cas(c,in.expectedVersion());cas(p,in.expectedPlanVersion());state(p,"PUBLISHED");
            if(!s.singleInvitation(p)||!Instant.now().isBefore(time(p,"activity_closes_at")))throw failure(409,"SCREENING_PLAN_CLOSED");
            var enrollment=s.enrollment(p,str(c,"proposal_item_id")).orElseThrow(()->failure(409,"SCREENING_PLAN_ACCEPTANCE_REQUIRED"));
            if(!"ACCEPTED".equals(enrollment.get("state"))||Objects.equals(enrollment.get("accepted_snapshot"),s.snapshot(p)))throw failure(409,"STATE_CONFLICT");
            accepted(auth,p,c,in.expectedPlanVersion());
            // A changed plan is explicitly accepted before the next round can open.
            var next=automatic(auth,p,c);
            return object("id",id,"nextCaseId",next==null?null:next.get("id"));
        });
    }
    @Transactional public Map<String,Object> advance(Authentication auth,String id,String key,ScreeningInputs.Reason in){
        var c=s.screenCase(id);var p=s.casePlan(c);s.authority.require(auth,p,"MANAGE");s.live(auth,p,c);s.undecided(c);
        return s.command(auth,str(p,"enterprise_org_id"),"SCREENING_ROUND_ADVANCE",key,object("id",id,"input",in),201,()->{
            cas(c,in.expectedVersion());if(!s.singleInvitation(p))throw failure(409,"SCREENING_EACH_ROUND_INVITATION_REQUIRED");
            var next=open(auth,p,c,in.decisionRef());return object("id",next.get("id"),"nextCaseId",next.get("id"));
        });
    }
    Map<String,Object> automatic(Authentication auth,Map<String,Object> p,Map<String,Object> c){
        if(!"AUTO".equals(p.get("progression_mode"))||!"READY".equals(status(auth,p,c)))return null;
        return open(auth,p,c,"AUTO_AFTER_PUBLISHED_PASS");
    }
    String status(Authentication auth,Map<String,Object> p,Map<String,Object> c){
        if(!s.singleInvitation(p))return "EACH_ROUND";
        var e=s.enrollment(p,str(c,"proposal_item_id"));
        if(e.isEmpty()||"INVITED".equals(e.get().get("state")))return "AWAITING_ACCEPTANCE";
        if("STOPPED".equals(e.get().get("state")))return "STOPPED";
        if(!Objects.equals(e.get().get("accepted_snapshot"),s.snapshot(p)))return "ACCEPT_CHANGES";
        if(!"PUBLISHED".equals(p.get("state")))return "PLAN_CLOSED";
        if(!s.isLive(auth,p,c))return "SOURCE_BLOCKED";
        for(int n=1;n<=s.rounds(p).size();n++){
            var current=s.latestRound(str(c,"proposal_item_id"),str(p,"id"),n);
            if(current.isEmpty())return Instant.now().isBefore(time(p,"activity_closes_at"))?"READY":"ACTIVITY_CLOSED";
            if(!s.passed(current.get())){
                if("RESULT_PUBLISHED".equals(current.get().get("state")))return "FAILED";
                return "RESULT_CORRECTION_PENDING".equals(current.get().get("state"))?"REVIEWING":"ROUND_IN_PROGRESS";
            }
        }
        return "COMPLETED";
    }
    private Map<String,Object> open(Authentication auth,Map<String,Object> p,Map<String,Object> c,String ref){
        state(p,"PUBLISHED");s.live(auth,p,c);s.undecided(c);
        if(!"READY".equals(status(auth,p,c)))throw failure(409,"SCREENING_NEXT_ROUND_NOT_READY");
        int stage=0;for(int n=1;n<=s.rounds(p).size();n++)if(s.latestRound(str(c,"proposal_item_id"),str(p,"id"),n).isEmpty()){stage=n;break;}
        if(stage<2)throw failure(409,"SCREENING_PREVIOUS_ROUND_REQUIRED");
        s.previousPassed(auth,p,str(c,"proposal_item_id"),stage);
        var source=s.source.require(auth,str(c,"proposal_item_id"));
        if(time(p,"decision_due_at").isAfter(source.latestAllowedAt()))throw failure(422,"SOURCE_WINDOW_INVALID");
        // All calls hold the cooperation/requirement fence: concurrent publications,
        // manager clicks and retries can create at most one current case per stage.
        String id=UUID.randomUUID().toString();int attempt=s.jdbc.queryForObject("SELECT COALESCE(MAX(round_no),0)+1 FROM screening_cases WHERE proposal_item_id=?",Integer.class,c.get("proposal_item_id"));
        s.jdbc.update("INSERT INTO screening_cases(id,plan_id,proposal_item_id,round_no,plan_round_no,student_user_id,method,state,latest_allowed_at,source_stamp,created_at) VALUES(?,?,?,?,?,?,?,'CONFIRMED',?,?,UTC_TIMESTAMP(6))",id,p.get("id"),c.get("proposal_item_id"),attempt,stage,c.get("student_user_id"),s.roundPlan(p,stage).get("method"),utc(min(source.latestAllowedAt(),time(p,"decision_due_at"))),source.stamp());
        s.jdbc.update("UPDATE screening_requirements SET current_case_id=?,version=version+1 WHERE proposal_item_id=?",id,c.get("proposal_item_id"));
        s.event(auth,"CASE",id,"ROUND_OPENED",1,"PREVIOUS_ROUND_PASSED",ref);
        return s.screenCase(id);
    }
}
