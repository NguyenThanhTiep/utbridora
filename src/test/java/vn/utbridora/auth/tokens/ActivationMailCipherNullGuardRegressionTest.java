package vn.utbridora.auth.tokens;

import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class ActivationMailCipherNullGuardRegressionTest {

    @Test
    void handlesNullActiveKeyIdNullEncryptedKeyIdAndNullTemplateWith503() {
        String keyB64 = Base64.getEncoder().encodeToString(new byte[32]);
        String keyring = "{\"k1\":\"" + keyB64 + "\"}";

        ActivationMailCipher nullActiveKey = new ActivationMailCipher(null, keyring);
        OperationFailure readyFail = assertThrows(OperationFailure.class, nullActiveKey::requireReady);
        assertEquals(503, readyFail.status);
        assertEquals("TOKEN_DELIVERY_UNAVAILABLE", readyFail.code);

        ActivationMailCipher cipher = new ActivationMailCipher("k1", keyring);
        ActivationMailCipher.Encrypted nullKeyEncrypted = new ActivationMailCipher.Encrypted(
            new byte[16], null, new byte[12], new byte[16]);
        OperationFailure decryptNullKey = assertThrows(OperationFailure.class,
            () -> cipher.decrypt(nullKeyEncrypted, UUID.randomUUID().toString(), 1L, UUID.randomUUID().toString()));
        assertEquals(503, decryptNullKey.status);

        OperationFailure nullTemplate = assertThrows(OperationFailure.class,
            () -> cipher.encrypt("secret", UUID.randomUUID().toString(), 1L, UUID.randomUUID().toString(), null));
        assertEquals(503, nullTemplate.status);

        String claim = UUID.randomUUID().toString();
        String mail = UUID.randomUUID().toString();
        ActivationMailCipher.Encrypted sealed = cipher.encrypt("raw-token-123", claim, 1L, mail, "STUDENT_ACTIVATION_V1");
        assertEquals("raw-token-123", cipher.decrypt(sealed, claim, 1L, mail, "STUDENT_ACTIVATION_V1"));
    }
}
