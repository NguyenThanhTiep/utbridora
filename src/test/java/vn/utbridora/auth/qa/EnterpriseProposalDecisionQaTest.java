
package vn.utbridora.auth.qa;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.application.ProposalService;
import vn.utbridora.auth.modules.cooperation.application.ProposalService.EnterpriseDecision;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EnterpriseProposalDecisionQaTest {

    private static final String ORG =
            "12345678-1234-1234-1234-123456789abc";

    private static final String PROPOSAL =
            "22345678-1234-1234-1234-123456789abc";

    private static final String KEY =
            "32345678-1234-1234-1234-123456789abc";

    private JdbcTemplate jdbc;
    private AuthorizationPolicy policy;
    private OperationLedger ledger;
    private AuditService audit;
    private Authentication auth;
    private ProposalService service;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        policy = mock(AuthorizationPolicy.class);
        ledger = mock(OperationLedger.class);
        audit = mock(AuditService.class);
        auth = mock(Authentication.class);

        when(policy.holdOrganization(
                auth, ORG, Role.ENTERPRISE,
                "proposal:enterprise:decide"))
                .thenReturn(true);

        service = new ProposalService(
                jdbc, null, null, null,
                null, null, null, policy,
                ledger, audit, null, null, null);
    }

    private void assertRejected(
            Long version, String decision, String reason) {

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> service.enterpriseDecide(
                        auth, ORG, PROPOSAL, KEY,
                        new EnterpriseDecision(
                                version, decision, reason)));

        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.code);

        verifyNoInteractions(jdbc, ledger, audit);
    }

    private void assertPassesInputValidation(
            String decision, String reason) {

        ProposalService scopedService = spy(service);

        // Stop at the next business step after input validation.
        IllegalStateException boundary =
                new IllegalStateException("INPUT_VALIDATION_PASSED");

        doThrow(boundary).when(scopedService)
                .cooperationForItem(PROPOSAL);

        IllegalStateException result = assertThrows(
                IllegalStateException.class,
                () -> scopedService.enterpriseDecide(
                        auth, ORG, PROPOSAL, KEY,
                        new EnterpriseDecision(
                                1L, decision, reason)));

        assertSame(boundary, result);

        verify(scopedService).cooperationForItem(PROPOSAL);
        verifyNoInteractions(jdbc, ledger, audit);
    }

    // TC01
    @Test
    void rejectsNullDecision() {
        assertRejected(1L, null, null);
    }

    // TC02
    @Test
    void rejectsEmptyDecision() {
        assertRejected(1L, "", null);
    }

    // TC03
    @Test
    void rejectsUnsupportedDecision() {
        assertRejected(1L, "APPROVE", null);
    }

    // TC04
    @Test
    void rejectsLowercaseDecision() {
        assertRejected(1L, "accept", null);
    }

    // TC05
    @Test
    void rejectsAcceptWithReasonCode() {
        assertRejected(1L, "ACCEPT", "OTHER");
    }

    // TC06
    @Test
    void rejectsDeclineWithoutReasonCode() {
        assertRejected(1L, "DECLINE", null);
    }

    // TC07
    @Test
    void rejectsEmptyReasonCode() {
        assertRejected(1L, "DECLINE", "");
    }

    // TC08
    @Test
    void rejectsReasonCodeWithTwoCharacters() {
        assertRejected(1L, "DECLINE", "AB");
    }

    // TC09
    @Test
    void acceptsReasonCodeWithThreeCharacters() {
        assertPassesInputValidation("DECLINE", "A_1");
    }

    // TC10
    @Test
    void acceptsReasonCodeWith64Characters() {
        assertPassesInputValidation(
                "DECLINE", "A".repeat(64));
    }

    // TC11
    @Test
    void rejectsReasonCodeWith65Characters() {
        assertRejected(
                1L, "DECLINE", "A".repeat(65));
    }

    // TC12
    @Test
    void rejectsLowercaseReasonCode() {
        assertRejected(1L, "DECLINE", "other");
    }

    // TC13
    @Test
    void rejectsReasonCodeContainingSpaces() {
        assertRejected(1L, "DECLINE", "NOT FIT");
    }

    // TC14
    @Test
    void rejectsReasonCodeContainingSpecialCharacters() {
        assertRejected(1L, "DECLINE", "ABC!");
    }

    // TC15
    @Test
    void rejectsNullVersion() {
        assertRejected(null, "ACCEPT", null);
    }

    // TC16
    @Test
    void rejectsNegativeVersion() {
        assertRejected(-1L, "ACCEPT", null);
    }

    // TC17
    @Test
    void rejectsVersionAboveMaximum() {
        assertRejected(
                9_007_199_254_740_992L,
                "ACCEPT", null);
    }

    // TC18
    @Test
    void acceptsValidAcceptDecision() {
        assertPassesInputValidation("ACCEPT", null);
    }
}
