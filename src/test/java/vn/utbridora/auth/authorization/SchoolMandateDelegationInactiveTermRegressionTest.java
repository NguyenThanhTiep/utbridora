package vn.utbridora.auth.authorization;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

class SchoolMandateDelegationInactiveTermRegressionTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static Authentication authOf(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new AppPrincipal(userId, "staff@utbridora.vn", "Staff Actor", 1L, List.of()),
            null,
            List.of()
        );
    }

    @Test
    void issueMapsInactiveTermQueryFailureTo409StateConflict() {
        String termId = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String actorId = UUID.randomUUID().toString();
        String subjectId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);
        when(jdbc.queryForList(eq("SELECT * FROM terms WHERE id=?"), eq(termId)))
            .thenReturn(List.of(Map.of("id", termId, "school_org_id", schoolId)));
        when(authority.mandate(any(), eq(schoolId), eq("school:delegation:root_issue"), eq(1L)))
            .thenReturn(Map.of("id", UUID.randomUUID().toString(), "version", 1L));
        when(jdbc.queryForList(eq("SELECT id FROM users WHERE id=? FOR UPDATE"), eq(subjectId)))
            .thenReturn(List.of(Map.of("id", subjectId)));
        when(jdbc.queryForList(eq("SELECT * FROM terms WHERE id=? AND status='ACTIVE' FOR SHARE"), eq(termId)))
            .thenReturn(List.of());

        var delegation = new SchoolMandateDelegation(jdbc, authority, ledger, mock(SchoolDelegationService.class));
        var payload = JSON.readTree("{\"expectedMandateVersion\":1,\"subjectUserId\":\"" + subjectId + "\"}");

        var ex = assertThrows(OperationFailure.class,
            () -> delegation.issue(authOf(actorId), termId, UUID.randomUUID().toString(), payload));
        assertEquals(409, ex.status);
        assertEquals("STATE_CONFLICT", ex.code);
        verifyNoInteractions(ledger);
    }

    @Test
    void issueRejectsSelfGrantWith403BeforeCheckingActiveTermAsControl() {
        String termId = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String actorId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        when(jdbc.queryForList(eq("SELECT * FROM terms WHERE id=?"), eq(termId)))
            .thenReturn(List.of(Map.of("id", termId, "school_org_id", schoolId)));
        when(authority.mandate(any(), eq(schoolId), eq("school:delegation:root_issue"), eq(1L)))
            .thenReturn(Map.of("id", UUID.randomUUID().toString(), "version", 1L));

        var delegation = new SchoolMandateDelegation(jdbc, authority, mock(OperationLedger.class), mock(SchoolDelegationService.class));
        var payload = JSON.readTree("{\"expectedMandateVersion\":1,\"subjectUserId\":\"" + actorId + "\"}");

        var ex = assertThrows(OperationFailure.class,
            () -> delegation.issue(authOf(actorId), termId, UUID.randomUUID().toString(), payload));
        assertEquals(403, ex.status);
        assertEquals("SELF_GRANT_FORBIDDEN", ex.code);
        verify(jdbc, never()).queryForList(contains("status='ACTIVE'"), anyString());
    }
}
