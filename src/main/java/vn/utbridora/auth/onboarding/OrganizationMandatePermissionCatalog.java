package vn.utbridora.auth.onboarding;

import java.util.HashSet;
import java.util.Set;

/** Explicit mandate ceilings. None of these entries grants an account or a term delegation. */
public final class OrganizationMandatePermissionCatalog {
    private OrganizationMandatePermissionCatalog() {}
    public static final Set<String> PARTNER = Set.of(
        "partner:profile:manage", "partner:directory:read", "partner:connection:manage");
    public static final Set<String> ENTERPRISE = Set.of(
        "SCREENING_MANAGE", "SCREENING_DELEGATE", "SCREENING_TEMPLATE_MANAGE", "SCREENING_INTERVIEW", "SCREENING_ASSESS",
        "FREELANCE_PROJECT_MANAGE", "FREELANCE_PROJECT_DELEGATE");
    public static final Set<String> SCHOOL = Set.of(
        "schoolRosterImport:manage", "school:delegation:manage", "t3:coordinator:confirm",
        "student_profile:school:read", "enterprise_verification:school:review", "cooperation:school:review",
        "t5:proposal:manage", "opportunity:school:publish", "student:preference:school:review",
        "matching:run:execute", "matching:school:detail_read", "matching:school:nominate",
        "student:eligibility:school:approve", "student_profile:share:school:manage", "placement:school:write",
        "t3:workspace:read", "t3:grades:publish", "t3:result_policy:manage", "t3:coordination:manage",
        "t3:enterprise_quality:school:write", "t3:cases:close", "matching:school:advisory_read",
        "matching:school:advisory_manage", "PROJECT_REVIEW", "PROJECT_CANCELLATION_RESOLVE");

    public static Set<String> allowed(boolean school) {
        var result = new HashSet<>(PARTNER);
        result.addAll(school ? SCHOOL : ENTERPRISE);
        return Set.copyOf(result);
    }
}
