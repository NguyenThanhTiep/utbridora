package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.contracts.placement.PlacementReadPort.PlacementView;
import vn.utbridora.auth.modules.internship.domain.InternshipActivityPolicy;
import vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.CaseRef;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.security.SessionActivity;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Server-only scope resolution for a request that passes the native browser security chain. */
@Service
public class DataflowScopeAdapter {
    private static final String READ = "t3:workspace:read";
    private final SecurityContextRepository sessions;
    private final UserRepository users;
    private final AuthorizationPolicy authority;
    private final CaseRuntime cases;
    private final PlacementReadPort placements;
    private final Clock clock;

    @Autowired
    public DataflowScopeAdapter(SecurityContextRepository sessions, UserRepository users,
                                AuthorizationPolicy authority, CaseRuntime cases, PlacementReadPort placements) {
        this(sessions, users, authority, cases, placements, Clock.systemUTC());
    }

    DataflowScopeAdapter(SecurityContextRepository sessions, UserRepository users, AuthorizationPolicy authority,
                         CaseRuntime cases, PlacementReadPort placements, Clock clock) {
        this.sessions = sessions;
        this.users = users;
        this.authority = authority;
        this.cases = cases;
        this.placements = placements;
        this.clock = clock;
    }

    public record RequestedScope(UUID caseId, LocalDate weekStart) {
        public RequestedScope {
            if (caseId == null || weekStart == null) throw failure(400, "SCHEMA_VALIDATION");
        }
    }

    public record VerifiedScope(UUID subjectId, UUID caseId, UUID termId, UUID schoolId, UUID enterpriseId,
                                LocalDate weekStart, Instant observedAt) {}
    public record AuthorityProof(VerifiedScope scope,long caseVersion,UUID placementId,long placementVersion,long securityVersion) {}

    /**
     * Performs only local authority reads. The T5 port takes a shared lock, so this transaction
     * must finish before the caller performs any HTTP. POST CSRF is enforced by the native chain.
     */
    @Transactional
    public VerifiedScope resolve(HttpServletRequest request, RequestedScope requested) {
        return resolveProof(request,requested).scope();
    }

    /** G4-only evidence read; the existing policy, errors and lock ordering are unchanged. */
    @Transactional
    public AuthorityProof resolveProof(HttpServletRequest request,RequestedScope requested){return resolveForPermission(request,requested,READ);}
    /** G5 explicit write capability; does not derive submission_write from a read grant. */
    @Transactional
    public AuthorityProof resolveSubmissionProof(HttpServletRequest request,RequestedScope requested){return resolveForPermission(request,requested,"internship:student:submission_write");}
    private AuthorityProof resolveForPermission(HttpServletRequest request,RequestedScope requested,String permission){
        try {
            Instant now = clock.instant();
            var session = request.getSession(false);
            if (session == null || SessionActivity.expired(session, now)) throw expired();
            Authentication actor = sessions.loadDeferredContext(request).get().getAuthentication();
            if (actor == null || !actor.isAuthenticated() || !(actor.getPrincipal() instanceof AppPrincipal principal)
                    || !authority.isSelf(actor, principal.userId())
                    || !users.findById(principal.userId()).filter(account -> account.status == AccountStatus.ACTIVE
                    && account.securityVersion == principal.securityVersion()
                    && (account.lockedUntil == null || !account.lockedUntil.isAfter(now))).isPresent()) {
                throw expired();
            }
            UUID subject = UUID.fromString(principal.userId());
            CaseRef current = cases.read(requested.caseId());
            if (current == null || current.placementId() == null || current.schoolOrgId() == null
                    || current.enterpriseOrgId() == null || current.termId() == null) {
                throw unavailable();
            }
            if (!requested.caseId().equals(current.caseId()) || !subject.equals(current.studentUserId())
                    || !authority.holdOrganization(actor, current.schoolOrgId().toString(), Role.STUDENT, permission)) {
                throw hidden();
            }
            PlacementView placement = placements.readCurrentForGuard(current.placementId().toString())
                    .orElseThrow(DataflowScopeAdapter::unavailable);
            if (!matches(current, placement)
                    || placement.cancelledAt() != null || placement.completedAt() != null
                    || !InternshipActivityPolicy.hasRequiredStateAndStartTime(
                            current.state(), placement.state(), placement.effectiveAt(), now)
                    || placement.approvedAt() == null || placement.approvedAt().isAfter(now)) {
                throw hidden();
            }
            if (!Objects.equals(current, cases.read(requested.caseId()))) throw unavailable();
            if (placement.startDate() == null || placement.endDate() == null) throw unavailable();
            WeeklyReportPolicy.requireWeek(requested.weekStart(), placement.startDate(), placement.endDate());
            return new AuthorityProof(new VerifiedScope(subject, current.caseId(), current.termId(), current.schoolOrgId(),
                    current.enterpriseOrgId(), requested.weekStart(), now),current.version(),current.placementId(),placement.version(),principal.securityVersion());
        } catch (OperationFailure known) {
            throw known;
        } catch (WorkspaceRuleException failure) {
            throw switch (failure.kind()) {
                case UNAUTHENTICATED -> expired();
                case DENIED, NOT_FOUND, SCOPE_MISMATCH -> hidden();
                default -> unavailable();
            };
        } catch (RuntimeException providerFailure) {
            throw unavailable();
        }
    }

    private static boolean matches(CaseRef current, PlacementView placement) {
        return current.placementId().toString().equals(placement.placementId())
                && current.studentUserId().toString().equals(placement.studentUserId())
                && current.schoolOrgId().toString().equals(placement.schoolOrgId())
                && current.enterpriseOrgId().toString().equals(placement.enterpriseOrgId())
                && current.termId().toString().equals(placement.termId());
    }

    private static OperationFailure expired() {
        return failure(401, "SESSION_EXPIRED");
    }

    private static OperationFailure hidden() {
        return failure(404, "RESOURCE_NOT_FOUND");
    }

    private static OperationFailure unavailable() {
        return failure(503, "DEPENDENCY_UNAVAILABLE");
    }
}
