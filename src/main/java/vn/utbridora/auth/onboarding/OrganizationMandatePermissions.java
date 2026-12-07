package vn.utbridora.auth.onboarding;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import static vn.utbridora.auth.onboarding.OrganizationJson.encode;
import static vn.utbridora.auth.onboarding.OrganizationJson.stored;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Adds to a current mandate without replacing it or changing the application that issued it. */
@Component
class OrganizationMandatePermissions {
    private static final Set<String> PARTNER = Set.of(
        "partner:profile:manage", "partner:directory:read", "partner:connection:manage");
    private static final Set<String> SCHOOL = Set.of(
        "schoolRosterImport:manage", "school:delegation:manage", "t3:coordinator:confirm",
        "student_profile:school:read", "enterprise_verification:school:review", "cooperation:school:review",
        "t5:proposal:manage", "opportunity:school:publish", "student:preference:school:review",
        "matching:run:execute", "matching:school:detail_read", "matching:school:nominate",
        "student:eligibility:school:approve", "student_profile:share:school:manage", "placement:school:write");

    private final JdbcTemplate jdbc;
    private final OrganizationAuthority authority;

    OrganizationMandatePermissions(JdbcTemplate jdbc, OrganizationAuthority authority) {
        this.jdbc = jdbc;
        this.authority = authority;
    }

    record Amendment(Set<String> permissions, Set<String> profileFields) {}

    Amendment validate(Map<String, Object> mandate, JsonNode payload) {
        OrganizationApplications.requireVersion(mandate, payload);
        if (!authority.effective(mandate)) throw failure(409, "STATE_CONFLICT");

        boolean school = "SCHOOL_PRIMARY".equals(mandate.get("kind"));
        Set<String> addedPermissions = values(payload.get("permissionCodes"));
        Set<String> addedFields = values(payload.get("profileReadFields"));
        String role = school ? "SCHOOL_STAFF" : "ENTERPRISE";
        for (String permission : addedPermissions) {
            if (!(PARTNER.contains(permission) || school && SCHOOL.contains(permission))
                || jdbc.queryForObject("SELECT COUNT(*) FROM role_permissions WHERE role=? AND permission_code=? FOR SHARE",
                    Long.class, role, permission) != 1) {
                throw failure(422, "MANDATE_PLAN_INVALID");
            }
        }
        if (!OrganizationAuthority.FIELDS.containsAll(addedFields) || !school && !addedFields.isEmpty()) {
            throw failure(422, "MANDATE_PLAN_INVALID");
        }

        Set<String> permissions = values(stored(mandate.get("permission_ceiling_json").toString()));
        Set<String> fields = values(stored(mandate.get("profile_field_ceiling_json").toString()));
        boolean permissionsChanged = permissions.addAll(addedPermissions);
        boolean fieldsChanged = fields.addAll(addedFields);
        if ((!permissionsChanged && !fieldsChanged)
            || permissions.contains("student_profile:school:read") == fields.isEmpty()) {
            throw failure(422, "MANDATE_PLAN_INVALID");
        }
        return new Amendment(permissions, fields);
    }

    void apply(String checker, Map<String, Object> mandate, JsonNode payload, String decisionId) {
        Amendment amendment = validate(mandate, payload);
        String id = mandate.get("id").toString();
        long version = ((Number) mandate.get("version")).longValue();
        if (jdbc.update("""
            UPDATE organization_mandates
            SET permission_ceiling_json=?, profile_field_ceiling_json=?, version=version+1
            WHERE id=? AND version=? AND state='ACTIVE'
            """, encode(amendment.permissions()), encode(amendment.profileFields()), id, version) != 1) {
            throw failure(409, "VERSION_CONFLICT");
        }
        authority.invalidate(List.of(mandate.get("subject_user_id").toString()));
        authority.event(checker, "ORG_MANDATE_PERMISSIONS_ADDED", id, mandate.get("organization_id").toString(),
            Map.of("version", version + 1, "decisionId", decisionId));
    }

    private static Set<String> values(JsonNode array) {
        var result = new TreeSet<String>();
        array.forEach(item -> result.add(item.asString()));
        return result;
    }
}
