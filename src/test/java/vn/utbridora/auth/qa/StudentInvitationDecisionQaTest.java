
package vn.utbridora.auth.qa;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.application.ProposalService;
import vn.utbridora.auth.modules.cooperation.application.ProposalService.InvitationDecision;
import vn.utbridora.auth.modules.cooperation.port.InternshipInvitationPort.InternshipInvitation;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudentInvitationDecisionQaTest {

    private static final String STUDENT = UUID.randomUUID().toString();
    private static final String SCHOOL = UUID.randomUUID().toString();
    private static final String ENTERPRISE = UUID.randomUUID().toString();
    private static final String TERM = UUID.randomUUID().toString();
    private static final String ITEM = UUID.randomUUID().toString();
    private static final String INVITATION = UUID.randomUUID().toString();
    private static final String OPPORTUNITY = UUID.randomUUID().toString();

    private static final String VALID_REASON = "STUDENT_DECLINED";

    private JdbcTemplate jdbc;
    private OperationLedger ledger;
    private AuditService audit;
    private ProposalService service;
    private Authentication auth;
    private InternshipInvitation pending;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        ledger = mock(OperationLedger.class);
        audit = mock(AuditService.class);

        AuthorizationPolicy policy = mock(AuthorizationPolicy.class);

        auth = new UsernamePasswordAuthenticationToken(
                new vn.utbridora.auth.security.AppPrincipal(
                        STUDENT,
                        "student@example.test",
                        null,
                        1L,
                        List.of()),
                null,
                List.of());

        pending = new InternshipInvitation(
                INVITATION,
                ITEM,
                ITEM,
                STUDENT,
                SCHOOL,
                ENTERPRISE,
                TERM,
                OPPORTUNITY,
                "Internship QA",
                "QA Enterprise",
                "PENDING",
                Instant.parse("2099-01-01T00:00:00Z"),
                null,
                null,
                1L,
                null);

        service = spy(new ProposalService(
                jdbc,
                null,
                null,
                null,
                null,
                null,
                null,
                policy,
                ledger,
                audit,
                null,
                null,
                null));

        doReturn(pending)
                .when(service)
                .readMine(auth, INVITATION);
    }

    private InvitationDecision request(
            String decision,
            String reasonCode,
            String reasonText) {

        return new InvitationDecision(
                decision,
                1L,
                reasonCode,
                reasonText);
    }

    private void assertRejected(InvitationDecision request) {
        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> service.decide(
                        auth,
                        INVITATION,
                        UUID.randomUUID().toString(),
                        request));

        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.code);

        verifyNoInteractions(ledger, jdbc, audit);
    }

    private void assertAcceptedByValidation(
            InvitationDecision request) {

        when(ledger.execute(
                any(OperationLedger.Command.class),
                eq(InternshipInvitation.class),
                any(),
                any()))
                .thenReturn(pending);

        InternshipInvitation result = assertDoesNotThrow(
                () -> service.decide(
                        auth,
                        INVITATION,
                        UUID.randomUUID().toString(),
                        request));

        assertSame(pending, result);

        verify(ledger).execute(
                any(OperationLedger.Command.class),
                eq(InternshipInvitation.class),
                any(),
                any());

        verifyNoInteractions(jdbc, audit);
    }

    // TC01
    @Test
    void rejectsNullDecision() {
        assertRejected(request(null, null, null));
    }

    // TC02
    @Test
    void rejectsEmptyDecision() {
        assertRejected(request("", null, null));
    }

    // TC03
    @Test
    void rejectsUnsupportedDecision() {
        assertRejected(request("APPROVE", null, null));
    }

    // TC04
    @Test
    void rejectsLowercaseDecision() {
        assertRejected(request("accept", null, null));
    }

    // TC05
    @Test
    void rejectsAcceptWithReasonCode() {
        assertRejected(request(
                "ACCEPT", VALID_REASON, null));
    }

    // TC06
    @Test
    void rejectsAcceptWithReasonText() {
        assertRejected(request(
                "ACCEPT", null, "Unexpected reason"));
    }

    // TC07
    @Test
    void rejectsDeclineWithoutReasonCode() {
        assertRejected(request(
                "DECLINE", null, null));
    }

    // TC08
    @Test
    void rejectsReasonCodeWithTwoCharacters() {
        assertRejected(request(
                "DECLINE", "AB", null));
    }

    // TC09
    @Test
    void rejectsReasonCodeWith65Characters() {
        assertRejected(request(
                "DECLINE", "A".repeat(65), null));
    }

    // TC10
    @Test
    void rejectsLowercaseReasonCode() {
        assertRejected(request(
                "DECLINE", "student_declined", null));
    }

    // TC11
    @Test
    void acceptsReasonTextWith999AsciiCharacters() {
        assertAcceptedByValidation(request(
                "DECLINE",
                VALID_REASON,
                "A".repeat(999)));
    }

    // TC12
    @Test
    void acceptsReasonTextWith1000AsciiCharacters() {
        assertAcceptedByValidation(request(
                "DECLINE",
                VALID_REASON,
                "A".repeat(1000)));
    }

    // TC13
    @Test
    void rejectsReasonTextWith1001AsciiCharacters() {
        assertRejected(request(
                "DECLINE",
                VALID_REASON,
                "A".repeat(1001)));
    }

    // TC14 - Contract BC23 and Text codepoint boundary
    @Test
    void acceptsReasonTextWith1000UnicodeCodePoints() {
        String reasonText = "\uD83D\uDE00".repeat(1000);

        assertEquals(
                1000,
                reasonText.codePointCount(
                        0, reasonText.length()));

        assertAcceptedByValidation(request(
                "DECLINE",
                VALID_REASON,
                reasonText));
    }
}
