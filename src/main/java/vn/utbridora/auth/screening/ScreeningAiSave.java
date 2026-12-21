package vn.utbridora.auth.screening;

import java.util.*;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Service;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.screening.ScreeningAiModels.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingData.*;

/** One explicitly confirmed draft bundle, atomic ledger; canonical commands recheck every round. */
@Service @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningAiSave {
    final ScreeningStore store;final ScreeningPlans plans;
    public ScreeningAiSave(ScreeningStore store,ScreeningPlans plans){this.store=store;this.plans=plans;}
    @Transactional public Map<String,Object> save(Authentication auth,String key,Save request){
        var c=store.cooperation(request.plan().cooperationId().toString());ScreeningPlans.scopeLive(c);
        store.authority.mandate(auth,str(c,"enterprise_org_id"),str(c,"school_org_id"),"SCREENING_MANAGE");
        // These validations also run before an idempotent replay, not only inside mutation.
        for(var r:request.rounds()){
            plans.validate(c,r.method(),request.plan().opensAt(),request.plan().activityClosesAt(),request.plan().decisionDueAt(),request.plan().closesAt(),r.templateId());
            if(r.method().equals("WRITTEN")){var t=store.template(r.templateId().toString());if(t.get("duration_minutes") instanceof Number n&&!Objects.equals(n.intValue(),r.durationMinutes()))throw failure(422,"TEMPLATE_DURATION_MISMATCH");}
        }
        return store.command(auth,str(c,"enterprise_org_id"),"SCREENING_DRAFT_BUNDLE",key,request,201,()->{
            var p=plans.create(auth,child(key,0),request.plan());
            for(int i=1;i<request.rounds().size();i++){var r=request.rounds().get(i);p=plans.addRound(auth,str(p,"id"),child(key,i),new ScreeningInputs.Round(num(p,"version"),r.title(),r.method(),r.templateId(),r.criteria()));}
            return p;
        });
    }
    static String child(String key,int index){return UUID.nameUUIDFromBytes((key+":"+index).getBytes(StandardCharsets.UTF_8)).toString();}
}
