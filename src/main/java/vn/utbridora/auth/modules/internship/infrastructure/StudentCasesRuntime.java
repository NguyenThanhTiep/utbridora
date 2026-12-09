package vn.utbridora.auth.modules.internship.infrastructure;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;

/** Self-only case discovery, independent of tasks and HR/Mentor assignments. */
@Service
public class StudentCasesRuntime {
    public record StudentCase(UUID caseId, UUID studentUserId, UUID schoolOrgId, String schoolName,
        UUID enterpriseOrgId, String enterpriseName, UUID termId, String termCode, String state, long version) {}
    private final JdbcTemplate jdbc;
    private final AuthorizationPolicy core;
    public StudentCasesRuntime(JdbcTemplate jdbc, AuthorizationPolicy core) { this.jdbc=jdbc; this.core=core; }

    @Transactional(readOnly=true)
    public WorkspaceRuntime.Page<StudentCase> list(Authentication actor, int page, int size) {
        if(page<0 || page>10000 || size<1 || size>100) throw new IllegalArgumentException("Invalid pagination");
        String student=WorkspaceAuthority.actor(actor);
        if(!core.isSelf(actor,student)) throw new WorkspaceRuleException(DENIED);
        // Never accept a student ID from the request. No task join, so cases without tasks remain discoverable.
        List<StudentCase> candidates=jdbc.query("""
            SELECT c.id,c.student_user_id,c.school_org_id,s.name school_name,c.enterprise_org_id,
                   e.name enterprise_name,c.term_id,t.term_code,c.state,c.version
            FROM internship_cases c
            JOIN organizations s ON s.id=c.school_org_id
            JOIN organizations e ON e.id=c.enterprise_org_id
            JOIN terms t ON t.id=c.term_id AND t.school_org_id=c.school_org_id
            WHERE c.student_user_id=? ORDER BY t.start_date DESC,c.id
            """,(r,n)->new StudentCase(UUID.fromString(r.getString("id")),UUID.fromString(r.getString("student_user_id")),
                UUID.fromString(r.getString("school_org_id")),r.getString("school_name"),
                UUID.fromString(r.getString("enterprise_org_id")),r.getString("enterprise_name"),
                UUID.fromString(r.getString("term_id")),r.getString("term_code"),r.getString("state"),r.getLong("version")),student);
        // Current Core checks include active account/session, membership, school status and permission.
        // Filter before pagination/counts: revoked school scopes cannot leak metadata or totals.
        Map<UUID,Boolean> allowed=new HashMap<>();
        List<StudentCase> visible=candidates.stream().filter(c->student.equals(c.studentUserId().toString())
            && allowed.computeIfAbsent(c.schoolOrgId(),id->core.hasOrganization(actor,id.toString(),Role.STUDENT,"t3:workspace:read"))).toList();
        int from=Math.min(page*size,visible.size());
        return new WorkspaceRuntime.Page<>(visible.subList(from,Math.min(from+size,visible.size())),page,size,
            visible.size(),(visible.size()+size-1)/size);
    }
}
