package vn.utbridora.auth.api;

import jakarta.validation.Valid;
import org.springframework.data.domain.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.api.ApiDtos.*;
import vn.utbridora.auth.audit.*;
import vn.utbridora.auth.authorization.MembershipService;
import vn.utbridora.auth.core.AccountLifecycleService;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.tokens.AccountTokenService;
import vn.utbridora.auth.user.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final OrganizationRepository organizations;
    private final AccountTokenService tokens;
    private final AccountLifecycleService lifecycle;
    private final MembershipService membershipService;
    private final AuditService audit;
    private final AuditRepository auditRepository;
    private final UserRepository users;
    private final JdbcTemplate jdbc;

    public AdminController(OrganizationRepository organizations, AccountTokenService tokens,
            AccountLifecycleService lifecycle, MembershipService membershipService,
            AuditService audit, AuditRepository auditRepository, UserRepository users, JdbcTemplate jdbc) {
        this.organizations = organizations;
        this.tokens = tokens;
        this.lifecycle = lifecycle;
        this.membershipService = membershipService;
        this.audit = audit;
        this.auditRepository = auditRepository;
        this.users = users;
        this.jdbc = jdbc;
    }

    private static String actor(Authentication a) {
        return ((AppPrincipal) a.getPrincipal()).userId();
    }

    @org.springframework.transaction.annotation.Transactional
    @PostMapping("/organizations")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'organization:admin:create')")
    public Organization createOrganization(Authentication auth, @Valid @RequestBody CreateOrganization body) {
        Organization o = new Organization();
        o.name = body.name().trim();
        o.type = body.type();
        o.status = Organization.Status.PENDING;
        Organization stored = organizations.save(o);
        audit.write(actor(auth), "ORG_CREATED", "organization", stored.id, "SUCCESS");
        return stored;
    }

    @PostMapping("/invitations")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'membership:admin:write')")
    public Message invite(Authentication auth, @Valid @RequestBody CreateInvitation body) {
        tokens.invite(actor(auth), body.email(), body.role(), body.organizationId());
        return new Message("Invitation queued for delivery");
    }

    @PostMapping("/memberships")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'membership:admin:write')")
    public Message grant(Authentication auth, @Valid @RequestBody ChangeMembership body) {
        membershipService.grant(actor(auth), body.userId(), body.role(), body.organizationId());
        return new Message("Membership granted; existing sessions revoked");
    }

    @DeleteMapping("/memberships")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'membership:admin:write')")
    public Message revokeMembership(Authentication auth, @Valid @RequestBody ChangeMembership body) {
        membershipService.revoke(actor(auth), body.userId(), body.role(), body.organizationId());
        return new Message("Membership revoked; existing sessions revoked");
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'audit:global:read')")
    public Page<AuditLogView> auditLogs(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String actorId,
            @RequestParam(required = false) String organizationId,
            @RequestParam(required = false) String demandId,
            @RequestParam(required = false) String result,
            @RequestParam(required = false) java.time.Instant from,
            @RequestParam(required = false) java.time.Instant until) {
        if (page < 0 || page > 10000 || size < 1 || size > 100)
            throw new IllegalArgumentException("Invalid pagination");
        PageRequest paging = AdminReadController.page(page, size, "createdAt");
        // Restrict filters to indexed/known fields; no free-form SQL or raw request
        // payloads.
        if (action != null && !action.matches("[A-Z0-9_]{1,90}"))
            throw new IllegalArgumentException("Invalid action filter");
        if (actorId != null && !actorId.matches("[0-9a-fA-F-]{36}"))
            throw new IllegalArgumentException("Invalid actor filter");
        if (organizationId != null && !organizationId.matches("[0-9a-fA-F-]{36}"))
            throw new IllegalArgumentException("Invalid organization filter");
        if (demandId != null && !demandId.matches("[0-9a-fA-F-]{36}"))
            throw new IllegalArgumentException("Invalid demand filter");
        if (result != null && !java.util.Set.of("SUCCESS", "FAILURE", "DENIED").contains(result))
            throw new IllegalArgumentException("Invalid result filter");
        if (from != null && until != null && !from.isBefore(until))
            throw new IllegalArgumentException("Invalid time range");
        org.springframework.data.jpa.domain.Specification<AuditLog> filter = (root, query, cb) -> cb.conjunction();
        if (action != null)
            filter = filter.and((root, query, cb) -> cb.equal(root.get("action"), action));
        if (actorId != null)
            filter = filter.and((root, query, cb) -> cb.equal(root.get("actorId"), actorId));
        if (organizationId != null)
            filter = filter.and((root, query, cb) -> cb.equal(root.get("organizationId"), organizationId));
        if (demandId != null)
            filter = filter.and((root, query, cb) -> cb.equal(root.get("demandId"), demandId));
        if (result != null)
            filter = filter.and((root, query, cb) -> cb.equal(root.get("result"), result));
        if (from != null)
            filter = filter.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("createdAt"), from));
        if (until != null)
            filter = filter.and((root, query, cb) -> cb.lessThan(root.get("createdAt"), until));
        Page<AuditLog> found = auditRepository.findAll(filter, paging);
        return found.map(AuditLogView::from);
    }

    public record MatchingStatistics(long totalExecutions,long distinctActors,java.time.Instant firstExecutionAt,
                                     java.time.Instant lastExecutionAt) {}

    public record MatchingDemandOption(String id, String title) {}

    @GetMapping("/matching-statistics/demands")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'audit:global:read')")
    public java.util.List<MatchingDemandOption> matchingStatisticsDemands() {
        return jdbc.query("SELECT id, COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(data_json,'$.title')),''), CONCAT('Nhu cầu ', LEFT(id,8))) AS title " +
                "FROM demands WHERE soft_deleted_at IS NULL ORDER BY title,id LIMIT 500",
                (row, n) -> new MatchingDemandOption(row.getString("id"), row.getString("title")));
    }

    @GetMapping("/matching-statistics")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'audit:global:read')")
    public MatchingStatistics matchingStatistics(@RequestParam(required = false) String demandId,
            @RequestParam(required = false) java.time.Instant from,
            @RequestParam(required = false) java.time.Instant until) {
        if (demandId != null && !demandId.matches("[0-9a-fA-F-]{36}"))
            throw new IllegalArgumentException("Invalid demand filter");
        if (from != null && until != null && !from.isBefore(until))
            throw new IllegalArgumentException("Invalid time range");
        var sql = new StringBuilder("SELECT COUNT(*) AS total_executions, COUNT(DISTINCT actor_id) AS distinct_actors, MIN(created_at) AS first_execution_at, MAX(created_at) AS last_execution_at FROM audit_logs WHERE action='MATCH_RUN_COMPLETED'");
        var args = new java.util.ArrayList<Object>();
        if (demandId != null) { sql.append(" AND demand_id=?"); args.add(demandId); }
        if (from != null) { sql.append(" AND created_at>=?"); args.add(java.sql.Timestamp.from(from)); }
        if (until != null) { sql.append(" AND created_at<?"); args.add(java.sql.Timestamp.from(until)); }
        return jdbc.queryForObject(sql.toString(), (row,n) -> new MatchingStatistics(
            row.getLong("total_executions"),row.getLong("distinct_actors"),
            row.getTimestamp("first_execution_at")==null?null:row.getTimestamp("first_execution_at").toInstant(),
            row.getTimestamp("last_execution_at")==null?null:row.getTimestamp("last_execution_at").toInstant()),args.toArray());
    }

    @PatchMapping("/users/{id}/revoke-sessions")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'account:admin:revoke')")
    public Message revokeSessions(Authentication auth, @PathVariable String id) {
        lifecycle.revokeSessions(actor(auth), id);
        return new Message("Existing sessions will be rejected on their next request");
    }

    @PatchMapping("/users/{id}/status")
    @PreAuthorize("@authorizationPolicy.hasGlobal(authentication, 'account:admin:status')")
    public Message status(Authentication auth, @PathVariable String id, @Valid @RequestBody UpdateStatus body) {
        lifecycle.transition(actor(auth), id, body.status(), body.reasonCode());
        return new Message("Account status updated and audited");
    }
}
