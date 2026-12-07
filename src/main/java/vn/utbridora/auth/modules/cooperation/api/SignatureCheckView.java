package vn.utbridora.auth.modules.cooperation.api;

import java.time.Instant;
import java.util.List;

/**
 * Result of checking the signed attestation among a verification's evidence files.
 * status: NOT_PROVIDED (no signed PDF), VALID, INVALID, DISABLED. mode: MOCK or LIVE.
 * attestationCode is only returned to the enterprise that owns the verification.
 */
public record SignatureCheckView(String verificationId, int submissionNo, String mode, String status, String attestationCode,
                                 String fileId, String fileName, String signerName, String certificateTaxCode, String issuerName,
                                 String serialNumber, Instant certificateValidFrom, Instant certificateValidUntil, Instant signedAt,
                                 boolean revocationChecked, List<Check> checks, List<String> reasons, Instant checkedAt) {
    public record Check(String key, boolean passed, String label) {}
}
