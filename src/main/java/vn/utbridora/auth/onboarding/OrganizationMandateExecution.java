package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Explicit owner execution, independent of the ceiling that the owner may delegate. */
@Component
public class OrganizationMandateExecution {
    private final JdbcTemplate jdbc;
    public OrganizationMandateExecution(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    public record Plan(Set<String> permissions,Set<String> fields,String scope,boolean configured) {}
    public static Set<String> allowed(boolean school) {
        if(!school)return Set.of("SCREENING_MANAGE","SCREENING_TEMPLATE_MANAGE","FREELANCE_PROJECT_MANAGE");
        var result=new HashSet<>(OrganizationMandatePermissionCatalog.SCHOOL);
        // Granting to staff remains a separate, ceiling-bounded owner operation.
        result.remove("school:delegation:manage");return Set.copyOf(result);
    }
    public Plan validate(boolean school,JsonNode input,Map<String,Object> previous) {
        boolean supplied=input.has("directPermissionCodes")||input.has("directProfileReadFields")||input.has("directScope");
        if(supplied&&!(input.has("directPermissionCodes")&&input.has("directProfileReadFields")&&input.has("directScope")))throw failure(422,"MANDATE_PLAN_INVALID");
        if(!supplied)return previous==null?new Plan(Set.of(),Set.of(),"NONE",false):new Plan(values(previous.get("direct_permissions_json")),values(previous.get("direct_profile_fields_json")),String.valueOf(previous.getOrDefault("direct_scope","NONE")),Boolean.TRUE.equals(previous.get("direct_configured")));
        var codes=values(input.get("directPermissionCodes"));var fields=values(input.get("directProfileReadFields"));String scope=input.get("directScope").asString();
        if(!allowed(school).containsAll(codes)||!OrganizationAuthority.FIELDS.containsAll(fields)
            ||!school&&!fields.isEmpty()||codes.contains("student_profile:school:read")==fields.isEmpty()
            ||codes.isEmpty()!=scope.equals("NONE")||!Set.of("NONE",school?"ACTIVE_TERMS":"ORGANIZATION").contains(scope))throw failure(422,"MANDATE_PLAN_INVALID");
        String role=school?"SCHOOL_STAFF":"ENTERPRISE";
        for(String code:codes)if(jdbc.queryForObject("SELECT COUNT(*) FROM role_permissions WHERE role=? AND permission_code=?",Integer.class,role,code)!=1)throw failure(422,"MANDATE_PLAN_INVALID");
        return new Plan(codes,fields,scope,true);
    }
    public void apply(String mandate,Plan plan) {
        jdbc.update("UPDATE organization_mandates SET direct_permissions_json=?,direct_profile_fields_json=?,direct_scope=?,direct_configured=? WHERE id=?",encode(plan.permissions()),encode(plan.fields()),plan.scope(),plan.configured(),mandate);
        syncMandate(mandate);
    }
    public void syncSchool(String school) {
        for(String id:jdbc.queryForList("SELECT id FROM organization_mandates WHERE organization_id=? AND kind='SCHOOL_PRIMARY' AND state='ACTIVE' ORDER BY id FOR SHARE",String.class,school))syncMandate(id);
    }
    public void syncMandate(String id) {
        var mandate=jdbc.queryForMap("SELECT * FROM organization_mandates WHERE id=? FOR SHARE",id);
        if(!"SCHOOL_PRIMARY".equals(mandate.get("kind")))return;
        var codes=values(mandate.get("direct_permissions_json"));var fields=values(mandate.get("direct_profile_fields_json"));
        var activeTerms=new HashSet<String>();
        if("ACTIVE_TERMS".equals(mandate.get("direct_scope"))&&"ACTIVE".equals(mandate.get("state"))&&!codes.isEmpty()) {
            for(var term:jdbc.queryForList("SELECT * FROM terms WHERE school_org_id=? AND status='ACTIVE' ORDER BY id FOR SHARE",mandate.get("organization_id"))) {
                String termId=term.get("id").toString();
                Instant from=OnboardingIdentity.time(mandate.get("valid_from"));
                Instant end=LocalDate.parse(term.get("end_date").toString()).plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
                Instant until=OnboardingIdentity.time(mandate.get("valid_until"));if(end.isBefore(until))until=end;
                if(!from.isBefore(until))continue;
                activeTerms.add(termId);
                var rows=jdbc.queryForList("SELECT * FROM school_delegations WHERE execution_mandate_id=? AND term_id=? FOR UPDATE",id,termId);
                String assignment;
                if(rows.isEmpty()) {
                    assignment=UUID.randomUUID().toString();
                    jdbc.update("INSERT INTO school_delegations(id,user_id,school_org_id,term_id,parent_id,granted_by,decision_ref,profile_read_fields_json,valid_from,valid_until,active,version,root_kind,root_mandate_id,execution_mandate_id) VALUES(?,?,?,?,NULL,?,?,?,?,?,true,1,'MANDATE',?,?)",assignment,mandate.get("subject_user_id"),mandate.get("organization_id"),termId,mandate.get("granted_by"),mandate.get("decision_ref"),encode(fields),utc(from),utc(until),id,id);
                } else {
                    var row=rows.getFirst();assignment=row.get("id").toString();
                    var previous=new HashSet<>(jdbc.queryForList("SELECT permission_code FROM school_delegation_permissions WHERE assignment_id=?",String.class,assignment));
                    if(Boolean.TRUE.equals(row.get("active"))&&previous.equals(codes)&&values(row.get("profile_read_fields_json")).equals(fields)&&OnboardingIdentity.time(row.get("valid_from")).equals(from)&&OnboardingIdentity.time(row.get("valid_until")).equals(until))continue;
                    jdbc.update("UPDATE school_delegations SET active=true,version=version+1,profile_read_fields_json=?,valid_from=?,valid_until=? WHERE id=?",encode(fields),utc(from),utc(until),assignment);
                    jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=?",assignment);
                }
                for(String code:codes)jdbc.update("INSERT INTO school_delegation_permissions VALUES(?,?)",assignment,code);
            }
        }
        for(var row:jdbc.queryForList("SELECT id,term_id FROM school_delegations WHERE execution_mandate_id=? AND active=true FOR UPDATE",id))if(!activeTerms.contains(row.get("term_id")))jdbc.update("UPDATE school_delegations SET active=false,version=version+1 WHERE id=?",row.get("id"));
    }
    public static boolean directCapability(Map<String,Object> mandate,String code) {
        // Existing enterprise decisions retain their established semantics until explicitly amended.
        if(!Boolean.TRUE.equals(mandate.get("direct_configured")))return values(mandate.get("permission_ceiling_json")).contains(code);
        return code.endsWith("DELEGATE")?values(mandate.get("permission_ceiling_json")).contains(code):values(mandate.get("direct_permissions_json")).contains(code);
    }
    public static Set<String> values(Object value) {
        if(value==null)return Set.of();JsonNode node=value instanceof JsonNode n?n:stored(value.toString());var out=new TreeSet<String>();node.forEach(v->{if(!out.add(v.asString()))throw failure(422,"MANDATE_PLAN_INVALID");});return out;
    }
}
