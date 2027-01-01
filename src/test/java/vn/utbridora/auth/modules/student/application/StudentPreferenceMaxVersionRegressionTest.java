package vn.utbridora.auth.modules.student.application;

import java.sql.ResultSet;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService.SubmitPreference;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort.OpportunityRef;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class StudentPreferenceMaxVersionRegressionTest {

    private static final long MAX_SAFE_VERSION = 9_007_199_254_740_991L;
    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String SCHOOL_1 = "22222222-2222-4222-8222-222222222222";
    private static final String ENT_1 = "33333333-3333-4333-8333-333333333333";
    private static final String TERM_1 = "44444444-4444-4444-8444-444444444444";
    private static final String OPP_1 = "55555555-5555-4555-8555-555555555555";
    private static final String KEY_1 = "66666666-6666-4666-8666-666666666666";
    private static final String PREF_1 = "77777777-7777-4777-8777-777777777777";

    private static Authentication auth(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    private static ResultSet mockPreferenceRow(long version, String status, int intentVersion) throws Exception {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getString("preference_id")).thenReturn(PREF_1);
        when(rs.getString("student_user_id")).thenReturn(USER_1);
        when(rs.getString("school_org_id")).thenReturn(SCHOOL_1);
        when(rs.getString("term_id")).thenReturn(TERM_1);
        when(rs.getString("opportunity_id")).thenReturn(OPP_1);
        when(rs.getInt("intent_version")).thenReturn(intentVersion);
        when(rs.getLong("version")).thenReturn(version);
        when(rs.getString("status")).thenReturn(status);
        when(rs.getString("message")).thenReturn("msg");
        when(rs.getObject(eq("intent_created_at"), eq(LocalDateTime.class))).thenReturn(LocalDateTime.of(2026, 12, 1, 0, 0));
        when(rs.getObject(eq("withdrawn_at"), eq(LocalDateTime.class))).thenReturn(LocalDateTime.of(2026, 12, 2, 0, 0));
        when(rs.getObject(eq("reviewed_at"), eq(LocalDateTime.class))).thenReturn(null);
        when(rs.getString("reviewed_by_user_id")).thenReturn(null);
        return rs;
    }

    @Test
    @SuppressWarnings("unchecked")
    void submitReturns409VersionConflictAtMaxSafeVersionAndSucceedsBelowBoundary() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        StudentOpportunityPort opportunities = mock(StudentOpportunityPort.class);
        MembershipRepository memberships = mock(MembershipRepository.class);
        AuthorizationPolicy authorization = mock(AuthorizationPolicy.class);
        StudentTermScopePort studentTerms = mock(StudentTermScopePort.class);
        SchoolDelegationAccess schoolAccess = mock(SchoolDelegationAccess.class);
        SchoolRosterVisibilityAdapter roster = mock(SchoolRosterVisibilityAdapter.class);
        OperationLedger ledger = mock(OperationLedger.class);
        AuditService audit = mock(AuditService.class);

        StudentPreferenceService service = new StudentPreferenceService(
            jdbc, opportunities, memberships, authorization, studentTerms, schoolAccess, roster, ledger, audit);

        Authentication student = auth(USER_1);
        Instant now = Instant.now();
        when(opportunities.publishedForStudent(student, OPP_1)).thenReturn(Optional.of(
            new OpportunityRef(OPP_1, SCHOOL_1, ENT_1, TERM_1, now.minusSeconds(3600), now.plusSeconds(3600), 1L)));
        when(studentTerms.schoolOfLinkedTerm(USER_1, TERM_1)).thenReturn(Optional.of(SCHOOL_1));
        when(authorization.hasOrganization(student, SCHOOL_1, Role.STUDENT, "student:preference:self:manage")).thenReturn(true);
        when(ledger.execute(any(), eq(StudentPreferenceService.PreferenceView.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        when(jdbc.queryForList(contains("SELECT preference_id FROM student_preferences"), eq(String.class), eq(USER_1), eq(OPP_1), eq(TERM_1)))
            .thenReturn(List.of(PREF_1));

        when(jdbc.query(contains("SELECT * FROM student_preferences WHERE preference_id=? FOR UPDATE"), any(RowMapper.class), eq(PREF_1)))
            .thenAnswer(inv -> List.of(((RowMapper<?>) inv.getArgument(1)).mapRow(mockPreferenceRow(MAX_SAFE_VERSION, "WITHDRAWN", 1), 0)));

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> service.submit(student, KEY_1, new SubmitPreference("SUBMIT", OPP_1, "retry", 1)));
        assertEquals(409, ex.status);
        assertEquals("VERSION_CONFLICT", ex.code);

        when(jdbc.query(contains("SELECT * FROM student_preferences WHERE preference_id=? FOR UPDATE"), any(RowMapper.class), eq(PREF_1)))
            .thenAnswer(inv -> List.of(((RowMapper<?>) inv.getArgument(1)).mapRow(mockPreferenceRow(2L, "WITHDRAWN", 1), 0)))
            .thenAnswer(inv -> List.of(((RowMapper<?>) inv.getArgument(1)).mapRow(mockPreferenceRow(3L, "SUBMITTED", 2), 0)));

        StudentPreferenceService.PreferenceView saved = service.submit(student, KEY_1, new SubmitPreference("SUBMIT", OPP_1, "retry", 1));
        assertEquals(3L, saved.version());
        assertEquals(2, saved.intentVersion());
    }
}
