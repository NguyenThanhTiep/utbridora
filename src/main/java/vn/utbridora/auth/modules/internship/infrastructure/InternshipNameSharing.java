package vn.utbridora.auth.modules.internship.infrastructure;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.audit.AuditAction;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort;
import vn.utbridora.auth.modules.student.application.StudentAcademicIdentity;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Student-managed name sharing for the internship workspace. Stores no copy of the student's name. */
@Service
public class InternshipNameSharing {
    public record Status(boolean enabled, long version, boolean allowedBySchool) {}
    public record Update(Boolean enabled, Long expectedVersion) {}
    private record Grant(boolean enabled, long version) {}
    private record Recipient(String student, String school, String enterprise) {}

    private final JdbcTemplate jdbc;
    private final CaseRuntime cases;
    private final AuthorizationPolicy authorization;
    private final SchoolSharingPolicyPort policies;
    private final StudentAcademicIdentity academicIdentity;
    private final OperationLedger ledger;
    private final AuditService audit;

    public InternshipNameSharing(JdbcTemplate jdbc, CaseRuntime cases, AuthorizationPolicy authorization,
            SchoolSharingPolicyPort policies, StudentAcademicIdentity academicIdentity, OperationLedger ledger, AuditService audit) {
        this.jdbc = jdbc;
        this.cases = cases;
        this.authorization = authorization;
        this.policies = policies;
        this.academicIdentity = academicIdentity;
        this.ledger = ledger;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Status readMine(Authentication auth, UUID placementId) {
        var c = ownedCase(auth, placementId);
        var grant = grant(recipient(c), false).orElse(new Grant(false, 0));
        return new Status(grant.enabled(), grant.version(), allowsName(c.schoolOrgId().toString(), c.termId().toString()));
    }

    @Transactional
    public Status updateMine(Authentication auth, UUID placementId, String key, Update input) {
        var c = ownedCase(auth, placementId);
        var caseId = c.caseId();
        var recipient = recipient(c);
        if (input.enabled() == null || input.expectedVersion() == null
                || input.expectedVersion() < 0 || input.expectedVersion() >= 9_007_199_254_740_991L) {
            throw failure(400, "SCHEMA_VALIDATION");
        }
        return ledger.execute(new OperationLedger.Command(recipient.student(), recipient.school(),
            "T3_INTERNSHIP_NAME_SHARE", key, Map.of("caseId", caseId, "input", input), 200), Status.class, () -> {
                boolean allowedBySchool = allowsName(recipient.school(), c.termId().toString());
                if (input.enabled() && !allowedBySchool) throw failure(422, "CONSENT_FIELDS_NOT_ALLOWED");
                jdbc.update("""
                    INSERT INTO internship_name_shares
                    (student_user_id,school_org_id,enterprise_org_id,sharing_enabled,version,updated_at)
                    VALUES (?,?,?,FALSE,0,UTC_TIMESTAMP(6))
                    ON DUPLICATE KEY UPDATE version=internship_name_shares.version
                    """, recipient.student(), recipient.school(), recipient.enterprise());
                var before = grant(recipient, true).orElseThrow();
                if (before.version() != input.expectedVersion()) throw failure(409, "VERSION_CONFLICT");
                var result = new Status(input.enabled(), before.version() + 1, allowedBySchool);
                jdbc.update("""
                    UPDATE internship_name_shares SET sharing_enabled=?, version=?, updated_at=UTC_TIMESTAMP(6)
                    WHERE student_user_id=? AND school_org_id=? AND enterprise_org_id=?
                    """, result.enabled(), result.version(), recipient.student(), recipient.school(), recipient.enterprise());
                var action = result.enabled() ? AuditAction.INTERNSHIP_NAME_SHARE_GRANTED : AuditAction.INTERNSHIP_NAME_SHARE_REVOKED;
                audit.workflow(recipient.student(), action.name(),
                    caseId.toString(), recipient.school(), Map.of("recipientOrgId", recipient.enterprise(), "version", result.version()));
                return result;
            }, result -> caseId.toString());
    }

    // Call only after authorizing the reader against this exact case or group scope.
    public String workspaceName(String student, String school, String enterprise, String term, String existingName) {
        var current = grant(new Recipient(student, school, enterprise), false);
        if (current.isEmpty()) return existingName;
        if (!current.get().enabled() || !allowsName(school, term)) return null;
        return academicIdentity.find(student, school, term).map(StudentAcademicIdentity.Identity::fullName).orElse(existingName);
    }

    private Optional<Grant> grant(Recipient recipient, boolean lock) {
        return jdbc.query("""
            SELECT sharing_enabled,version FROM internship_name_shares
            WHERE student_user_id=? AND school_org_id=? AND enterprise_org_id=?
            """ + (lock ? " FOR UPDATE" : ""), (r, n) -> new Grant(r.getBoolean(1), r.getLong(2)),
            recipient.student(), recipient.school(), recipient.enterprise()).stream().findFirst();
    }

    private CaseRuntime.CaseRef ownedCase(Authentication auth, UUID placementId) {
        var caseId = jdbc.query("SELECT id FROM internship_cases WHERE placement_id=? AND student_user_id=?",
            (r, n) -> UUID.fromString(r.getString(1)), placementId.toString(), actor(auth)).stream()
            .findFirst().orElseThrow(() -> failure(404, "RESOURCE_NOT_FOUND"));
        var c = cases.read(caseId);
        if (!authorization.isSelf(auth, c.studentUserId().toString()) || !authorization.holdOrganization(auth,
                c.schoolOrgId().toString(), Role.STUDENT, "t3:workspace:read")) {
            throw failure(404, "RESOURCE_NOT_FOUND");
        }
        return c;
    }

    private boolean allowsName(String school, String term) {
        return policies.current(school, term).allowedFields().contains("displayName");
    }

    private static Recipient recipient(CaseRuntime.CaseRef c) {
        return new Recipient(c.studentUserId().toString(), c.schoolOrgId().toString(), c.enterpriseOrgId().toString());
    }
}
