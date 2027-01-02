package dev.g7;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Input prerequisites only. Login, reports, receipts, submit, review and revisions are never inserted here. */
public final class G7NativeSeed {
    private final JdbcTemplate jdbc;
    private final JsonNode input;
    private final LocalDateTime validFrom=LocalDate.now(ZoneOffset.UTC).minusDays(1).atStartOfDay();
    private final LocalDateTime validUntil=LocalDate.now(ZoneOffset.UTC).plusDays(29).atStartOfDay();
    private G7NativeSeed(JdbcTemplate jdbc, JsonNode input) { this.jdbc=jdbc; this.input=input; }
    private static String id() { return UUID.randomUUID().toString(); }
    private static String s(JsonNode scope,String key) { return scope.path(key).asString(); }
    public static void main(String[] args) throws Exception {
        OwnedDataSource.configureTls("native");
        var input=JsonMapper.builder().build().readTree(Files.readAllBytes(Path.of("/run/g7/native/seed-input.json")));
        if(!input.path("ownerId").asString().equals(System.getenv("G7_OWNER_ID")) || !input.path("runId").asString().equals(System.getenv("G7_RUN_ID")))
            throw new IllegalStateException("Seed ownership mismatch");
        var source=new OwnedDataSource("native","migrator");
        var jdbc=new JdbcTemplate(source);
        if(jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1",Integer.class)!=74)
            throw new IllegalStateException("Validated native lineage required");
        var seed=new G7NativeSeed(jdbc,input);
        var tx=new TransactionTemplate(new JdbcTransactionManager(source));
        for(var scope:input.path("scopes")) {
            tx.executeWithoutResult(status->seed.scope(scope));
            System.out.println("G7_NATIVE_INPUT scope="+s(scope,"label")+" ready; no output seeded");
        }
    }
    private void user(String id,String email,String display,String hash,String role,String organization) {
        jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,security_version,failed_attempts,created_at,updated_at) VALUES (?,?,?,?,'ACTIVE',0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",id,email,hash,display);
        jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES (?,?,?,?,true,UTC_TIMESTAMP(6))",id(),id,organization,role);
    }
    private void assignment(JsonNode p,String key,String kind,String user,String grantor,String parent,String delegation,String group) {
        jdbc.update("INSERT INTO internship_context_assignments(id,kind,user_id,enterprise_org_id,school_org_id,term_id,group_id,parent_assignment_id,school_delegation_id,granted_by,decision_ref,invitation_accepted,valid_from,valid_until) VALUES (?,?,?,?,?,?,?,?,?,?,'G7_DUY_SYNTHETIC_INPUT',true,?,?)",
            s(p,key),kind,user,s(p,"enterprise"),s(p,"school"),s(p,"term"),group,parent,delegation,grantor,validFrom,validUntil);
    }
    private void scope(JsonNode p) {
        String subject=s(p,"subject"),school=s(p,"school"),enterprise=s(p,"enterprise"),term=s(p,"term"),label=s(p,"label");
        int existing=jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id=?",Integer.class,subject);
        if(existing>0) {
            if(jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases WHERE id=? AND student_user_id=? AND school_org_id=? AND enterprise_org_id=? AND term_id=?",Integer.class,
                    s(p,"caseId"),subject,school,enterprise,term)!=1) throw new IllegalStateException("Incomplete existing input; inspect checkpoint");
            return;
        }
        jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES (?,?,'UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6)),(?,?,'ENTERPRISE','VERIFIED',UTC_TIMESTAMP(6))",
            school,"Trường thực hành Duy · "+label,enterprise,"Doanh nghiệp thực hành Duy · "+label);
        LocalDate week=LocalDate.parse(s(p,"week"));
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) VALUES (?,?,?,?,?,'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
            term,school,"G7-"+label,LocalDate.parse(input.path("copyTermStart").asString()),LocalDate.parse(input.path("copyTermEnd").asString()));
        String studentHash=input.path("studentVerifier").asString(),mentorHash=input.path("mentorVerifier").asString();
        user(subject,s(p,"studentEmail"),"Sinh viên Duy · "+label,studentHash,"STUDENT",school);
        user(s(p,"mentor"),s(p,"mentorEmail"),"Mentor thực hành · "+label,mentorHash,"ENTERPRISE",enterprise);
        for(String role:List.of("coordinator","hr","schoolOfficer","admin")) {
            String membership=role.equals("schoolOfficer")?"SCHOOL_STAFF":role.equals("admin")?"ADMIN":"ENTERPRISE";
            user(s(p,role),"g7-"+role+"-"+s(p,role)+"@synthetic.invalid","G7 "+role+" · "+label,mentorHash,membership,
                role.equals("admin")?null:role.equals("schoolOfficer")?school:enterprise);
        }
        jdbc.update("INSERT INTO school_delegations(id,user_id,school_org_id,term_id,granted_by,decision_ref,profile_read_fields_json,valid_from,valid_until,active,version) VALUES (?,?,?,?,?,'G7_DUY_SYNTHETIC_INPUT',JSON_ARRAY(),?,?,true,1)",
            s(p,"delegation"),s(p,"schoolOfficer"),school,term,s(p,"admin"),validFrom,validUntil);
        jdbc.update("INSERT INTO school_delegation_permissions(assignment_id,permission_code) VALUES (?,?)",s(p,"delegation"),"t3:coordinator:confirm");
        jdbc.update("INSERT INTO enterprise_verifications(id,enterprise_org_id,school_org_id,state,submission_no,registration_code,registered_name,address,contact_name,contact_email,contact_phone,evidence_file_ids_json,missing_fields_json,decision_ref,submitter_id,submitted_at,reviewer_id,reviewed_at,version,created_at,updated_at) VALUES (?,?,?,'APPROVED',1,'G7_SYNTHETIC','G7 training company','Synthetic local address','Synthetic coordinator','g7@example.invalid','0900000000',JSON_ARRAY(),JSON_ARRAY(),'G7_DUY_SYNTHETIC_INPUT',?,UTC_TIMESTAMP(6),?,UTC_TIMESTAMP(6),1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
            s(p,"verification"),enterprise,school,s(p,"coordinator"),s(p,"schoolOfficer"));
        String roster=id();
        jdbc.update("INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at) VALUES (?,?,?,?,?,?,'G7_SYNTHETIC',?,UTC_TIMESTAMP(6))",
            roster,school,"G7-"+label,subject,"Sinh viên thực hành · "+label,s(p,"studentEmail"),"G7-"+label);
        jdbc.update("INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,approved_by,approved_at,reason_code,school_approved,created_at) VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(6),'G7_DUY_SYNTHETIC_INPUT',true,UTC_TIMESTAMP(6))",
            id(),roster,"G7-"+label,subject,school,term,s(p,"schoolOfficer"));
        assignment(p,"coordinatorAssignment","COORDINATOR",s(p,"coordinator"),s(p,"schoolOfficer"),null,s(p,"delegation"),null);
        assignment(p,"hrAssignment","HR",s(p,"hr"),s(p,"coordinator"),s(p,"coordinatorAssignment"),null,null);
        jdbc.update("INSERT INTO placements(id,student_user_id,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,proposal_item_id,state,version,effective_at,start_date,end_date,approved_at,decision_ref) VALUES (?,?,?,?,?,?,?,?,'ACTIVE',2,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY),?,?,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY),'G7_DUY_SYNTHETIC_INPUT')",
            s(p,"placement"),subject,school,enterprise,term,id(),id(),id(),week.minusDays(7),LocalDate.parse(input.path("copyTermEnd").asString()));
        jdbc.update("INSERT INTO internship_cases(id,placement_id,student_user_id,school_org_id,enterprise_org_id,term_id,state,version,last_applied_version) VALUES (?,?,?,?,?,?,'IN_PROGRESS',2,2)",
            s(p,"caseId"),s(p,"placement"),subject,school,enterprise,term);
        jdbc.update("INSERT INTO internship_cohorts(id,enterprise_org_id,school_org_id,term_id,code,name,version) VALUES (?,?,?,?,?,?,1)",
            s(p,"cohort"),enterprise,school,term,"G7-"+label,"Đợt thực hành "+label);
        jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) VALUES (?,?,?,1)",s(p,"group"),s(p,"cohort"),"G7-"+label);
        jdbc.update("INSERT INTO internship_cohort_cases(cohort_id,case_id,group_id) VALUES (?,?,?)",s(p,"cohort"),s(p,"caseId"),s(p,"group"));
        assignment(p,"mentorAssignment","MENTOR",s(p,"mentor"),s(p,"hr"),s(p,"hrAssignment"),null,s(p,"group"));
    }
}
