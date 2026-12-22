package vn.utbridora.auth.modules.cooperation.api;

import java.time.Instant;
import java.util.List;

/**
 * Result of checking the signed attestation among a verification's evidence files.
 * status: NOT_PROVIDED (no signed PDF), VALID, INVALID, DISABLED. mode: MOCK or LIVE.
 * attestationCode is only returned to the enterprise that owns the verification. submittedAt is when the server received the
 * checked file; validity is judged at that time.
 */
public record SignatureCheckView(String verificationId, int submissionNo, String mode, String status, String attestationCode,
                                 String fileId, String fileName, String signerName, String certificateTaxCode, String issuerName,
                                 String serialNumber, Instant certificateValidFrom, Instant certificateValidUntil, Instant signedAt,
                                 Instant submittedAt, boolean revocationChecked, List<Check> checks, List<String> reasons, Instant checkedAt) {
    /** state: PASS, FAIL or UNKNOWN (could not be asked, for example when the issuer's revocation service does not answer). */
    public record Check(String key, String state, boolean passed, String label) {
        public static Check of(String key, boolean passed, String label) { return new Check(key, passed ? "PASS" : "FAIL", passed, label); }
    }
}
