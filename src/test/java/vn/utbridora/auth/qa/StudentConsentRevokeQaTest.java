
package vn.utbridora.auth.qa;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.cooperation.port.InternshipInvitationPort;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort;
import vn.utbridora.auth.modules.student.application.StudentConsentService;
import vn.utbridora.auth.modules.student.application.StudentConsentService.Revoke;
import vn.utbridora.auth.modules.student.port.StudentConsentPort.ConsentGrant;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudentConsentRevokeQaTest {

    private static final String STUDENT = UUID.randomUUID().toString();
    private static final String OTHER = UUID.randomUUID().toString();
    private static final String SCHOOL = UUID.randomUUID().toString();
    private static final String TERM = UUID.randomUUID().toString();
    private static final String ENTERPRISE = UUID.randomUUID().toString();
    private static final String INVITATION = UUID.randomUUID().toString();
    private static final String CONSENT = UUID.randomUUID().toString();

    private static final String PERMISSION =
            "student:consent:self:manage";

    private static final String REASON = "STUDENT_REVOKED";

    private static final String READ_SQL =
            "SELECT data_json FROM student_consents WHERE id=?";

    private static final String LOCK_SQL =
            "SELECT data_json FROM student_consents WHERE id=? FOR UPDATE";

    private static final String VERSION_SQL =
            "SELECT version FROM student_consent_lineages WHERE id=? FOR UPDATE";

    private JdbcTemplate jdbc;
    private AuthorizationPolicy policy;
    private OperationLedger ledger;
    private AuditService audit;
    private StudentConsentService service;
    private UsernamePasswordAuthenticationToken auth;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        policy = mock(AuthorizationPolicy.class);
        ledger = mock(OperationLedger.class);
        audit = mock(AuditService.class);

        service = new StudentConsentService(
                jdbc,
                mock(InternshipInvitationPort.class),
                mock(SchoolSharingPolicyPort.class),
                policy,
                ledger,
                audit,
                mock(SchoolDelegationAccess.class)
        );

        AppPrincipal principal = new AppPrincipal(
                STUDENT,
                "student@example.test",
                null,
                1L,
                List.of()
        );

        auth = UsernamePasswordAuthenticationToken.authenticated(
                principal, null, List.of()
        );

        when(policy.holdOrganization(
                auth, SCHOOL, Role.STUDENT, PERMISSION
        )).thenReturn(true);

        stubConsent(grant(STUDENT, null, null));
    }

    private ConsentGrant grant(
            String owner,
            Instant revokedAt,
            String replacedBy
    ) {
        return new ConsentGrant(
                CONSENT,
                1L,
                1L,
                owner,
                SCHOOL,
                TERM,
                ENTERPRISE,
                INVITATION,
                "INTERNSHIP_SELECTION",
                List.of("skills"),
                Instant.now().minusSeconds(60),
                Instant.now().plusSeconds(3600),
                revokedAt,
                "demo-consent-v1",
                replacedBy
        );
    }

    private void stubConsent(ConsentGrant consent) {
        when(jdbc.query(
                eq(READ_SQL),
                org.mockito.ArgumentMatchers.<RowMapper<ConsentGrant>>any(),
                eq(CONSENT)
        )).thenReturn(List.of(consent));
    }

    private void stubLockedConsent(ConsentGrant consent) {
        when(jdbc.query(
                eq(LOCK_SQL),
                org.mockito.ArgumentMatchers.<RowMapper<ConsentGrant>>any(),
                eq(CONSENT)
        )).thenReturn(List.of(consent));
    }

    private void executeRealMutation(long currentVersion) {
        when(jdbc.queryForObject(
                eq(VERSION_SQL),
                eq(Long.class),
                anyString()
        )).thenReturn(currentVersion);

        when(ledger.execute(
                any(), eq(ConsentGrant.class), any(), any()
        )).thenAnswer(call -> {
            Supplier<ConsentGrant> mutation = call.getArgument(2);
            return mutation.get();
        });
    }

    private void assertRejected(
            int status,
            String code,
            Long version,
            String reason
    ) {
        OperationFailure error = assertThrows(
                OperationFailure.class,
                () -> service.revoke(
                        auth,
                        CONSENT,
                        UUID.randomUUID().toString(),
                        new Revoke(version, reason)
                )
        );

        assertEquals(status, error.status);
        assertEquals(code, error.code);

        verify(jdbc, never()).update(
                anyString(), any(), any()
        );

        verifyNoInteractions(audit);
    }

    @Test
    void rejectsMissingConsent() {
        when(jdbc.query(
                eq(READ_SQL),
                org.mockito.ArgumentMatchers.<RowMapper<ConsentGrant>>any(),
                eq(CONSENT)
        )).thenReturn(List.of());

        assertRejected(404, "RESOURCE_NOT_FOUND", 1L, REASON);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsConsentOwnedByAnotherStudent() {
        stubConsent(grant(OTHER, null, null));

        assertRejected(404, "RESOURCE_NOT_FOUND", 1L, REASON);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsStudentWithoutPermission() {
        when(policy.holdOrganization(
                auth, SCHOOL, Role.STUDENT, PERMISSION
        )).thenReturn(false);

        assertRejected(403, "ACCESS_DENIED", 1L, REASON);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsNullLineageVersion() {
        assertRejected(400, "SCHEMA_VALIDATION", null, REASON);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsNegativeLineageVersion() {
        assertRejected(400, "SCHEMA_VALIDATION", -1L, REASON);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsZeroLineageVersion() {
        assertRejected(400, "SCHEMA_VALIDATION", 0L, REASON);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsMaximumLineageVersion() {
        assertRejected(
                409, "VERSION_CONFLICT",
                9_007_199_254_740_991L, REASON
        );
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsLineageVersionAboveMaximum() {
        assertRejected(
                400, "SCHEMA_VALIDATION",
                9_007_199_254_740_992L, REASON
        );
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsNullReason() {
        assertRejected(400, "SCHEMA_VALIDATION", 1L, null);
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsEmptyReason() {
        assertRejected(400, "SCHEMA_VALIDATION", 1L, "");
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsReasonShorterThanThreeCharacters() {
        assertRejected(400, "SCHEMA_VALIDATION", 1L, "AB");
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsLowercaseReason() {
        assertRejected(
                400, "SCHEMA_VALIDATION", 1L, "student_revoked"
        );
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsReasonContainingSpaces() {
        assertRejected(
                400, "SCHEMA_VALIDATION", 1L, "STUDENT REVOKED"
        );
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsReasonLongerThanSixtyFourCharacters() {
        assertRejected(
                400, "SCHEMA_VALIDATION", 1L, "A".repeat(65)
        );
        verifyNoInteractions(ledger);
    }

    @Test
    void rejectsStaleLineageVersion() {
        executeRealMutation(2L);

        assertRejected(409, "CONSENT_CHANGED", 1L, REASON);

        verify(ledger).execute(
                any(), eq(ConsentGrant.class), any(), any()
        );
    }

    @Test
    void rejectsAlreadyRevokedConsent() {
        ConsentGrant revoked = grant(
                STUDENT, Instant.now().minusSeconds(10), null
        );

        stubConsent(revoked);
        stubLockedConsent(revoked);
        executeRealMutation(2L);

        assertRejected(409, "CONSENT_INVALID", 2L, REASON);

        verify(ledger).execute(
                any(), eq(ConsentGrant.class), any(), any()
        );
    }

    @Test
    void rejectsReplacedConsent() {
        ConsentGrant replaced = grant(
                STUDENT, null, UUID.randomUUID().toString()
        );

        stubConsent(replaced);
        stubLockedConsent(replaced);
        executeRealMutation(2L);

        assertRejected(409, "CONSENT_INVALID", 2L, REASON);

        verify(ledger).execute(
                any(), eq(ConsentGrant.class), any(), any()
        );
    }
}
