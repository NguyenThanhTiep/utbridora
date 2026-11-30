package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.integration.TaxVerificationProperties;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.*;
import static vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView.LookupStatus.*;
import static vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView.Verdict.*;

@Service
@Transactional(propagation = Propagation.NEVER)
public class TaxVerificationAssessmentService {
    private final UserRepository users;
    private final AuthorizationPolicy access;
    private final SchoolDelegationAccess delegations;
    private final VerificationService verifications;
    private final TaxAuthorityLookupPort lookup;
    private final TaxVerificationProperties config;
    private record Bucket(Instant start, int count) {}
    private final Map<String, Bucket> limits = new LinkedHashMap<>();
    private final Clock clock;
    @org.springframework.beans.factory.annotation.Autowired
    public TaxVerificationAssessmentService(UserRepository users, AuthorizationPolicy access, SchoolDelegationAccess delegations,
        VerificationService verifications, TaxAuthorityLookupPort lookup, TaxVerificationProperties config) {
        this(users, access, delegations, verifications, lookup, config, Clock.systemUTC());
    }
    TaxVerificationAssessmentService(UserRepository users, AuthorizationPolicy access, SchoolDelegationAccess delegations,
        VerificationService verifications, TaxAuthorityLookupPort lookup, TaxVerificationProperties config, Clock clock) {
        this.users = users; this.access = access; this.delegations = delegations; this.verifications = verifications;
        this.lookup = lookup; this.config = config; this.clock = clock;
    }
    public TaxAssessmentView lookupForEnterprise(Authentication auth, String organizationId, String raw) {
        String actor = actor(auth), org = uuid(organizationId);
        if (!access.hasOrganization(auth, org, Role.ENTERPRISE, "enterprise_verification:enterprise:manage")) throw failure(403, "ACCESS_DENIED");
        rateLimit(org + ':' + actor);
        var result = assess(raw, null, null);
        actor(auth);
        if (!access.hasOrganization(auth, org, Role.ENTERPRISE, "enterprise_verification:enterprise:manage")) throw failure(403, "ACCESS_DENIED");
        return result;
    }
    public TaxAssessmentView assessForSchool(Authentication auth, String schoolOrgId, String verificationId) {
        String actor = actor(auth), school = uuid(schoolOrgId);
        delegations.require(auth, school, null, "enterprise_verification:school:review");
        // Read transaction ends before remote I/O. This method enforces DRAFT privacy and submitted-snapshot semantics.
        var view = verifications.detail(auth, school, uuid(verificationId), true);
        rateLimit(school + ':' + actor);
        var result = assess(view.data().registrationCode(), view.data().registeredName(), view.data().address());
        // Recheck authorization and version after slow I/O; never return a stale/private school snapshot.
        actor(auth); delegations.require(auth, school, null, "enterprise_verification:school:review");
        var current = verifications.detail(auth, school, uuid(verificationId), true);
        if (current.version() != view.version()) throw failure(409, "VERSION_CONFLICT");
        return result;
    }
    TaxAssessmentView assess(String raw,String name,String address) {return new TaxAssessmentEngine(lookup,clock).assess(raw,name,address);}
    private String actor(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof AppPrincipal principal)
            || users.findById(principal.userId()).filter(u -> u.status == AccountStatus.ACTIVE && u.securityVersion == principal.securityVersion()).isEmpty())
            throw failure(401, "SESSION_EXPIRED");
        return ((AppPrincipal) auth.getPrincipal()).userId();
    }
    private synchronized void rateLimit(String key) {
        Instant now = clock.instant();
        limits.entrySet().removeIf(e -> !now.isBefore(e.getValue().start().plusSeconds(60)));
        Bucket bucket = limits.get(key);
        if (bucket != null && bucket.count() >= config.rateLimitPerMinute())
            throw new OperationFailure(429, "RATE_LIMITED", "Tra cứu quá nhanh. Vui lòng thử lại sau.", (int) Math.max(1, 60 - Duration.between(bucket.start(), now).getSeconds()));
        if (bucket == null && limits.size() >= 10000) throw new OperationFailure(429, "RATE_LIMITED", "Hệ thống tra cứu đang bận. Vui lòng thử lại sau.", 60);
        limits.put(key, bucket == null ? new Bucket(now, 1) : new Bucket(bucket.start(), bucket.count() + 1));
    }
    private static String uuid(String value) {
        if (value == null || !value.matches(vn.utbridora.auth.modules.cooperation.api.CooperationDtos.UUID_PATTERN)) throw failure(400, "SCHEMA_VALIDATION");
        return value.toLowerCase(Locale.ROOT);
    }
    private static OperationFailure failure(int status, String code) { return new OperationFailure(status, code, "Không thể tra cứu trong phạm vi hiện tại.", null); }
}
