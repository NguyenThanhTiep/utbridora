package vn.utbridora.auth.basic;

import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.tokens.ActivationMailCipher;
import vn.utbridora.auth.tokens.TokenCodec;

import static org.junit.jupiter.api.Assertions.*;

class BasicTokenCodecCipherTest {

    private static String keyBase64(byte fill) {
        byte[] key = new byte[32];
        java.util.Arrays.fill(key, fill);
        return Base64.getEncoder().encodeToString(key);
    }

    @Test
    void tokenGenerateProducesUniqueUrlSafeHighEntropyTokens() {
        String first = TokenCodec.generate();
        String second = TokenCodec.generate();

        assertNotNull(first);
        assertEquals(43, first.length());
        assertFalse(first.contains("="));
        assertNotEquals(first, second);
    }

    @Test
    void tokenHashIsDeterministicSha256Hex() {
        String h1 = TokenCodec.hash("raw-token-value");
        String h2 = TokenCodec.hash("raw-token-value");
        String h3 = TokenCodec.hash("different-token-value");

        assertEquals(64, h1.length());
        assertEquals(h1, h2);
        assertNotEquals(h1, h3);
    }

    @Test
    void activationRequestProofBindsRawTokenPasswordAndDisplayName() {
        String proof1 = TokenCodec.activationRequestProof("raw-1", "StrongPass!1", "Ngo Thanh Giau");
        String proof2 = TokenCodec.activationRequestProof("raw-1", "StrongPass!1", "Ngo Thanh Giau");
        String diffPass = TokenCodec.activationRequestProof("raw-1", "OtherPass!2", "Ngo Thanh Giau");
        String diffName = TokenCodec.activationRequestProof("raw-1", "StrongPass!1", "Other User");

        assertEquals(64, proof1.length());
        assertEquals(proof1, proof2);
        assertNotEquals(proof1, diffPass);
        assertNotEquals(proof1, diffName);
    }

    @Test
    void activationMailCipherRoundTripsWithMatchingAadAndSupportsKeyRotation() {
        String keyring = "{\"k1\":\"" + keyBase64((byte) 1) + "\",\"k2\":\"" + keyBase64((byte) 2) + "\"}";
        ActivationMailCipher cipherV1 = new ActivationMailCipher("k1", keyring);
        ActivationMailCipher cipherV2 = new ActivationMailCipher("k2", keyring);
        String claimId = UUID.randomUUID().toString();
        String mailId = UUID.randomUUID().toString();

        ActivationMailCipher.Encrypted sealed = cipherV1.encrypt("secret-token-123", claimId, 1L, mailId, "ORG_EMAIL_VERIFY_V1");
        assertEquals("k1", sealed.keyId());
        assertEquals(12, sealed.nonce().length);
        assertEquals(16, sealed.tag().length);
        assertEquals("secret-token-123", cipherV2.decrypt(sealed, claimId, 1L, mailId, "ORG_EMAIL_VERIFY_V1"));
    }

    @Test
    void activationMailCipherRejectsTamperedAadMissingKeyAndInvalidKeyring() {
        String keyring = "{\"k1\":\"" + keyBase64((byte) 7) + "\"}";
        ActivationMailCipher cipher = new ActivationMailCipher("k1", keyring);
        String claimId = UUID.randomUUID().toString();
        String mailId = UUID.randomUUID().toString();

        ActivationMailCipher.Encrypted sealed = cipher.encrypt("token-abc", claimId, 2L, mailId);
        OperationFailure wrongGen = assertThrows(OperationFailure.class, () -> cipher.decrypt(sealed, claimId, 3L, mailId));
        assertEquals(503, wrongGen.status);
        assertEquals("TOKEN_DELIVERY_UNAVAILABLE", wrongGen.code);

        OperationFailure badTemplate = assertThrows(OperationFailure.class, () -> cipher.encrypt("token-abc", claimId, 1L, mailId, "UNKNOWN_TEMPLATE"));
        assertEquals(503, badTemplate.status);

        ActivationMailCipher unconfigured = new ActivationMailCipher("missing", "");
        OperationFailure unavailable = assertThrows(OperationFailure.class, unconfigured::requireReady);
        assertEquals(503, unavailable.status);

        assertThrows(IllegalStateException.class, () -> new ActivationMailCipher("k1", "{\"k1\":\"short\"}"));
    }
}
