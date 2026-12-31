package vn.utbridora.auth.screening;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ScreeningOptionsCursorRegressionTest {

    @Test
    void delegationUsesDistinctCursorKindsWithinVarchar20ColumnLimit() {
        String actorId = UUID.randomUUID().toString();
        String planId = UUID.randomUUID().toString();
        String enterpriseId = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String termId = UUID.randomUUID().toString();
        String mandateId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ScreeningAuthority authority = mock(ScreeningAuthority.class);
        ScreeningStore store = spy(new ScreeningStore(jdbc, authority, null, null, null));
        CollaborationPageCursors cursors = mock(CollaborationPageCursors.class);

        Map<String, Object> plan = Map.of(
            "id", planId,
            "enterprise_org_id", enterpriseId,
            "school_org_id", schoolId,
            "term_id", termId,
            "closes_at", Timestamp.from(Instant.now().plusSeconds(3600))
        );
        Map<String, Object> root = Map.of(
            "id", mandateId,
            "permission_ceiling_json", "[\"SCREENING_MANAGE\",\"SCREENING_INTERVIEW\",\"SCREENING_ASSESS\"]",
            "valid_from", Timestamp.from(Instant.now().minusSeconds(60)),
            "valid_until", Timestamp.from(Instant.now().plusSeconds(7200))
        );

        doReturn(plan).when(store).plan(planId);
        when(authority.mandate(any(), eq(enterpriseId), eq(schoolId), eq("SCREENING_DELEGATE"))).thenReturn(root);

        List<Map<String, Object>> people = List.of(
            new HashMap<>(Map.of("id", "u1", "display_name", "User 1", "email", "u1@ut.edu.vn")),
            new HashMap<>(Map.of("id", "u2", "display_name", "User 2", "email", "u2@ut.edu.vn"))
        );
        List<Map<String, Object>> grants = new ArrayList<>(List.of(
            grant("g1", "u1", "[\"MANAGE\"]", actorId, mandateId, "User 1", "u1@ut.edu.vn"),
            grant("g2", "u2", "[\"ASSESS\"]", actorId, mandateId, "User 2", "u2@ut.edu.vn")
        ));

        when(jdbc.queryForList(contains("FROM users u JOIN memberships m"), any(Object[].class))).thenReturn(new ArrayList<>(people));
        when(jdbc.queryForList(contains("FROM screening_assignments g"), any(Object[].class))).thenReturn(new ArrayList<>(grants));
        when(jdbc.queryForMap(contains("AS enterpriseName"), any(Object[].class)))
            .thenReturn(Map.of("enterpriseName", "Ent", "schoolName", "Sch", "termCode", "2026-HK1"));
        when(cursors.anchor(any(), anyString(), eq(planId), eq(""), any())).thenReturn(null);
        when(cursors.next(any(), anyString(), eq(planId), eq(""), anyString())).thenReturn(UUID.randomUUID().toString());

        ScreeningOptions options = new ScreeningOptions(store, cursors, mock(ScreeningOwner.class), mock(AuthorizationPolicy.class));
        TestingAuthenticationToken auth = new TestingAuthenticationToken(
            new AppPrincipal(actorId, actorId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        auth.setAuthenticated(true);

        options.delegation(auth, planId, null, null, 1);

        ArgumentCaptor<String> anchorKinds = ArgumentCaptor.forClass(String.class);
        verify(cursors, times(2)).anchor(any(), anchorKinds.capture(), eq(planId), eq(""), any());
        ArgumentCaptor<String> nextKinds = ArgumentCaptor.forClass(String.class);
        verify(cursors, times(2)).next(any(), nextKinds.capture(), eq(planId), eq(""), anyString());

        assertEquals(anchorKinds.getAllValues(), nextKinds.getAllValues());
        assertEquals(2, new HashSet<>(nextKinds.getAllValues()).size(), "Member and assignment cursors must use distinct kinds");
        for (String kind : nextKinds.getAllValues()) {
            assertTrue(kind.length() <= 20, "cursor_kind exceeds VARCHAR(20) limit: " + kind + " (" + kind.length() + ")");
        }
    }

    private static Map<String, Object> grant(String id, String userId, String caps, String grantedBy,
            String rootMandateId, String displayName, String email) {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("user_id", userId);
        row.put("capabilities_json", caps);
        row.put("version", 1L);
        row.put("effective_from", Timestamp.from(Instant.now().minusSeconds(60)));
        row.put("effective_until", Timestamp.from(Instant.now().plusSeconds(3600)));
        row.put("active", true);
        row.put("granted_by", grantedBy);
        row.put("root_mandate_id", rootMandateId);
        row.put("display_name", displayName);
        row.put("email", email);
        return row;
    }
}
