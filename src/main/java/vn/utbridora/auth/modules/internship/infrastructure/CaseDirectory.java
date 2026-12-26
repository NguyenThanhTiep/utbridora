package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** A work queue, never an alternative authority source. Labels use the existing field masks. */
@Service
public class CaseDirectory {
    public record Item(UUID caseId, UUID schoolOrgId, UUID termId, UUID enterpriseOrgId,
        String displayName, String studentCode, String enterpriseName, String state, long version,
        LocalDate startDate, LocalDate endDate) {}
    private record Row(String id,String student,String enterprise,String enterpriseName,String state,long version,LocalDate start,LocalDate end) {}
    private static final String CASE_WHERE=" WHERE c.school_org_id=? AND c.term_id=? AND (? IS NULL OR c.enterprise_org_id=?)"
        +" AND (? IS NULL OR c.id=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM internship_cohort_cases b WHERE b.case_id=c.id AND b.group_id=?))";
    private final OperationsAccess access;
    private final JdbcTemplate jdbc;
    private final SchoolRosterVisibilityAdapter roster;
    private final CaseLabels labels;
    public CaseDirectory(OperationsAccess access,JdbcTemplate jdbc,SchoolRosterVisibilityAdapter roster,CaseLabels labels) {
        this.access=access;this.jdbc=jdbc;this.roster=roster;this.labels=labels;
    }
    @Transactional(readOnly=true)
    public WorkspaceRuntime.Page<Item> read(Authentication auth,UUID term,String mode,int page,int size) {
        if(!Set.of("school","hr","mentor").contains(mode) || page<0 || page>100000 || size<1 || size>50)
            throw failure(400,"VALIDATION_FAILED");
        var s=access.scope(auth,term,mode);
        Object[] args={s.school(),s.term(),s.enterprise(),s.enterprise(),s.caseId(),s.caseId(),s.group(),s.group()};
        long total=jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases c"+CASE_WHERE,Long.class,args);
        var paged=new ArrayList<Object>(Arrays.asList(args));paged.add(size);paged.add((long)page*size);
        var rows=jdbc.query("SELECT c.id,c.student_user_id,c.enterprise_org_id,e.name,c.state,c.version,p.start_date,p.end_date"
            +" FROM internship_cases c JOIN organizations e ON e.id=c.enterprise_org_id JOIN placements p ON p.id=c.placement_id"
            +CASE_WHERE+" ORDER BY c.id LIMIT ? OFFSET ?",(r,n)->new Row(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),r.getLong(6),r.getObject(7,LocalDate.class),r.getObject(8,LocalDate.class)),paged.toArray());
        Map<String,SchoolRosterVisibilityAdapter.Identity> academic=mode.equals("school")
            ?roster.identities(auth,s.school(),s.term(),new HashSet<>(rows.stream().map(Row::student).toList())):Map.of();
        Map<String,CaseLabels.Label> shared=new HashMap<>();
        if(!mode.equals("school") && !rows.isEmpty()) for(var label:labels.read(auth,rows.stream().map(r->UUID.fromString(r.id())).toList())) shared.put(label.caseId().toString(),label);
        var content=rows.stream().map(r->{
            var a=academic.get(r.student());var b=shared.get(r.id());
            return new Item(UUID.fromString(r.id()),UUID.fromString(s.school()),term,UUID.fromString(r.enterprise()),
                a!=null?a.fullName():b!=null?b.displayName():null,a!=null?a.studentCode():b!=null?b.studentCode():null,
                r.enterpriseName(),r.state(),r.version(),r.start(),r.end());
        }).toList();
        return new WorkspaceRuntime.Page<>(content,page,size,total,(int)((total+size-1)/size));
    }
    public record Owner(UUID userId,String displayName) {}
    @Transactional(readOnly=true)
    public List<Owner> owners(Authentication auth,UUID caseId) {
        var c=access.readCase(auth,caseId);access.schoolCase(auth,c,"t3:coordination:manage");
        var candidates=jdbc.query("""
            SELECT DISTINCT u.id,u.display_name FROM users u WHERE u.status='ACTIVE' AND (
              EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id AND m.organization_id=? AND m.role='SCHOOL_STAFF' AND m.active=true)
              OR EXISTS(SELECT 1 FROM internship_context_assignments a WHERE a.user_id=u.id AND a.school_org_id=? AND a.term_id=? AND a.enterprise_org_id=? AND a.kind IN ('HR','MENTOR') AND a.active=true))
            ORDER BY u.id LIMIT 1000
            """,(r,n)->new Owner(UUID.fromString(r.getString(1)),r.getString(2)),c.schoolOrgId().toString(),c.schoolOrgId().toString(),c.termId().toString(),c.enterpriseOrgId().toString());
        return candidates.stream().filter(o->access.owner(o.userId(),c)).toList();
    }
}
