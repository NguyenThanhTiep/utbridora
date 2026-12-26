package vn.utbridora.auth.modules.cooperation.api;

import java.time.Instant;
import java.util.List;

/**
 * eKYC DEMO result for the person who submitted an enterprise verification. status: NOT_PROVIDED, VERIFIED, FAILED, DISABLED.
 * Only the name on the card, the last 4 digits of its number and the date of birth (ISO yyyy-MM-dd) are kept; no image is stored.
 */
public record EkycView(String verificationId, int submissionNo, String mode, String status, String fullName, String cardLast4,
                       String birthDate, Integer faceSimilarity, List<Check> checks, List<String> reasons, Instant checkedAt) {
    /** state: PASS, FAIL or UNKNOWN (an earlier step failed, so this one could not be judged). */
    public record Check(String key, String state, boolean passed, String label) {}
}
