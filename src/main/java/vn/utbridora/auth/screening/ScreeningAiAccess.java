package vn.utbridora.auth.screening;

import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.cooperation.ai.DemandDraftFacts;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.screening.ScreeningAiModels.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingData.*;

/** Short owner transaction only; no model, candidate profile, answer, result or business writer. */
@Service @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningAiAccess {
    final ScreeningStore store;final DemandRepository demands;
    public record Snapshot(String actor,String stamp,String narrative,Instant termEnd,Map<String,String> templates) {}
    public ScreeningAiAccess(ScreeningStore store,DemandRepository demands){this.store=store;this.demands=demands;}
    @Transactional public Snapshot plan(Authentication auth,Request request) {
        var c=store.cooperation(request.context().cooperationId().toString());
        if(request.context().planId()==null)store.authority.mandate(auth,str(c,"enterprise_org_id"),str(c,"school_org_id"),"SCREENING_MANAGE");
        else {var p=planContext(auth,c,request.context());store.authority.require(auth,p,"MANAGE");}
        var snapshot=source(auth,c,request.context(),request.rounds(),false);validateWindow(request.window(),snapshot.termEnd());return snapshot;
    }
    @Transactional public Snapshot content(Authentication auth,ContentRequest request) {
        var c=store.cooperation(request.context().cooperationId().toString());
        var spec=request.round();
        if(request.part().equals("SCORING")||spec.method().equals("INTERVIEW")) {
            if(request.context().planId()==null)throw failure(404,"RESOURCE_NOT_FOUND");
            var p=planContext(auth,c,request.context());
            store.authority.require(auth,p,request.part().equals("SCORING")?"ASSESS":"INTERVIEW");
            var round=store.rounds(p).stream().filter(r->((Number)r.get("roundNo")).intValue()==spec.roundNo()).findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
            if(!Objects.equals(round.get("method"),spec.method())||!Objects.equals(round.get("templateId"),spec.templateId()==null?null:spec.templateId().toString()))throw failure(409,"VERSION_CONFLICT");
        } else {
            store.authority.mandate(auth,str(c,"enterprise_org_id"),str(c,"school_org_id"),"SCREENING_TEMPLATE_MANAGE");
            if(request.context().planId()!=null)planContext(auth,c,request.context());
        }
        return source(auth,c,request.context(),List.of(spec),request.part().equals("QUESTIONS")&&spec.method().equals("WRITTEN"));
    }
    Map<String,Object> planContext(Authentication auth,Map<String,Object> c,Context context) {
        var p=store.plan(context.planId().toString());
        if(!Objects.equals(p.get("cooperation_id"),c.get("id")))throw failure(404,"RESOURCE_NOT_FOUND");
        if(num(p,"version")!=context.expectedVersion())throw failure(409,"VERSION_CONFLICT");
        if(!Set.of("DRAFT","PUBLISHED").contains(str(p,"state")))throw failure(409,"STATE_CONFLICT");return p;
    }
    Snapshot source(Authentication auth,Map<String,Object> c,Context context,List<Spec> rounds,boolean includePublicTemplate) {
        ScreeningPlans.scopeLive(c);
        var term=store.jdbc.queryForMap("SELECT school_org_id,status,end_date FROM terms WHERE id=? FOR SHARE",c.get("term_id"));
        Instant end=((java.sql.Date)term.get("end_date")).toLocalDate().plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        if(!Objects.equals(term.get("school_org_id"),c.get("school_org_id"))||!"ACTIVE".equals(term.get("status"))||!Instant.now().isBefore(end))throw failure(409,"SCREENING_SOURCE_INVALID");
        var demand=demands.findForRead(str(c,"demand_id"),str(c,"enterprise_org_id")).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
        if(demand.deletedAt()!=null||!Objects.equals(demand.data().schoolOrgId(),c.get("school_org_id"))||!Objects.equals(demand.data().termId(),c.get("term_id")))throw failure(409,"SCREENING_SOURCE_INVALID");
        var templates=new TreeMap<String,String>();var referenceText=new StringBuilder();
        for(var r:rounds)if(r.method().equals("WRITTEN")) {
            if(r.templateId()==null)throw failure(422,"ASSESSMENT_TEMPLATE_REQUIRED");
            var t=store.template(r.templateId().toString());
            if(!"PUBLISHED".equals(t.get("state"))||!Objects.equals(t.get("enterprise_org_id"),c.get("enterprise_org_id"))||!Objects.equals(t.get("school_org_id"),c.get("school_org_id")))throw failure(422,"ASSESSMENT_TEMPLATE_INVALID");
            if(t.get("duration_minutes")!=null&&((Number)t.get("duration_minutes")).intValue()!=r.durationMinutes())throw failure(422,"TEMPLATE_DURATION_MISMATCH");
            templates.put(r.templateId().toString(),String.valueOf(t.get("version")));
            if(includePublicTemplate){String instructions=safe(str(t,"instructions"),1500);if(ScreeningAiDrafts.clean(instructions))referenceText.append("\nMẫu đề công khai đã phát hành: ").append(instructions);}
        }
        String narrative=safe(demand.data().title()+"\n"+demand.data().description(),2500)+referenceText;
        String stamp=OperationLedger.payloadHash(List.of(actor(auth),c.get("id"),c.get("version"),context,demand.version(),demand.criteriaVersion(),narrative,end,templates));
        return new Snapshot(actor(auth),stamp,narrative,end,Map.copyOf(templates));
    }
    static String safe(String value,int max){String result=DemandDraftFacts.redact(value==null?"":value).replaceAll("(?i)\\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\b","[ĐÃ ẨN]");return result.substring(0,Math.min(max,result.length()));}
    static void validateWindow(Window w,Instant end) {
        if(!w.opensAt().isBefore(w.activityClosesAt())||w.activityClosesAt().plusSeconds(1800).isAfter(w.decisionDueAt())||w.decisionDueAt().isAfter(w.closesAt())||w.closesAt().isAfter(end)||!Instant.now().isBefore(w.activityClosesAt()))throw failure(422,"SOURCE_WINDOW_INVALID");
    }
}
