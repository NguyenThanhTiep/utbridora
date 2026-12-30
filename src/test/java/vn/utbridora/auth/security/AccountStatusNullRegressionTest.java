package vn.utbridora.auth.security;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.AccountStatusPolicy;
import static org.junit.jupiter.api.Assertions.*;

class AccountStatusNullRegressionTest {
    @ParameterizedTest @EnumSource(AccountStatus.class)
    void missingEitherStatusIsRejectedForEveryLifecycleState(AccountStatus status) {
        assertFalse(AccountStatusPolicy.adminCanTransition(status, null));
        assertFalse(AccountStatusPolicy.adminCanTransition(null, status));
    }
}
