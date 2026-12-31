package vn.utbridora.auth.screening;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AccountSecurityPort;
import vn.utbridora.auth.authorization.AdministrationGuard;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.authorization.SchoolDelegationService;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.collaboration.CollaborationService;
import vn.utbridora.auth.collaboration.ConversationResources;
import vn.utbridora.auth.collaboration.GroupConversationIdentity;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.files.FileReadPort;
import vn.utbridora.auth.meetings.GroupMeetingOwner;
import vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.OrganizationGovernance;
import vn.utbridora.auth.onboarding.OrganizationReview;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ScreeningCollabMeetingGovBugQaTest {

    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String COOP_1 = "22222222-2222-4222-8222-222222222222";
    private static final String ENT_1 = "33333333-3333-4333-8333-333333333333";
    private static final String SCHOOL_1 = "44444444-4444-4444-8444-444444444444";
    private static final String TERM_1 = "55555555-5555-4555-8555-555555555555";
    private static final String KEY_1 = "66666666-6666-4666-8666-666666666666";
    private static final String RESTRICTION_1 = "77777777-7777-4777-8777-777777777777";
    private static final String DELEGATION_1 = "88888888-8888-4888-8888-888888888888";

    private static Authentication auth(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void screeningPlansCreateShouldEnforceMandateBeforeCheckingCooperationLiveState() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ScreeningAuthority authority = mock(ScreeningAuthority.class);
        ScreeningStore store = new ScreeningStore(jdbc, authority, mock(ScreeningSourcePort.class), mock(OperationLedger.class), mock(AuditService.class));
        ScreeningPlans plans = new ScreeningPlans(store, mock(AccountSecurityPort.class));

        Authentication unauthorized = auth(USER_1);
        Map<String, Object> coopRow = new java.util.LinkedHashMap<>();
        coopRow.put("id", COOP_1);
        coopRow.put("enterprise_org_id", ENT_1);
        coopRow.put("school_org_id", SCHOOL_1);
        coopRow.put("term_id", TERM_1);
        coopRow.put("state", "REJECTED");
        when(jdbc.queryForList(contains("FROM cooperations WHERE id=?"), eq(COOP_1)))
            .thenReturn(List.of(coopRow));
        when(jdbc.queryForList(contains("SELECT status FROM terms WHERE id=?"), eq(TERM_1)))
            .thenReturn(List.of(Map.of("status", "ACTIVE")));
        when(authority.mandate(unauthorized, ENT_1, SCHOOL_1, "SCREENING_MANAGE"))
            .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "denied", null));

        Instant base = Instant.parse("2026-12-31T10:00:00Z");
        ScreeningInputs.Plan input = new ScreeningInputs.Plan(
            UUID.fromString(COOP_1), "INTERVIEW",
            base.plusSeconds(3600), base.plusSeconds(14400), null, List.of("Technical fit"),
            base.plusSeconds(7200), base.plusSeconds(10800));

        OperationFailure ex = assertThrows(OperationFailure.class, () -> plans.create(unauthorized, KEY_1, input));

        assertTrue(ex.status == 403 || ex.status == 404,
            "BUG ScreeningPlans.java:63 (create): calls scopeLive(c) BEFORE authority.mandate(), leaking 409 SCREENING_SOURCE_INVALID state oracle to unauthorized caller (actual status=" + ex.status + ", code=" + ex.code + ")");
    }

    @Test
    @SuppressWarnings("unchecked")
    void collaborationServiceConversationNullTypeShouldReturn400SchemaValidationNotNullPointerException() {
        CollaborationService service = new CollaborationService(
            mock(JdbcTemplate.class), mock(GroupConversationOwner.class), mock(AuditService.class),
            mock(CollaborationPageCursors.class), mock(GroupConversationIdentity.class),
            mock(ConversationResources.class), mock(ObjectProvider.class));

        Throwable thrown = assertThrows(Throwable.class,
            () -> service.conversation(auth(USER_1), null, UUID.fromString(COOP_1)));

        OperationFailure ex = assertInstanceOf(OperationFailure.class, thrown,
            "BUG CollaborationService.java:41: Set.of(...).contains(null) throws NullPointerException (500) instead of OperationFailure(400, SCHEMA_VALIDATION)");
        assertEquals(400, ex.status);
        assertEquals("SCHEMA_VALIDATION", ex.code);
    }

    @Test
    void groupMeetingOwnerMediaUntilShouldHandleJdbcSqlTimestampWithoutClassCastException() {
        GroupConversationOwner groups = mock(GroupConversationOwner.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        GroupMeetingOwner owner = new GroupMeetingOwner(groups, authority, jdbc);

        Authentication student = auth(USER_1);
        GroupConversationOwner.Access access = new GroupConversationOwner.Access(
            "group-1", "Group 1", SCHOOL_1, ENT_1, TERM_1, true, List.of(), "GROUP");

        when(jdbc.queryForObject(contains("SELECT end_date FROM terms"), eq(Date.class), eq(TERM_1)))
            .thenReturn(Date.valueOf(LocalDate.of(2027, 6, 30)));
        when(authority.assignments(student)).thenReturn(List.of());
        when(jdbc.queryForList(contains("SELECT p.end_date,p.effective_at FROM internship_cohort_cases"), eq("group-1"), eq(USER_1)))
            .thenReturn(List.of(Map.of(
                "end_date", Date.valueOf(LocalDate.of(2027, 5, 31)),
                "effective_at", Timestamp.from(Instant.parse("2026-01-01T00:00:00Z")))));

        Instant until = assertDoesNotThrow(() -> owner.mediaUntil(student, access),
            "BUG GroupMeetingOwner.java:59: hard-casts p.get(\"effective_at\") to LocalDateTime instead of handling java.sql.Timestamp returned by JDBC");
        assertNotNull(until);
    }

    @Test
    void organizationGovernanceReadEmergencyShouldCheckAdminAuthorityBeforeRestrictionLookup() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        OrganizationGovernance governance = new OrganizationGovernance(
            jdbc, authority, mock(OrganizationReview.class), mock(AuthorizationPolicy.class),
            mock(OperationLedger.class), Clock.fixed(Instant.parse("2026-12-31T09:00:00Z"), ZoneOffset.UTC),
            null);

        Authentication unauthorized = auth(USER_1);
        when(authority.admin(eq(unauthorized), anyString()))
            .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "denied", null));
        when(jdbc.queryForList(contains("FROM network_emergency_restrictions WHERE id=?"), eq(RESTRICTION_1)))
            .thenReturn(List.of());

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> governance.readEmergency(unauthorized, RESTRICTION_1));

        assertEquals(403, ex.status,
            "BUG OrganizationGovernance.java:77 (readEmergency): queries restriction(id,false) before authority.admin(), leaking 404 vs 403 existence oracle to unauthorized callers");
        assertEquals("ACCESS_DENIED", ex.code);
    }

    @Test
    @SuppressWarnings("unchecked")
    void schoolDelegationServiceRevokeShouldAuthorizeCallerBeforeDatabaseLookup() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        SchoolDelegationAccess access = mock(SchoolDelegationAccess.class);
        SchoolDelegationService service = new SchoolDelegationService(
            jdbc, core, access, mock(AccountSecurityPort.class), mock(OperationLedger.class),
            mock(AuditService.class), mock(AdministrationGuard.class));

        Authentication unauthorized = auth(USER_1);
        when(jdbc.query(contains("FROM school_delegations WHERE id=?"), any(RowMapper.class), eq(DELEGATION_1)))
            .thenReturn(List.of());
        doThrow(new OperationFailure(403, "ACCESS_DENIED", "denied", null))
            .when(access).require(eq(unauthorized), anyString(), anyString(), anyString());

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> service.revoke(unauthorized, DELEGATION_1, KEY_1, new SchoolDelegationService.Revoke(1L, "REVOKE_REASON")));

        assertEquals(403, ex.status,
            "BUG SchoolDelegationService.java:88-96 (revoke): queries read(id) before caller authorization, leaking 404 vs 403 delegation existence oracle");
        assertEquals("ACCESS_DENIED", ex.code);
    }
}
