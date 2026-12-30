package vn.utbridora.auth;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;

class Qa30DelegationCandidatesIT extends Qa30Fixture {
    private T3OperationsIT.Browser staff;

    @BeforeEach void grantReadScope() throws Exception {
        f.jdbc.update("INSERT IGNORE INTO school_delegation_permissions VALUES(?,'school:delegation:manage')", f.sd);
        staff = f.login(f.staff, null);
    }

    private String candidate(String org, String name) {
        var user = f.user(Role.SCHOOL_STAFF, org);
        f.jdbc.update("UPDATE users SET display_name=? WHERE id=?", name, user.id);
        return user.id;
    }

    private String path(String search, int page, int size) {
        return "/school/school-delegations/candidates?termId=" + f.term
            + "&search=" + URLEncoder.encode(search, StandardCharsets.UTF_8) + "&page=" + page + "&size=" + size;
    }

    private JsonNode result(String search, int page, int size) throws Exception {
        return expect(get(staff, path(search, page, size), null), 200);
    }

    @Test void DC01_searchTreatsPercentAndUnderscoreAsLiteral() throws Exception {
        String percent = candidate(f.school, "QA-DC-percent%-tail");
        String underscore = candidate(f.school, "QA-DC-under_-tail");
        candidate(f.school, "QA-DC-percentZZ-tail");
        candidate(f.school, "QA-DC-underX-tail");
        assertEquals(List.of(percent), values(result("percent%-", 0, 10).get("content"), "userId"));
        assertEquals(List.of(underscore), values(result("under_-", 0, 10).get("content"), "userId"));
    }

    @Test void DC02_duplicateNamesUseStableUserIdTieBreak() throws Exception {
        var ids = List.of(candidate(f.school, "QA-DC-tie"), candidate(f.school, "QA-DC-tie"),
            candidate(f.school, "QA-DC-tie")).stream().sorted().toList();
        for (int page = 0; page < ids.size(); page++) {
            var view = result("QA-DC-tie", page, 1);
            assertEquals(3, view.get("totalElements").asInt());
            assertEquals(List.of(ids.get(page)), values(view.get("content"), "userId"));
        }
    }

    @Test void DC03_pickerExcludesInactiveSuspendedCallerAndOtherSchool() throws Exception {
        var yes = candidate(f.school, "QA-DC-visible-a");
        var another = candidate(f.school, "QA-DC-visible-b");
        var inactive = candidate(f.school, "QA-DC-visible-c");
        var suspended = candidate(f.school, "QA-DC-visible-d");
        candidate(f.org(vn.utbridora.auth.organization.Organization.Type.UNIVERSITY), "QA-DC-visible-e");
        f.jdbc.update("UPDATE memberships SET active=false WHERE user_id=?", inactive);
        f.jdbc.update("UPDATE users SET status='SUSPENDED' WHERE id=?", suspended);
        f.jdbc.update("UPDATE users SET display_name='QA-DC-visible-caller' WHERE id=?", f.staff.id);
        assertEquals(List.of(yes, another), values(result("QA-DC-visible-", 0, 10).get("content"), "userId"));
    }

    @Test void DC04_deactivatingCandidateMembershipRefreshesCountWithoutChangingCallerScope() throws Exception {
        var id = candidate(f.school, "QA-DC-revoke");
        assertEquals(List.of(id), values(result("QA-DC-revoke", 0, 10).get("content"), "userId"));
        f.jdbc.update("UPDATE memberships SET active=false WHERE user_id=? AND organization_id=?", id, f.school);
        var view = result("QA-DC-revoke", 0, 10);
        assertEquals(0, view.get("totalElements").asInt());
        assertTrue(view.get("content").isEmpty());
        assertEquals(Boolean.TRUE, f.jdbc.queryForObject("SELECT active FROM school_delegations WHERE id=?", Boolean.class, f.sd));
    }

    @Test void DC05_searchAcceptsLimitAndRejectsOneMoreCharacter() throws Exception {
        assertTrue(result("x".repeat(150), 0, 10).get("content").isEmpty());
        rejection(get(staff, path("x".repeat(151), 0, 10), null), 400, "SCHEMA_VALIDATION");
    }
}
