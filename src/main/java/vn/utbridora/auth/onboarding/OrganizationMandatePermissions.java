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

/** Changes a current mandate ceiling without changing its holder, scope, validity or source application. */
@Component
class OrganizationMandatePermissions {
    private final JdbcTemplate jdbc;
    private final OrganizationAuthority authority;
    private final OrganizationMandateExecution execution;

    OrganizationMandatePermissions(JdbcTemplate jdbc, OrganizationAuthority authority,OrganizationMandateExecution execution) {
        this.execution=execution;
        this.jdbc = jdbc;
        this.authority = authority;
    }

    record Amendment(Set<String> permissions, Set<String> profileFields,OrganizationMandateExecution.Plan direct) {}

    Amendment validate(Map<String, Object> mandate, JsonNode payload) {
        return validate(mandate, payload, false);
    }

    Amendment validateAmendment(Map<String, Object> mandate, JsonNode payload) {
        return validate(mandate, payload, true);
    }

    private Amendment validate(Map<String, Object> mandate, JsonNode payload, boolean replace) {
        OrganizationApplications.requireVersion(mandate, payload);
        if (!authority.effective(mandate)) throw failure(409, "STATE_CONFLICT");

        boolean school = "SCHOOL_PRIMARY".equals(mandate.get("kind"));
        Set<String> addedPermissions = values(payload.get("permissionCodes"));
        Set<String> addedFields = values(payload.get("profileReadFields"));
        Set<String> previousPermissions = values(stored(mandate.get("permission_ceiling_json").toString()));
        Set<String> previousFields = values(stored(mandate.get("profile_field_ceiling_json").toString()));
        String role = school ? "SCHOOL_STAFF" : "ENTERPRISE";
        for (String permission : addedPermissions) {
            if (!(OrganizationMandatePermissionCatalog.allowed(school).contains(permission)
                    || replace && previousPermissions.contains(permission))
                || jdbc.queryForObject("SELECT COUNT(*) FROM role_permissions WHERE role=? AND permission_code=? FOR SHARE",
                    Long.class, role, permission) != 1) {
                throw failure(422, "MANDATE_PLAN_INVALID");
            }
        }
        if (!OrganizationAuthority.FIELDS.containsAll(addedFields) || !school && !addedFields.isEmpty()) {
            throw failure(422, "MANDATE_PLAN_INVALID");
        }

        Set<String> permissions = replace ? addedPermissions : new TreeSet<>(previousPermissions);
        Set<String> fields = replace ? addedFields : new TreeSet<>(previousFields);
        if (!replace) { permissions.addAll(addedPermissions); fields.addAll(addedFields); }
        var direct=execution.validate(school,payload,mandate);
        boolean directChanged=!direct.permissions().equals(OrganizationMandateExecution.values(mandate.get("direct_permissions_json")))||!direct.fields().equals(OrganizationMandateExecution.values(mandate.get("direct_profile_fields_json")))||!direct.scope().equals(mandate.getOrDefault("direct_scope","NONE"))||direct.configured()!=Boolean.TRUE.equals(mandate.get("direct_configured"));
        boolean permissionsChanged = !permissions.equals(previousPermissions);
        boolean fieldsChanged = !fields.equals(previousFields);
        if ((!permissionsChanged && !fieldsChanged && !directChanged)
            || permissions.contains("student_profile:school:read") == fields.isEmpty()) {
            throw failure(422, "MANDATE_PLAN_INVALID");
        }
        return new Amendment(permissions, fields,direct);
    }

    void apply(String checker, Map<String, Object> mandate, JsonNode payload, String decisionId) {
        apply(checker, mandate, payload, decisionId, false);
    }

    void applyAmendment(String checker, Map<String, Object> mandate, JsonNode payload, String decisionId) {
        apply(checker, mandate, payload, decisionId, true);
    }

    private void apply(String checker, Map<String, Object> mandate, JsonNode payload, String decisionId, boolean replace) {
        Amendment amendment = validate(mandate, payload, replace);
        String id = mandate.get("id").toString();
        long version = ((Number) mandate.get("version")).longValue();
        if (jdbc.update("""
            UPDATE organization_mandates
            SET permission_ceiling_json=?, profile_field_ceiling_json=?, version=version+1
            WHERE id=? AND version=? AND state='ACTIVE'
            """, encode(amendment.permissions()), encode(amendment.profileFields()), id, version) != 1) {
            throw failure(409, "VERSION_CONFLICT");
        }
        execution.apply(id,amendment.direct());
        authority.invalidate(replace ? jdbc.queryForList("SELECT DISTINCT user_id FROM memberships WHERE organization_id=? ORDER BY user_id",
            String.class, mandate.get("organization_id")) : List.of(mandate.get("subject_user_id").toString()));
        authority.event(checker, replace ? "ORG_MANDATE_PERMISSIONS_AMENDED" : "ORG_MANDATE_PERMISSIONS_ADDED", id,
            mandate.get("organization_id").toString(), Map.of("version", version + 1, "decisionId", decisionId,
                "directPermissionCodes",amendment.direct().permissions(),"directProfileReadFields",amendment.direct().fields(),"directScope",amendment.direct().scope(),
                "addedPermissionCodes", amendment.permissions().stream().filter(code -> !values(stored(mandate.get("permission_ceiling_json").toString())).contains(code)).sorted().toList(),
                "removedPermissionCodes", values(stored(mandate.get("permission_ceiling_json").toString())).stream().filter(code -> !amendment.permissions().contains(code)).sorted().toList(),
                "addedProfileFields", amendment.profileFields().stream().filter(field -> !values(stored(mandate.get("profile_field_ceiling_json").toString())).contains(field)).sorted().toList(),
                "removedProfileFields", values(stored(mandate.get("profile_field_ceiling_json").toString())).stream().filter(field -> !amendment.profileFields().contains(field)).sorted().toList()));
    }

    private static Set<String> values(JsonNode array) {
        var result = new TreeSet<String>();
        array.forEach(item -> result.add(item.asString()));
        return result;
    }
}
