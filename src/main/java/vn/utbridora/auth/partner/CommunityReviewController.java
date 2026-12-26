package vn.utbridora.auth.partner;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import static vn.utbridora.auth.operations.WorkflowValues.failure;

@RestController
@RequestMapping("/api/v1")
public class CommunityReviewController {
    private static final String REVIEW_PERMISSION =
        "@authorizationPolicy.hasGlobal(authentication, 'organization:admin:review')";
    private static final int PAGE_SIZE = 20;
    enum Status { PENDING, PUBLISHED, REJECTED }
    enum Decision { PUBLISH, REJECT, HIDE }
    public record PublicReview(Role audience, String publicName, int rating, String message) {}
    public record Review(String id, Role audience, String organizationId, String publicName,
                         int rating, String message, Status status, long version) {}
    public record Attribution(Role audience, String organizationId, String publicName) {}
    public record OwnReview(List<Attribution> attributions, Review review) {}
    public record Queue(List<Review> items, boolean hasNext) {}
    public record Submission(@NotNull Role audience, UUID organizationId, @NotNull @Min(1) @Max(5) Integer rating,
                             @NotBlank @Size(max = 240) String message) {}
    public record Moderation(@NotNull Decision decision, @NotNull @Min(1) Long version) {}

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final OrganizationAuthority organizationAuthority;
    private final WorkspaceAuthority workspaceAuthority;

    public CommunityReviewController(JdbcTemplate jdbc, AuditService audit,
                                     OrganizationAuthority organizationAuthority, WorkspaceAuthority workspaceAuthority) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.organizationAuthority = organizationAuthority;
        this.workspaceAuthority = workspaceAuthority;
    }

    @GetMapping("/community-reviews")
    public List<PublicReview> publicReviews() {
        return jdbc.query("""
            SELECT audience, public_name, rating, message FROM partner_community_reviews
            WHERE review_status = 'PUBLISHED' ORDER BY published_at DESC, id DESC LIMIT 100
            """, (row, n) -> new PublicReview(Role.valueOf(row.getString("audience")), row.getString("public_name"),
                row.getInt("rating"), row.getString("message")));
    }

    @GetMapping("/community-reviews/mine")
    @Transactional
    public OwnReview mine(Authentication actor) {
        String userId = userId(actor);
        return new OwnReview(attributions(actor, userId), ownReview(userId));
    }

    @PostMapping("/community-reviews/mine")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Transactional
    public Review submit(Authentication actor, @Valid @RequestBody Submission input) {
        String userId = userId(actor);
        jdbc.queryForObject("SELECT id FROM users WHERE id = ? FOR UPDATE", String.class, userId);
        String organizationId = Objects.toString(input.organizationId(), null);
        Attribution attribution = attributions(actor, userId).stream()
            .filter(candidate -> candidate.audience() == input.audience()
                && Objects.equals(candidate.organizationId(), organizationId))
            .findFirst().orElseThrow(() -> failure(403, "ACCESS_DENIED"));
        String message = input.message().strip();
        if (message.length() < 5) throw failure(400, "INVALID_REQUEST");

        int updated = jdbc.update("""
            UPDATE partner_community_reviews
            SET audience = ?, organization_id = ?, public_name = ?, rating = ?, message = ?, review_status = 'PUBLISHED',
                submitted_at = UTC_TIMESTAMP(6), published_at = UTC_TIMESTAMP(6), version = version + 1
            WHERE user_id = ? AND review_status = 'REJECTED'
            """, input.audience().name(), organizationId, attribution.publicName(), input.rating(), message, userId);
        if (updated == 0) {
            try {
                jdbc.update("""
                    INSERT INTO partner_community_reviews
                        (id,user_id,audience,organization_id,public_name,rating,message,review_status,submitted_at,published_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
                    """, UUID.randomUUID().toString(), userId, input.audience().name(),
                    organizationId, attribution.publicName(), input.rating(), message);
            } catch (DuplicateKeyException duplicate) {
                throw failure(409, "COMMUNITY_REVIEW_EXISTS");
            }
        }
        Review review = ownReview(userId);
        if (review == null) throw new IllegalStateException("Community review not found after submit");
        audit.write(userId, "COMMUNITY_REVIEW_SUBMITTED", "community_review", review.id(), "SUCCESS");
        return review;
    }

    @GetMapping("/admin/community-reviews")
    @PreAuthorize(REVIEW_PERMISSION)
    public Queue queue(@RequestParam(defaultValue = "PUBLISHED") Status status,
                       @RequestParam(required = false) Integer rating,
                       @RequestParam(required = false) Role audience,
                       @RequestParam(defaultValue = "0") int page) {
        if (page < 0 || page > 10000) throw failure(400, "INVALID_REQUEST");
        if (rating != null && (rating < 1 || rating > 5)) throw failure(400, "INVALID_REQUEST");
        StringBuilder sql = new StringBuilder("""
            SELECT id,audience,organization_id,public_name,rating,message,review_status,version
            FROM partner_community_reviews WHERE review_status = ?
            """);
        var args = new java.util.ArrayList<Object>();
        args.add(status.name());
        if (rating != null) {
            sql.append(" AND rating = ?");
            args.add(rating);
        }
        if (audience != null) {
            sql.append(" AND audience = ?");
            args.add(audience.name());
        }
        sql.append(" ORDER BY submitted_at DESC, id DESC LIMIT ? OFFSET ?");
        args.add(PAGE_SIZE + 1);
        args.add(page * PAGE_SIZE);
        List<Review> reviews = jdbc.query(sql.toString(), CommunityReviewController::review, args.toArray());
        return new Queue(reviews.stream().limit(PAGE_SIZE).toList(), reviews.size() > PAGE_SIZE);
    }

    @PostMapping("/admin/community-reviews/{id}/decision")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(REVIEW_PERMISSION)
    @Transactional
    public void moderate(Authentication actor, @PathVariable UUID id, @Valid @RequestBody Moderation input) {
        Status next = input.decision() == Decision.PUBLISH ? Status.PUBLISHED : Status.REJECTED;
        int updated;
        if (input.decision() == Decision.PUBLISH) {
            updated = jdbc.update("""
                UPDATE partner_community_reviews SET review_status = 'PUBLISHED', version = version + 1,
                    published_at = UTC_TIMESTAMP(6)
                WHERE id = ? AND review_status IN ('PENDING', 'REJECTED') AND version = ? AND user_id <> ?
                """, id.toString(), input.version(), userId(actor));
        } else {
            Status required = input.decision() == Decision.HIDE ? Status.PUBLISHED : Status.PENDING;
            updated = jdbc.update("""
                UPDATE partner_community_reviews SET review_status = ?, version = version + 1,
                    published_at = NULL
                WHERE id = ? AND review_status = ? AND version = ? AND user_id <> ?
                """, next.name(), id.toString(), required.name(), input.version(), userId(actor));
        }
        if (updated != 1) throw failure(409, "CONFLICT");
        audit.write(userId(actor), "COMMUNITY_REVIEW_" + input.decision().name(), "community_review", id.toString(), "SUCCESS");
    }

    private List<Attribution> attributions(Authentication actor, String userId) {
        List<Attribution> candidates = jdbc.query("""
            SELECT DISTINCT m.role AS audience,
                CASE WHEN m.role = 'STUDENT' THEN NULL ELSE o.id END AS organization_id,
                CASE WHEN m.role = 'STUDENT' THEN u.display_name ELSE o.name END AS public_name
            FROM memberships m JOIN users u ON u.id = m.user_id JOIN organizations o ON o.id = m.organization_id
            WHERE m.user_id = ? AND m.active = true AND (
                (m.role IN ('STUDENT', 'SCHOOL_STAFF') AND o.type = 'UNIVERSITY')
                OR (m.role = 'ENTERPRISE' AND o.type = 'ENTERPRISE')
            )
            ORDER BY audience, public_name, organization_id
            """, (row, n) -> new Attribution(Role.valueOf(row.getString("audience")),
                row.getString("organization_id"), row.getString("public_name")), userId);
        if (candidates.stream().noneMatch(candidate -> candidate.organizationId() != null)) return candidates;

        Set<String> primary = organizationAuthority.effectivePrimaryOrganizations(actor);
        Set<String> assignedEnterprises = candidates.stream().anyMatch(candidate -> candidate.audience() == Role.ENTERPRISE)
            ? workspaceAuthority.assignments(actor).stream()
                .filter(assignment -> assignment.kind().equals("HR"))
                .map(assignment -> assignment.scope().enterpriseOrgId()).collect(Collectors.toSet())
            : Set.of();
        return candidates.stream().filter(candidate ->
            candidate.audience() == Role.STUDENT
                || primary.contains(candidate.organizationId())
                || candidate.audience() == Role.ENTERPRISE && assignedEnterprises.contains(candidate.organizationId())
        ).toList();
    }

    private Review ownReview(String userId) {
        return jdbc.query("""
            SELECT id,audience,organization_id,public_name,rating,message,review_status,version
            FROM partner_community_reviews WHERE user_id = ?
            """, CommunityReviewController::review, userId).stream().findFirst().orElse(null);
    }

    private static Review review(java.sql.ResultSet row, int n) throws java.sql.SQLException {
        return new Review(row.getString("id"), Role.valueOf(row.getString("audience")),
            row.getString("organization_id"), row.getString("public_name"), row.getInt("rating"),
            row.getString("message"), Status.valueOf(row.getString("review_status")), row.getLong("version"));
    }

    private static String userId(Authentication actor) {
        return ((AppPrincipal) actor.getPrincipal()).userId();
    }
}
