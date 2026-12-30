package vn.utbridora.auth.modules.taxonomy.domain;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SkillNameUnicodeBoundaryRegressionTest {
    @Test void mixedUnicodeSeparatorsCollapseWithoutChangingTheLookupKey() {
        String name = "\u2028  Ｊａｖａ\u2029\u00a0\u2003Spring\tBOOT\u2028";
        assertEquals("java spring boot", SkillNameNormalizer.normalize(name));
    }
    @Test void expansionAtTheColumnBoundaryKeepsTheExactNormalizedPrefix() {
        assertEquals("x".repeat(125) + "ffi", SkillNameNormalizer.normalize("X".repeat(125) + "\ufb03"));
        String clipped = SkillNameNormalizer.normalize("X".repeat(126) + "\ufb03");
        assertEquals("x".repeat(126) + "ff", clipped);
        assertEquals(128, clipped.length());
        assertEquals(clipped, SkillNameNormalizer.normalize(clipped));
    }
}
