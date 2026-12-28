package vn.utbridora.auth.modules.matching.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.matching.domain.ProtectedAggregatePolicy.ReleaseIdentity;

import static org.junit.jupiter.api.Assertions.*;

class ProtectedAggregatePolicyQaTest {

    private static ReleaseIdentity baseline() {
        return new ReleaseIdentity(
            "ent-1",
            "sch-1",
            "term-2026-1",
            "snap-001",
            "crit-hash-abc",
            "prof-v2",
            "strict-v1",
            "tax-v1"
        );
    }

    @Test
    void eligibleBandEnforcesExactKAnonymityThresholdsAndRejectsNegatives() {
        assertThrows(IllegalArgumentException.class, () -> ProtectedAggregatePolicy.eligibleBand(Long.MIN_VALUE));
        assertThrows(IllegalArgumentException.class, () -> ProtectedAggregatePolicy.eligibleBand(-1L));

        assertEquals("SUPPRESSED", ProtectedAggregatePolicy.eligibleBand(0L));
        assertEquals("SUPPRESSED", ProtectedAggregatePolicy.eligibleBand(4L));
        assertEquals("5-9", ProtectedAggregatePolicy.eligibleBand(5L));
        assertEquals("5-9", ProtectedAggregatePolicy.eligibleBand(9L));
        assertEquals("10-19", ProtectedAggregatePolicy.eligibleBand(10L));
        assertEquals("10-19", ProtectedAggregatePolicy.eligibleBand(19L));
        assertEquals("20+", ProtectedAggregatePolicy.eligibleBand(20L));
        assertEquals("20+", ProtectedAggregatePolicy.eligibleBand(Long.MAX_VALUE));
    }

    @Test
    void releaseIdentityRejectsNullEmptyAndWhitespaceAcrossAllEightFields() {
        List<String> fields = List.of(
            "enterpriseOrgId", "schoolOrgId", "termId", "datasetSnapshotId",
            "criteriaHash", "profileSnapshotVersion", "ruleVersion", "taxonomyVersion"
        );
        for (int idx = 0; idx < fields.size(); idx++) {
            String fieldName = fields.get(idx);
            for (String bad : Arrays.asList(null, "", "   ")) {
                String[] vals = { "ent-1", "sch-1", "term-1", "snap-1", "crit-1", "prof-1", "strict-v1", "tax-v1" };
                vals[idx] = bad;
                IllegalArgumentException err = assertThrows(IllegalArgumentException.class, () ->
                    new ReleaseIdentity(vals[0], vals[1], vals[2], vals[3], vals[4], vals[5], vals[6], vals[7]));
                assertTrue(err.getMessage().contains(fieldName),
                    "Expected error message to name field " + fieldName + " but got: " + err.getMessage());
            }
        }
    }

    @Test
    void fingerprintMatchesIndependentCanonicalSortedJsonSha256GoldenVector() throws Exception {
        String canonicalJson = "{\"criteriaHash\":\"crit-hash-abc\",\"datasetSnapshotId\":\"snap-001\","
            + "\"enterpriseOrgId\":\"ent-1\",\"profileSnapshotVersion\":\"prof-v2\",\"ruleVersion\":\"strict-v1\","
            + "\"schoolOrgId\":\"sch-1\",\"taxonomyVersion\":\"tax-v1\",\"termId\":\"term-2026-1\"}";
        String expected = HexFormat.of().formatHex(
            MessageDigest.getInstance("SHA-256").digest(canonicalJson.getBytes(StandardCharsets.UTF_8))
        );

        String actual = ProtectedAggregatePolicy.fingerprint(baseline());
        assertTrue(actual.matches("[0-9a-f]{64}"));
        assertEquals(expected, actual);
    }

    @Test
    void fingerprintChangesWhenAnySingleOfEightFieldsIsPerturbed() {
        String baseHash = ProtectedAggregatePolicy.fingerprint(baseline());
        for (int idx = 0; idx < 8; idx++) {
            String[] vals = { "ent-1", "sch-1", "term-2026-1", "snap-001", "crit-hash-abc", "prof-v2", "strict-v1", "tax-v1" };
            vals[idx] = vals[idx] + "-mut";
            String mutatedHash = ProtectedAggregatePolicy.fingerprint(
                new ReleaseIdentity(vals[0], vals[1], vals[2], vals[3], vals[4], vals[5], vals[6], vals[7])
            );
            assertNotEquals(baseHash, mutatedHash, "Perturbing field index " + idx + " must change SHA-256 digest");
        }
    }

    @Test
    void fingerprintPreventsBoundaryCollisionViaCanonicalJsonEscaping() {
        ReleaseIdentity left = new ReleaseIdentity(
            "a\",\"b", "c", "term-1", "snap-1", "crit-1", "prof-1", "strict-v1", "tax-v1");
        ReleaseIdentity right = new ReleaseIdentity(
            "a", "b\",\"c", "term-1", "snap-1", "crit-1", "prof-1", "strict-v1", "tax-v1");

        assertNotEquals(
            ProtectedAggregatePolicy.fingerprint(left),
            ProtectedAggregatePolicy.fingerprint(right)
        );
    }

    private static final class Arrays {
        static List<String> asList(String... items) {
            return java.util.Arrays.asList(items);
        }
    }
}
