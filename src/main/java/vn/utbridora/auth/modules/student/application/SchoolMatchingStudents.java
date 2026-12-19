package vn.utbridora.auth.modules.student.application;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort;
import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@Service
@Transactional
public class SchoolMatchingStudents implements SchoolMatchingStudentPort {
    private final JdbcTemplate jdbc;
    private final SchoolDelegationAccess scope;
    public SchoolMatchingStudents(JdbcTemplate jdbc, SchoolDelegationAccess scope) {this.jdbc=jdbc;this.scope=scope;}

    public Map<String, AcademicProgress> academicProgress(Authentication auth,String school,String term) {
        scope.require(auth,school,term,"matching:run:execute");
        var result=new HashMap<String,AcademicProgress>();
        jdbc.query("SELECT user_id,study_year,accumulated_credits FROM student_term_eligibilities WHERE school_org_id=? AND term_id=? FOR SHARE",
            r->{result.put(r.getString("user_id"),new AcademicProgress(r.getObject("study_year",Integer.class),r.getBigDecimal("accumulated_credits")));},school,term);
        return Map.copyOf(result);
    }

    public Context context(Authentication auth,String school,String term,String demandId,boolean loadIdentities) {
        scope.require(auth,school,term,"matching:school:detail_read");
        Set<String> fields;
        try {fields=new HashSet<>(scope.profileFields(auth,school,term));}
        catch(OperationFailure denied) {if(denied.status!=403 && denied.status!=404) throw denied;fields=Set.of();}
        boolean names=fields.contains("displayName"),codes=fields.contains("studentCode");
        var identities=new HashMap<String,Identity>();
        if(loadIdentities && (names || codes)) {
            // Same current T1 school/term field mask as profile projections. Never search hidden fields.
            final boolean showNames=names,showCodes=codes;
            jdbc.query("SELECT e.user_id,r.full_name,r.student_code FROM student_term_eligibilities e JOIN student_rosters r ON r.id=e.student_roster_id AND r.user_id=e.user_id AND r.school_org_id=e.school_org_id JOIN users u ON u.id=e.user_id JOIN student_profiles p ON p.user_id=e.user_id WHERE e.school_org_id=? AND e.term_id=?",
                r->{identities.put(r.getString(1),new Identity(showNames?r.getString(2):null,showCodes?r.getString(3):null));},school,term);
        }
        boolean review=allowed(auth,school,term,"student:preference:school:review");
        Set<String> reviewed=review?new HashSet<>(jdbc.queryForList("SELECT DISTINCT p.student_user_id FROM student_preferences p JOIN cooperations c ON c.id=p.opportunity_id WHERE c.demand_id=? AND c.school_org_id=? AND c.term_id=? AND p.school_org_id=c.school_org_id AND p.term_id=c.term_id AND p.status='REVIEWED' AND p.withdrawn_at IS NULL AND p.reviewed_at IS NOT NULL",String.class,demandId,school,term)):Set.of();
        return new Context(Map.copyOf(identities),Set.copyOf(reviewed),names,review,allowed(auth,school,term,"student:eligibility:school:approve"));
    }
    private boolean allowed(Authentication auth,String school,String term,String permission) {
        try {scope.require(auth,school,term,permission);return true;}
        catch(OperationFailure denied) {if(denied.status!=403 && denied.status!=404) throw denied;return false;}
    }
}
