package vn.utbridora.auth.authorization;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.onboarding.AccountProvisioningPort.RosterActivationProof;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.tokens.AccountProvisioningAdapter;

class EnterpriseMemberAndProvisioningAdaptersQaTest {

    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final SchoolDelegationAccess access = mock(SchoolDelegationAccess.class);
    private final EnterpriseMemberReferenceAdapter members = new EnterpriseMemberReferenceAdapter(jdbc);
    private final AccountProvisioningAdapter provisioning = new AccountProvisioningAdapter(jdbc, access);

    @Test
    void tc01_candidatesRejectsSearchLongerThan120Characters() {
        String ent = UUID.randomUUID().toString(), excluded = UUID.randomUUID().toString();
        var ex = assertThrows(OperationFailure.class,
                () -> members.candidates(ent, excluded, "a".repeat(121), 0, 20));
        assertEquals(400, ex.status);
        assertEquals("SCHEMA_VALIDATION", ex.code);
        verifyNoInteractions(jdbc);
    }

    @Test
    void tc02_namesReturnsEmptyMapWithoutQueryWhenUserIdsEmptyAndRejectsOver100() {
        String ent = UUID.randomUUID().toString();
        assertEquals(java.util.Map.of(), members.names(ent, List.of()));
        verifyNoInteractions(jdbc);

        var many = java.util.stream.IntStream.range(0, 101).mapToObj(i -> UUID.randomUUID().toString()).toList();
        var ex = assertThrows(OperationFailure.class, () -> members.names(ent, many));
        assertEquals(400, ex.status);
    }

    @Test
    void tc03_organizationNamesReturnsEmptyWhenEmptyAndQueriesDistinctIds() {
        assertEquals(java.util.Map.of(), members.organizationNames(List.of()));
        String orgId = UUID.randomUUID().toString();
        doAnswer(inv -> {
            RowCallbackHandler h = inv.getArgument(1);
            var rs = mock(java.sql.ResultSet.class);
            when(rs.getString(1)).thenReturn(orgId);
            when(rs.getString(2)).thenReturn("FPT Software");
            h.processRow(rs);
            return null;
        }).when(jdbc).query(contains("FROM organizations"), any(RowCallbackHandler.class), eq(orgId));

        var result = members.organizationNames(List.of(orgId, orgId));
        assertEquals("FPT Software", result.get(orgId));
    }

    @Test
    void tc04_inspectForOnboardingChecksDelegationBeforeQueryAndReturnsNullRefWhenMissing() {
        var ctx = mock(ActorContext.class);
        var auth = mock(Authentication.class);
        when(ctx.authentication()).thenReturn(auth);
        String school = UUID.randomUUID().toString(), term = UUID.randomUUID().toString();
        when(jdbc.query(contains("FROM users"), any(RowMapper.class), eq("new@utbridora.test"))).thenReturn(List.of());

        var ref = provisioning.inspectForOnboarding(ctx, "new@utbridora.test", school, term);
        verify(access).require(auth, school, term, "schoolRosterImport:manage");
        assertNull(ref.userId());
        assertFalse(ref.hasRequiredMembership());
    }

    @Test
    void tc05_requireRosterActivationRejectsNullOrMalformedTokenHashWith422() {
        String roster = UUID.randomUUID().toString(), claim = UUID.randomUUID().toString();
        assertEquals(422, assertThrows(OperationFailure.class,
                () -> provisioning.requireRosterActivation(null, roster)).status);
        assertEquals(422, assertThrows(OperationFailure.class,
                () -> provisioning.requireRosterActivation(new RosterActivationProof(claim, "NOT-HEX"), roster)).status);
        assertEquals(422, assertThrows(OperationFailure.class,
                () -> provisioning.requireRosterActivation(new RosterActivationProof(claim, "abc"), roster)).status);
    }

    @Test
    void tc06_requireRosterActivationThrows409WhenNotPendingAndBindingChecksCount() {
        String roster = UUID.randomUUID().toString(), claim = UUID.randomUUID().toString();
        String hash = "a".repeat(64), user = UUID.randomUUID().toString(), school = UUID.randomUUID().toString();
        when(jdbc.queryForList(contains("invitation_claims"), eq(String.class), eq(claim), eq(roster), eq(hash)))
                .thenReturn(List.of());
        assertEquals(409, assertThrows(OperationFailure.class,
                () -> provisioning.requireRosterActivation(new RosterActivationProof(claim, hash), roster)).status);

        when(jdbc.queryForObject(contains("claim_state='ACTIVATED'"), eq(Integer.class), eq(user), eq(roster), eq(school), eq(2L)))
                .thenReturn(1);
        assertTrue(provisioning.hasActivatedRosterBinding(user, roster, school, 2L));
    }
}
