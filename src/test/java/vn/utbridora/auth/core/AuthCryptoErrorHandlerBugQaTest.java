package vn.utbridora.auth.core;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.MailParseException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.utbridora.auth.api.ApiErrorHandler;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.freelance.WorkspaceSmtpAdapter;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.tokens.ActivationMailCipher;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.AccountStatusPolicy;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

class AuthCryptoErrorHandlerBugQaTest {

    @Test
    void failedLoginNormalizesEmailCaseToPreventBruteForceLockoutBypass() {
        UserRepository users = mock(UserRepository.class);
        UserAccount account = new UserAccount();
        account.id = UUID.randomUUID().toString();
        account.email = "student@ut.edu.vn";
        account.status = AccountStatus.ACTIVE;
        account.failedAttempts = 0;

        when(users.findByEmailForUpdate("student@ut.edu.vn")).thenReturn(Optional.of(account));
        AccountService service = new AccountService(users, mock(PasswordEncoder.class), mock(AuditService.class));

        // Attacker varies casing to evade failed-attempt counter if email is not lowercased
        service.failedLogin("STUDENT@UT.EDU.VN");

        verify(users).findByEmailForUpdate("student@ut.edu.vn");
        assertEquals(1, account.failedAttempts, "Failed login with uppercase email must increment lockout counter");
    }

    @Test
    void activationMailCipherHandlesNullKeyIdAndNullTemplateWithOperationFailureNotNpe() {
        String keyB64 = Base64.getEncoder().encodeToString(new byte[32]);
        String keyring = "{\"k1\":\"" + keyB64 + "\"}";

        ActivationMailCipher nullActiveKey = new ActivationMailCipher(null, keyring);
        OperationFailure readyFail = assertThrows(OperationFailure.class, nullActiveKey::requireReady,
                "requireReady() with null activeKeyId must throw OperationFailure(503), not NullPointerException");
        assertEquals(503, readyFail.status);

        ActivationMailCipher cipher = new ActivationMailCipher("k1", keyring);
        ActivationMailCipher.Encrypted nullKeyEncrypted = new ActivationMailCipher.Encrypted(
                new byte[16], null, new byte[12], new byte[16]);
        OperationFailure decryptNullKey = assertThrows(OperationFailure.class,
                () -> cipher.decrypt(nullKeyEncrypted, UUID.randomUUID().toString(), 1L, UUID.randomUUID().toString()),
                "decrypt() with null keyId must throw OperationFailure(503), not NullPointerException");
        assertEquals(503, decryptNullKey.status);

        OperationFailure nullTemplate = assertThrows(OperationFailure.class,
                () -> cipher.encrypt("secret", UUID.randomUUID().toString(), 1L, UUID.randomUUID().toString(), null),
                "encrypt() with null template must throw OperationFailure(503), not NullPointerException");
        assertEquals(503, nullTemplate.status);
    }

    @Test
    void accountStatusPolicyFailsClosedOnNullStatusInputs() {
        assertFalse(AccountStatusPolicy.adminCanTransition(null, null),
                "Transition from null to null must be rejected");
        assertFalse(AccountStatusPolicy.adminCanTransition(null, AccountStatus.ACTIVE),
                "Transition from null to ACTIVE must return false instead of throwing NullPointerException");
    }

    @Test
    void apiErrorHandlerHandlesIllegalArgumentExceptionWithNullMessageWithoutThrowingNpe() throws Exception {
        ApiErrorHandler handler = new ApiErrorHandler();
        IllegalArgumentException ex = new IllegalArgumentException();
        var method = ApiErrorHandler.class.getDeclaredMethod("invalid", IllegalArgumentException.class);
        method.setAccessible(true);

        ResponseEntity<?> response = assertDoesNotThrow(() -> {
            try {
                return (ResponseEntity<?>) method.invoke(handler, ex);
            } catch (java.lang.reflect.InvocationTargetException ite) {
                if (ite.getCause() instanceof RuntimeException re) throw re;
                throw new RuntimeException(ite.getCause());
            }
        }, "ApiErrorHandler.invalid must handle null exception message without throwing NPE from Map.of");
        assertEquals(400, response.getStatusCode().value());
    }

    @Test
    void workspaceSmtpAdapterRejectsNullResourceWithMailParseExceptionNotNpe() {
        WorkspaceSmtpAdapter adapter = new WorkspaceSmtpAdapter(
                mock(JavaMailSender.class), "https://app.utbridora.vn", "noreply@utbridora.vn");

        assertThrows(MailParseException.class,
                () -> adapter.send("user@ut.edu.vn", UUID.randomUUID().toString(), null, UUID.randomUUID().toString()),
                "send() with null resource must throw MailParseException, not NullPointerException from Set.of.contains(null)");
    }
}
