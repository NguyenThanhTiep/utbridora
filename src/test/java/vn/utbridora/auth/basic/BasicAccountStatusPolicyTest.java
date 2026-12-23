package vn.utbridora.auth.basic;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.AccountStatusPolicy;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BasicAccountStatusPolicyTest {

    @Test
    void sameStatusTransitionIsAlwaysAllowed() {
        for (AccountStatus status : AccountStatus.values()) {
            assertTrue(
                AccountStatusPolicy.adminCanTransition(status, status),
                "Expected idempotent transition to succeed for " + status
            );
        }
    }

    @Test
    void pendingActivationCanBeSuspendedOrDeactivatedButNotActivatedByAdmin() {
        assertTrue(AccountStatusPolicy.adminCanTransition(AccountStatus.PENDING_ACTIVATION, AccountStatus.SUSPENDED));
        assertTrue(AccountStatusPolicy.adminCanTransition(AccountStatus.PENDING_ACTIVATION, AccountStatus.DEACTIVATED));
        assertFalse(AccountStatusPolicy.adminCanTransition(AccountStatus.PENDING_ACTIVATION, AccountStatus.ACTIVE));
    }

    @Test
    void activeAccountCanBeSuspendedOrDeactivatedButNotRevertedToPending() {
        assertTrue(AccountStatusPolicy.adminCanTransition(AccountStatus.ACTIVE, AccountStatus.SUSPENDED));
        assertTrue(AccountStatusPolicy.adminCanTransition(AccountStatus.ACTIVE, AccountStatus.DEACTIVATED));
        assertFalse(AccountStatusPolicy.adminCanTransition(AccountStatus.ACTIVE, AccountStatus.PENDING_ACTIVATION));
    }

    @Test
    void suspendedAccountCanBeReactivatedOrDeactivatedButNotPending() {
        assertTrue(AccountStatusPolicy.adminCanTransition(AccountStatus.SUSPENDED, AccountStatus.ACTIVE));
        assertTrue(AccountStatusPolicy.adminCanTransition(AccountStatus.SUSPENDED, AccountStatus.DEACTIVATED));
        assertFalse(AccountStatusPolicy.adminCanTransition(AccountStatus.SUSPENDED, AccountStatus.PENDING_ACTIVATION));
    }

    @Test
    void deactivatedAccountIsTerminalForAllOtherStates() {
        assertFalse(AccountStatusPolicy.adminCanTransition(AccountStatus.DEACTIVATED, AccountStatus.PENDING_ACTIVATION));
        assertFalse(AccountStatusPolicy.adminCanTransition(AccountStatus.DEACTIVATED, AccountStatus.ACTIVE));
        assertFalse(AccountStatusPolicy.adminCanTransition(AccountStatus.DEACTIVATED, AccountStatus.SUSPENDED));
    }
}
