package vn.utbridora.auth.modules.internship.application;

import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.RubricTemplate;
import vn.utbridora.auth.modules.internship.api.MentorTemplateDtos.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.modules.internship.infrastructure.EvaluationAccess.TemplateScope;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.Page;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** A current Mentor assignment supplies authority. No role/grant is created, including on replay. */
@Service
@Transactional(isolation=Isolation.READ_COMMITTED)
public class MentorTemplateService {
    private final EvaluationAccess access; private final JdbcTemplate jdbc; private final JdbcEvaluationStore store;
    private final OperationLedger ledger; private final AuditService audit;
    public MentorTemplateService(EvaluationAccess access,JdbcTemplate jdbc,JdbcEvaluationStore store,OperationLedger ledger,AuditService audit) {
        this.access=access;this.jdbc=jdbc;this.store=store;this.ledger=ledger;this.audit=audit;
    }
    public Page<Choice> list(Authentication auth,UUID caseId,int page,int size) {
        page(page,size);var scope=access.mentorTemplate(auth,caseId);var c=scope.internship();
        var legacy=new ArrayList<Choice>();
        for(int n=0;;n++) {
            var batch=store.templates(c.schoolOrgId(),c.termId(),n,100);
            batch.content().forEach(t->legacy.add(new Choice(t,"Mẫu đánh giá của trường",null,null,false)));
            if(n+1>=batch.totalPages()) break;
        }
        // Scope is current, not inferred from the caller's group or term parameters.
        var rows=jdbc.queryForList("SELECT * FROM internship_mentor_template_scopes WHERE enterprise_org_id=? AND school_org_id=? AND term_id=? AND group_id=? AND (case_id IS NULL OR case_id=?) ORDER BY created_at DESC,template_id",
                c.enterpriseOrgId().toString(),c.schoolOrgId().toString(),c.termId().toString(),scope.groupId().toString(),caseId.toString());
        var all=new ArrayList<Choice>();
        for(var r:rows) all.add(choice(scope,r));
        all.addAll(legacy);
        int from=(int)Math.min((long)page*size,all.size()),to=Math.min(from+size,all.size());
        return new Page<>(List.copyOf(all.subList(from,to)),page,size,all.size(),(int)Math.ceilDiv(all.size(),size));
    }
    public Choice create(Authentication auth,String key,Input input) {
        var scope=access.mentorTemplate(auth,input.caseId());
        var result=ledger.execute(command(auth,scope,"T3_MENTOR_TEMPLATE_CREATE",key,input,201),Choice.class,()->{
            access.holdMutation(auth,scope.internship(),Instant.now());
            String id=UUID.randomUUID().toString();var c=scope.internship();
            var template=new RubricTemplate(UUID.fromString(id),1L,input.criteria());
            insert(template,c.schoolOrgId(),c.termId());
            jdbc.update("INSERT INTO internship_mentor_template_scopes(template_id,enterprise_org_id,school_org_id,term_id,group_id,case_id,name,latest_version,created_by,created_at) VALUES (?,?,?,?,?,?,?,1,?,UTC_TIMESTAMP(6))",
                    id,c.enterpriseOrgId().toString(),c.schoolOrgId().toString(),c.termId().toString(),scope.groupId().toString(),scope.caseLimit()==null?null:scope.caseLimit().toString(),input.name(),actor(auth));
            event(auth,scope,id,1);
            return new Choice(template,input.name(),scope.groupId(),scope.caseLimit(),true);
        },v->v.template().templateId().toString());
        if(!scope.groupId().equals(result.groupId()) || result.caseId()!=null && !scope.internship().caseId().equals(result.caseId())) throw failure(404,"RESOURCE_NOT_FOUND");
        return result;
    }
    public Choice version(Authentication auth,UUID id,String key,NewVersion input) {
        var scope=access.mentorTemplate(auth,input.input().caseId());
        require(scope,id,false,true); // Authorization precedes idempotent replay.
        return ledger.execute(command(auth,scope,"T3_MENTOR_TEMPLATE_VERSION",key,Map.of("id",id,"input",input),201),Choice.class,()->{
            access.holdMutation(auth,scope.internship(),Instant.now());
            var root=require(scope,id,true,true);long current=((Number)root.get("latest_version")).longValue();
            if(current!=input.expectedVersion() || current>=9_007_199_254_740_991L) throw failure(409,"VERSION_CONFLICT");
            var c=scope.internship();var template=new RubricTemplate(id,current+1,input.input().criteria());
            insert(template,c.schoolOrgId(),c.termId());
            if(jdbc.update("UPDATE internship_mentor_template_scopes SET name=?,latest_version=? WHERE template_id=? AND latest_version=?",input.input().name(),current+1,id.toString(),current)!=1) throw failure(409,"VERSION_CONFLICT");
            event(auth,scope,id.toString(),current+1);
            return new Choice(template,input.input().name(),scope.groupId(),root.get("case_id")==null?null:UUID.fromString(root.get("case_id").toString()),true);
        },v->v.template().templateId().toString());
    }
    /** Used before creating an evaluation, including calls to the original evaluation API. */
    public void requireAvailable(Authentication auth,UUID caseId,UUID templateId) {
        var scope=access.mentorTemplate(auth,caseId);
        var rows=jdbc.queryForList("SELECT * FROM internship_mentor_template_scopes WHERE template_id=? FOR SHARE",templateId.toString());
        if(!rows.isEmpty()) check(scope,rows.getFirst(),false);
    }
    private Map<String,Object> require(TemplateScope scope,UUID id,boolean lock,boolean write) {
        var rows=jdbc.queryForList("SELECT * FROM internship_mentor_template_scopes WHERE template_id=?"+(lock?" FOR UPDATE":""),id.toString());
        if(rows.isEmpty()) throw failure(404,"RESOURCE_NOT_FOUND");
        check(scope,rows.getFirst(),write);return rows.getFirst();
    }
    private void check(TemplateScope scope,Map<String,Object> r,boolean write) {
        var c=scope.internship();
        if(!c.enterpriseOrgId().toString().equals(r.get("enterprise_org_id")) || !c.schoolOrgId().toString().equals(r.get("school_org_id"))
                || !c.termId().toString().equals(r.get("term_id")) || !scope.groupId().toString().equals(r.get("group_id"))
                || r.get("case_id")!=null && !c.caseId().toString().equals(r.get("case_id"))) throw failure(404,"RESOURCE_NOT_FOUND");
        // A case-limited assignment may use a group template, but cannot change it for everyone.
        if(write && scope.caseLimit()!=null && !scope.caseLimit().toString().equals(r.get("case_id"))) throw failure(403,"ACCESS_DENIED");
    }
    private Choice choice(TemplateScope scope,Map<String,Object> r) {
        var c=scope.internship();var id=UUID.fromString(r.get("template_id").toString());
        var t=store.template(c.schoolOrgId(),c.termId(),id,((Number)r.get("latest_version")).longValue());
        return new Choice(t,r.get("name").toString(),scope.groupId(),r.get("case_id")==null?null:UUID.fromString(r.get("case_id").toString()),scope.caseLimit()==null || scope.caseLimit().toString().equals(r.get("case_id")));
    }
    private void insert(RubricTemplate t,UUID school,UUID term) {
        jdbc.update("INSERT INTO internship_rubric_templates(id,template_version,school_org_id,term_id,template_json) VALUES (?,?,?,?,?)",t.templateId().toString(),t.templateVersion(),school.toString(),term.toString(),JSON.writeValueAsString(t));
    }
    private OperationLedger.Command command(Authentication auth,TemplateScope scope,String operation,String key,Object input,int status) {
        return new OperationLedger.Command(actor(auth),scope.internship().schoolOrgId().toString(),operation,uuid(key),input,status);
    }
    private void event(Authentication auth,TemplateScope scope,String id,long version) {
        audit.workflow(actor(auth),"MENTOR_EVALUATION_TEMPLATE_SAVED",id,scope.internship().schoolOrgId().toString(),Map.of("groupId",scope.groupId().toString(),"templateVersion",version));
    }
}
