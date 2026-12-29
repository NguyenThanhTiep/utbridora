package vn.utbridora.auth.modules.taxonomy.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.matching.advisory.AdvisoryPolicy;
import vn.utbridora.auth.modules.matching.domain.AcademicPriority;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier;
import vn.utbridora.auth.modules.student.application.AcademicCatalogManagement;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort.AcademicProgress;
import vn.utbridora.auth.modules.student.port.StudentSemanticSnapshotPort;
import vn.utbridora.auth.modules.taxonomy.api.TaxonomyContracts.UpdateCategoryStatus;
import vn.utbridora.auth.modules.taxonomy.domain.SkillNameNormalizer;
import vn.utbridora.auth.modules.taxonomy.repository.*;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.security.AppPrincipal;

class TaxonomyCatalogMatchingBugQaTest {

    private static Authentication authFor(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void updateCategoryStatusChecksAuthenticationBeforeCategoryLookupOracle() {
        SkillCategoryRepository categories = mock(SkillCategoryRepository.class);
        when(categories.findByCategoryCode("NONEXISTENT")).thenReturn(Optional.empty());
        TaxonomyAccess access = mock(TaxonomyAccess.class);
        SkillTaxonomyService service = new SkillTaxonomyService(
                categories, mock(SkillRepository.class), mock(SkillAliasRepository.class),
                mock(TaxonomyCatalogStateRepository.class), mock(AuditService.class), access);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.updateCategoryStatus(null, "NONEXISTENT", new UpdateCategoryStatus(1L, "DEPRECATED")),
                "Unauthenticated updateCategoryStatus must reject with 401 before querying category existence (404 oracle)");
        assertEquals(401, ex.getStatusCode().value());
        verifyNoInteractions(categories);
    }

    @Test
    void skillNameNormalizerHandlesUnicodeLineSeparatorsAndNfkcExpansionLength() {
        // Unicode line separator U+2028 / paragraph separator U+2029 must be collapsed to single ASCII space
        String withLineSep = "Java\u2028Spring\u2029Boot";
        assertEquals("java spring boot", SkillNameNormalizer.normalize(withLineSep),
                "Unicode separators U+2028/U+2029 must be normalized to spaces");

        // NFKC expansion: 50 'ﬃ' (50 chars) expands to 150 'ffi' chars (>128)
        String expanded = SkillNameNormalizer.normalize("\uFB03".repeat(50));
        assertTrue(expanded.length() <= 128,
                "Normalized skill name must not silently exceed 128-char catalog/column ceiling via NFKC ligature expansion (actual=" + expanded.length() + ")");
    }

    @Test
    void academicCatalogReplaceAllowsDeprecatingMajorThatHasExistingChildEntry() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);
        String termId = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String key = UUID.randomUUID().toString();

        when(jdbc.queryForList(contains("FROM terms WHERE id=?"), eq(termId)))
                .thenReturn(List.of(Map.of("id", termId, "school_org_id", schoolId, "version", 2L, "status", "ACTIVE")));
        when(jdbc.queryForList(contains("SELECT catalog_version FROM academic_catalogs"), eq(String.class), eq(termId)))
                .thenReturn(List.of("academic-v1"));
        when(jdbc.queryForList(contains("FROM academic_catalog_entries"), eq(termId)))
                .thenReturn(List.of(
                        Map.of("kind", "MAJOR", "code", "IT", "name", "CNTT", "status", "ACTIVE", "major_codes_json", "[]"),
                        Map.of("kind", "SPECIALIZATION", "code", "SE", "name", "KTPM", "status", "ACTIVE", "major_codes_json", "[\"IT\"]")));
        when(authority.command(eq(ledger), anyString(), eq(schoolId), anyString(), eq(key), any(), any()))
                .thenAnswer(inv -> {
                    java.util.function.Supplier<?> fn = inv.getArgument(6);
                    return fn.get();
                });

        AcademicCatalogManagement mgmt = new AcademicCatalogManagement(jdbc, authority, ledger);
        JsonNode payload = WorkflowValues.JSON.readTree("""
                {
                  "expectedMandateVersion": 1,
                  "expectedTermVersion": 2,
                  "expectedCatalogVersion": "academic-v1",
                  "entries": [
                    {"kind": "MAJOR", "code": "IT", "name": "CNTT", "status": "DEPRECATED", "majorCodes": []},
                    {"kind": "SPECIALIZATION", "code": "SE", "name": "KTPM", "status": "DEPRECATED", "majorCodes": ["IT"]}
                  ]
                }
                """);

        // In an ACTIVE term, existing child entries cannot be deleted or have majorCodes changed,
        // so deprecating both the MAJOR and its child SPECIALIZATION must not hit a catch-22 422 deadlock!
        assertDoesNotThrow(() -> mgmt.replace(authFor("dean-1"), termId, key, payload),
                "Deprecating a MAJOR together with its DEPRECATED child entry must be allowed instead of deadlocking with 422 CATALOG_INVALID");
    }

    @Test
    void advisoryPolicyRankHandlesNullFitScoreWithoutThrowingNpe() {
        StudentSemanticSnapshotPort.Entry e1 = new StudentSemanticSnapshotPort.Entry(
                "stu-1", "snap-1", 1L, "h1", "sem-1", "sh1", "READY", List.of(), List.of());
        StudentSemanticSnapshotPort.Entry e2 = new StudentSemanticSnapshotPort.Entry(
                "stu-2", "snap-2", 1L, "h2", "sem-2", "sh2", "READY", List.of(), List.of());

        List<AdvisoryPolicy.Unranked> inputs = List.of(
                new AdvisoryPolicy.Unranked(e1, null, 0.85d, false, null),
                new AdvisoryPolicy.Unranked(e2, new BigDecimal("80.00"), 0.85d, false, null));

        List<AdvisoryPolicy.Item> ranked = assertDoesNotThrow(() -> AdvisoryPolicy.rank(inputs),
                "AdvisoryPolicy.rank must handle null fitScore gracefully without throwing NullPointerException");
        assertEquals(2, ranked.size());
    }

    @Test
    void academicPriorityTieBreakerHandlesExplicitNullMapValueWithoutThrowingNpe() {
        Map<String, AcademicProgress> facts = new HashMap<>();
        facts.put("stu-1", null);
        facts.put("stu-2", new AcademicProgress(4, new BigDecimal("120")));

        StrictClassifier.MatchResult r1 = new StrictClassifier.MatchResult("stu-1", "s1", 1L, "h1", "MATCH", new BigDecimal("90"), List.of());
        StrictClassifier.MatchResult r2 = new StrictClassifier.MatchResult("stu-2", "s2", 1L, "h2", "MATCH", new BigDecimal("90"), List.of());

        var comparator = AcademicPriority.ranking(facts);
        assertDoesNotThrow(() -> comparator.compare(r1, r2),
                "AcademicPriority.ranking must treat explicit null value in facts map as UNKNOWN instead of throwing NullPointerException");
    }
}
