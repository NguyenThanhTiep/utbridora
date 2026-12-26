package vn.utbridora.auth.partner;

import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.files.FileReadPort;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.modules.cooperation.application.SignatureAttestationService;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.tokens.ActivationMailCipher;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PartnerAndRecordsUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";
    private static final String KEY = "33333333-3333-4333-8333-333333333333";

    private static Authentication auth(String userId) {
        var t = new TestingAuthenticationToken(new AppPrincipal(userId, "user@example.test", null, 1L, List.of()), "n/a");
        t.setAuthenticated(true);
        return t;
    }

    @Test
    void workflowValuesWhitespaceSlashesAndEmailBranches() {
        assertEquals("", WorkflowValues.stripUnicode(""));
        assertEquals("", WorkflowValues.stripUnicode(" \t\n\r\u0085\u00A0\u1680\u2000\u200A\u2028\u2029\u202F\u205F\u3000"));
        assertEquals("abc", WorkflowValues.stripUnicode("\t\n\r \u0085\u00A0\u1680abc\u2000\u200A\u2028\u2029\u202F\u205F\u3000"));
        assertEquals("x", WorkflowValues.stripUnicode("x"));

        assertEquals("", WorkflowValues.stripTrailingSlashes(""));
        assertEquals("", WorkflowValues.stripTrailingSlashes("///"));
        assertEquals("https://a.test", WorkflowValues.stripTrailingSlashes("https://a.test///"));
        assertEquals("https://a.test", WorkflowValues.stripTrailingSlashes("https://a.test"));

        assertFalse(WorkflowValues.isValidEmail(null));
        assertFalse(WorkflowValues.isValidEmail(""));
        assertFalse(WorkflowValues.isValidEmail("no-at-sign"));
        assertFalse(WorkflowValues.isValidEmail("@example.com"));
        assertFalse(WorkflowValues.isValidEmail("user@"));
        assertFalse(WorkflowValues.isValidEmail("a@b@c.com"));
        assertFalse(WorkflowValues.isValidEmail("a b@example.com"));
        assertFalse(WorkflowValues.isValidEmail("user@localhost"));
        assertFalse(WorkflowValues.isValidEmail("user@.example.com"));
        assertFalse(WorkflowValues.isValidEmail("user@example.com."));
        assertFalse(WorkflowValues.isValidEmail("user@example..com"));
        assertTrue(WorkflowValues.isValidEmail("user.name@sub.example.com"));
    }

    @Test
    void trainedQaRetrieverRecordsEqualsHashCodeAndToString() throws Exception {
        Class<?> docClass = Class.forName("vn.utbridora.auth.partner.TrainedQaRetriever$Document");
        Constructor<?> docCtor = docClass.getDeclaredConstructors()[0];
        docCtor.setAccessible(true);
        List<AssistantController.Action> act1 = List.of(new AssistantController.Action("a", "b", "c"));
        List<AssistantController.Action> act2 = List.of(new AssistantController.Action("d", "e", "f"));

        Object d1 = docCtor.newInstance("id1", "PUBLIC", "INT1", "ans1", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.5});
        Object dSame = docCtor.newInstance("id1", "PUBLIC", "INT1", "ans1", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.5});
        assertEquals(d1, dSame);
        assertEquals(d1.hashCode(), dSame.hashCode());
        assertTrue(d1.toString().contains("id1"));
        assertNotEquals(d1, "not-a-doc");
        assertNotEquals(d1, docCtor.newInstance("id2", "PUBLIC", "INT1", "ans1", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "AUTH", "INT1", "ans1", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "PUBLIC", "INT2", "ans1", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "PUBLIC", "INT1", "ans2", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "PUBLIC", "INT1", "ans1", act2, List.of("s1"), new int[]{1, 2}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "PUBLIC", "INT1", "ans1", act1, List.of("s2"), new int[]{1, 2}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "PUBLIC", "INT1", "ans1", act1, List.of("s1"), new int[]{3}, new double[]{0.5}));
        assertNotEquals(d1, docCtor.newInstance("id1", "PUBLIC", "INT1", "ans1", act1, List.of("s1"), new int[]{1, 2}, new double[]{0.9}));

        Class<?> artClass = Class.forName("vn.utbridora.auth.partner.TrainedQaRetriever$Artifact");
        Constructor<?> artCtor = artClass.getDeclaredConstructors()[0];
        artCtor.setAccessible(true);
        Map<String, Integer> wv1 = Map.of("w", 0), wv2 = Map.of("w", 1);
        Map<String, Integer> cv1 = Map.of("c", 0), cv2 = Map.of("c", 1);
        Map<String, Double> fw1 = Map.of("f", 1.0), fw2 = Map.of("f", 2.0);
        Object a1 = artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, fw1, List.of(d1), List.of());
        Object aSame = artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, fw1, List.of(dSame), List.of());
        assertEquals(a1, aSame);
        assertEquals(a1.hashCode(), aSame.hashCode());
        assertTrue(a1.toString().contains("entries=1"));
        assertTrue(artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, fw1, null, List.of()).toString().contains("entries=0"));
        assertNotEquals(a1, "other");
        assertNotEquals(a1, artCtor.newInstance(wv2, new double[]{1.0}, cv1, new double[]{2.0}, fw1, List.of(d1), List.of()));
        assertNotEquals(a1, artCtor.newInstance(wv1, new double[]{9.0}, cv1, new double[]{2.0}, fw1, List.of(d1), List.of()));
        assertNotEquals(a1, artCtor.newInstance(wv1, new double[]{1.0}, cv2, new double[]{2.0}, fw1, List.of(d1), List.of()));
        assertNotEquals(a1, artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{9.0}, fw1, List.of(d1), List.of()));
        assertNotEquals(a1, artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, fw2, List.of(d1), List.of()));
        assertNotEquals(a1, artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, fw1, List.of(), List.of()));
        assertNotEquals(a1, artCtor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, fw1, List.of(d1), null));
    }

    @Test
    void trainedIntentModelArtifactEqualsHashCodeAndToString() throws Exception {
        Class<?> artClass = Class.forName("vn.utbridora.auth.partner.TrainedIntentModel$Artifact");
        Constructor<?> ctor = artClass.getDeclaredConstructors()[0];
        ctor.setAccessible(true);
        Map<String, Integer> wv1 = Map.of("w", 0), wv2 = Map.of("w", 1);
        Map<String, Integer> cv1 = Map.of("c", 0), cv2 = Map.of("c", 1);
        Map<String, Double> fw1 = Map.of("f", 1.0), fw2 = Map.of("f", 2.0);
        Object a1 = ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of());
        Object aSame = ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of());
        assertEquals(a1, aSame);
        assertEquals(a1.hashCode(), aSame.hashCode());
        assertTrue(a1.toString().contains("confidenceThreshold=0.5"));
        assertNotEquals(a1, "x");
        assertNotEquals(a1, ctor.newInstance(wv2, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{9.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv2, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{9.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"B"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{2.0}}, new double[]{0.1}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.2}, fw1, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw2, 0.5, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.8, List.of()));
        assertNotEquals(a1, ctor.newInstance(wv1, new double[]{1.0}, cv1, new double[]{2.0}, new String[]{"A"}, new double[][]{{1.0}}, new double[]{0.1}, fw1, 0.5, null));
    }

    @Test
    void publicArticleCoverRecordsAndCipherAndPdfRecords() throws Exception {
        for (String name : List.of("vn.utbridora.auth.partner.PublicArticleController$CoverBlob",
            "vn.utbridora.auth.partner.PublicArticleController$SanitizedCover")) {
            Constructor<?> c = Class.forName(name).getDeclaredConstructors()[0];
            c.setAccessible(true);
            Object r1 = c.newInstance("image/png", new byte[]{1, 2});
            Object r2 = c.newInstance("image/png", new byte[]{1, 2});
            assertEquals(r1, r2);
            assertEquals(r1.hashCode(), r2.hashCode());
            assertTrue(r1.toString().contains("2B"));
            assertTrue(c.newInstance("image/png", (Object) null).toString().contains("0B"));
            assertNotEquals(r1, "other");
            assertNotEquals(r1, c.newInstance("image/jpeg", new byte[]{1, 2}));
            assertNotEquals(r1, c.newInstance("image/png", new byte[]{3}));
        }

        var pdf1 = new SignatureAttestationService.PdfFile("a.pdf", new byte[]{1, 2});
        var pdf2 = new SignatureAttestationService.PdfFile("a.pdf", new byte[]{1, 2});
        assertEquals(pdf1, pdf2);
        assertEquals(pdf1.hashCode(), pdf2.hashCode());
        assertTrue(pdf1.toString().contains("2B"));
        assertTrue(new SignatureAttestationService.PdfFile("a.pdf", null).toString().contains("0B"));
        assertNotEquals(pdf1, "x");
        assertNotEquals(pdf1, new SignatureAttestationService.PdfFile("b.pdf", new byte[]{1, 2}));
        assertNotEquals(pdf1, new SignatureAttestationService.PdfFile("a.pdf", new byte[]{9}));
    }

    @Test
    void activationMailCipherEncryptedEqualsHashCodeAndToString() {
        var enc1 = new ActivationMailCipher.Encrypted(new byte[]{1}, "k1", new byte[]{2}, new byte[]{3});
        var enc2 = new ActivationMailCipher.Encrypted(new byte[]{1}, "k1", new byte[]{2}, new byte[]{3});
        assertEquals(enc1, enc2);
        assertEquals(enc1.hashCode(), enc2.hashCode());
        assertTrue(enc1.toString().contains("1B"));
        assertTrue(new ActivationMailCipher.Encrypted(null, "k1", new byte[]{2}, new byte[]{3}).toString().contains("0B"));
        assertNotEquals(enc1, "x");
        assertNotEquals(enc1, new ActivationMailCipher.Encrypted(new byte[]{9}, "k1", new byte[]{2}, new byte[]{3}));
        assertNotEquals(enc1, new ActivationMailCipher.Encrypted(new byte[]{1}, "k2", new byte[]{2}, new byte[]{3}));
        assertNotEquals(enc1, new ActivationMailCipher.Encrypted(new byte[]{1}, "k1", new byte[]{9}, new byte[]{3}));
        assertNotEquals(enc1, new ActivationMailCipher.Encrypted(new byte[]{1}, "k1", new byte[]{2}, new byte[]{9}));
    }

    @Test
    void partnerReferencesReadAndVisibleCodesAllBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authz = mock(PartnerAuthority.class);
        DirectoryReadBudget budget = mock(DirectoryReadBudget.class);
        var service = new PartnerReferences(jdbc, authz, budget);
        Authentication user = auth(U1);
        when(authz.current(user)).thenReturn(U1);

        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM partner_reference_catalog"), eq(Long.class), any(Object[].class)))
            .thenReturn(0L, 1L);
        when(jdbc.queryForList(startsWith("SELECT namespace,code,label"), any(Object[].class)))
            .thenReturn(List.of(), List.of(Map.of("namespace", "NS", "code", "IT", "label", "CNTT", "kind", "SECTOR", "source_label", "src")));

        var emptyRes = service.read(user, U2, true, null, null, 0, 10);
        assertEquals("NO_RESULTS", emptyRes.get("emptyReason"));
        var fullRes = service.read(user, U2, false, "SECTOR", "NS", 0, 10);
        assertNull(fullRes.get("emptyReason"));
        assertEquals(1, ((List<?>) fullRes.get("items")).size());

        JsonNode data = PartnerJson.tree(Map.of(
            "sectorRefs", List.of(Map.of("namespace", "NS", "code", "IT")),
            "locationCodes", List.of("HCM")));
        when(jdbc.queryForObject(contains("early_allowed=true"), eq(Long.class), eq("NS"), eq("IT"))).thenReturn(1L);
        when(jdbc.queryForObject(contains("organization_id=?"), eq(Long.class), eq("NS"), eq("IT"), eq(U2))).thenReturn(0L);
        when(jdbc.queryForObject(contains("early_allowed=true"), eq(Long.class), eq("HCM"))).thenReturn(1L);
        when(jdbc.queryForObject(contains("organization_id=?"), eq(Long.class), eq("HCM"), eq(U2))).thenReturn(0L);

        assertEquals(1, ((List<?>) service.visibleCodes(U2, data, true, true)).size());
        assertEquals(0, ((List<?>) service.visibleCodes(U2, data, false, true)).size());
        assertEquals(1, ((List<?>) service.visibleCodes(U2, data, true, false)).size());
        assertEquals(0, ((List<?>) service.visibleCodes(U2, data, false, false)).size());
    }

    @Test
    void partnerProfilesConstructorsAndValidateContentAndPartnerJsonFormats() throws Exception {
        var profiles = new PartnerProfiles(mock(JdbcTemplate.class), mock(PartnerAuthority.class),
            mock(DirectoryReadBudget.class), mock(FileReadPort.class), mock(OperationLedger.class),
            mock(AuditService.class), Clock.fixed(Instant.parse("2026-06-01T00:00:00Z"), ZoneOffset.UTC));
        assertNotNull(profiles);
        var fullProfiles = new PartnerProfiles(mock(JdbcTemplate.class), mock(PartnerAuthority.class),
            mock(DirectoryReadBudget.class), mock(FileReadPort.class), mock(OperationLedger.class),
            mock(AuditService.class), Clock.fixed(Instant.parse("2026-06-01T00:00:00Z"), ZoneOffset.UTC),
            mock(FileService.class), mock(PartnerReferences.class), mock(ConnectionReadiness.class),
            mock(PartnerActivity.class), mock(DirectoryCandidates.class));
        assertNotNull(fullProfiles);

        Method validateContent = PartnerProfiles.class.getDeclaredMethod("validateContent", JsonNode.class, boolean.class);
        validateContent.setAccessible(true);

        Map<String, Object> validDraft = new LinkedHashMap<>();
        validDraft.put("summary", "Mo ta ngan");
        validDraft.put("description", "Mo ta chi tiet");
        validDraft.put("conditions", "Dieu kien");
        validDraft.put("locationCodes", List.of("HCM"));
        validDraft.put("sectorRefs", List.of(Map.of("namespace", "NS", "code", "IT")));
        validDraft.put("periods", List.of(Map.of("startDate", "2026-01-01", "endDate", "2026-06-01")));
        validDraft.put("workItems", List.of("Backend"));
        validDraft.put("mentorSupport", "Co mentor");
        validDraft.put("expectedPlaces", 5);
        validDraft.put("website", "https://example.com");
        validDraft.put("contacts", List.of(
            Map.of("kind", "EMAIL", "label", "Email", "value", "hr@example.com"),
            Map.of("kind", "PHONE", "label", "Phone", "value", "+84 901-234-567"),
            Map.of("kind", "WEBSITE", "label", "Web", "value", "https://example.com")));
        validDraft.put("acceptingConnections", true);
        validDraft.put("logoFileId", null);
        validDraft.put("coverFileId", null);
        JsonNode validDraftNode = PartnerJson.tree(validDraft);
        assertDoesNotThrow(() -> invokeUnwrap(validateContent, fullProfiles, validDraftNode, false));

        for (Map<String, Object> badContact : List.of(
            Map.<String, Object>of("kind", "EMAIL", "label", "Email", "value", "bad-email"),
            Map.<String, Object>of("kind", "PHONE", "label", "Phone", "value", "12"),
            Map.<String, Object>of("kind", "WEBSITE", "label", "Web", "value", "http://example.com"),
            Map.<String, Object>of("kind", "WEBSITE", "label", "Web", "value", "https:///nohost"),
            Map.<String, Object>of("kind", "WEBSITE", "label", "Web", "value", "https://user:pass@example.com"))) {
            Map<String, Object> bad = new LinkedHashMap<>(validDraft);
            bad.put("contacts", List.of(badContact));
            JsonNode badNode = PartnerJson.tree(bad);
            assertThrows(OperationFailure.class, () -> invokeUnwrap(validateContent, fullProfiles, badNode, false));
        }
        Map<String, Object> badPeriod = new LinkedHashMap<>(validDraft);
        badPeriod.put("periods", List.of(Map.of("startDate", "2026-07-01", "endDate", "2026-06-01")));
        JsonNode badPeriodNode = PartnerJson.tree(badPeriod);
        assertThrows(OperationFailure.class, () -> invokeUnwrap(validateContent, fullProfiles, badPeriodNode, false));
    }

    @Test
    void partnerJsonStringFormatValidationBranches() throws Exception {
        Method validate = PartnerJson.class.getDeclaredMethod("validate", JsonNode.class, JsonNode.class);
        validate.setAccessible(true);
        JsonNode dateSchema = PartnerJson.tree(Map.of("type", "string", "format", "date"));
        JsonNode dtSchema = PartnerJson.tree(Map.of("type", "string", "format", "date-time"));
        JsonNode uuidSchema = PartnerJson.tree(Map.of("type", "string", "format", "uuid"));
        JsonNode uriSchema = PartnerJson.tree(Map.of("type", "string", "format", "uri"));

        JsonNode okDate = PartnerJson.tree("2026-06-01"), badDate = PartnerJson.tree("2026/06/01");
        JsonNode okDt = PartnerJson.tree("2026-06-01T10:00:00Z"), badDt = PartnerJson.tree("2026-06-01T10:00:00+07:00");
        JsonNode okUuid = PartnerJson.tree(U1), badUuid = PartnerJson.tree("not-uuid");
        JsonNode okUri = PartnerJson.tree("https://example.com");
        JsonNode badScheme = PartnerJson.tree("http://example.com");
        JsonNode noHost = PartnerJson.tree("https:///path");
        JsonNode withUser = PartnerJson.tree("https://u@example.com");

        assertDoesNotThrow(() -> invokeUnwrap(validate, null, okDate, dateSchema));
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(validate, null, badDate, dateSchema));
        assertDoesNotThrow(() -> invokeUnwrap(validate, null, okDt, dtSchema));
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(validate, null, badDt, dtSchema));
        assertDoesNotThrow(() -> invokeUnwrap(validate, null, okUuid, uuidSchema));
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(validate, null, badUuid, uuidSchema));
        assertDoesNotThrow(() -> invokeUnwrap(validate, null, okUri, uriSchema));
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(validate, null, badScheme, uriSchema));
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(validate, null, noHost, uriSchema));
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(validate, null, withUser, uriSchema));
    }

    @Test
    @SuppressWarnings("unchecked")
    void partnerConnectionsAndNetworkReviewCasesSqlBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority pa = mock(PartnerAuthority.class);
        ConnectionReadiness readiness = mock(ConnectionReadiness.class);
        OperationLedger ledger = mock(OperationLedger.class);
        AuditService audit = mock(AuditService.class);
        NetworkNotices notices = mock(NetworkNotices.class);
        ObjectProvider<PartnerProfiles> profilesProvider = mock(ObjectProvider.class);
        PartnerReferences refs = mock(PartnerReferences.class);
        Clock clock = Clock.fixed(Instant.parse("2026-06-01T00:00:00Z"), ZoneOffset.UTC);

        var conn = new PartnerConnections(jdbc, pa, readiness, ledger, audit, clock, notices, profilesProvider, refs);
        when(readiness.enabled()).thenReturn(true);
        Map<String, Object> connRow = Map.of("id", U1);
        when(jdbc.queryForList(eq("SELECT * FROM network_connections WHERE id=?"), eq(U1))).thenReturn(List.of(connRow));
        when(jdbc.queryForList(eq("SELECT * FROM network_connections WHERE id=? FOR UPDATE"), eq(U1))).thenReturn(List.of(connRow));
        when(jdbc.queryForList(eq("SELECT * FROM network_connections WHERE id=?"), eq(U2))).thenReturn(List.of());
        assertEquals(U1, conn.row(U1, false).get("id"));
        assertEquals(U1, conn.row(U1, true).get("id"));
        assertThrows(OperationFailure.class, () -> conn.row(U2, false));

        Authentication user = auth(U1);
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM network_connections"), eq(Long.class),
            any(), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(0L);
        when(jdbc.queryForList(startsWith("SELECT * FROM network_connections"),
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        assertEquals(0L, conn.list(user, U2, null, null, 0, 10).get("totalElements"));
        assertEquals(0L, conn.list(user, U2, "INCOMING", "PENDING", 0, 10).get("totalElements"));
        assertEquals(0L, conn.list(user, U2, "OUTGOING", null, 0, 10).get("totalElements"));
        assertThrows(OperationFailure.class, () -> conn.list(user, U2, "BAD", null, 0, 10));
        assertThrows(OperationFailure.class, () -> conn.list(user, U2, "ALL", "BAD", 0, 10));

        // NetworkReviewCases
        JdbcTemplate jdbc2 = mock(JdbcTemplate.class);
        OrganizationAuthority orgAuth = mock(OrganizationAuthority.class);
        OperationLedger ledger2 = mock(OperationLedger.class);
        var cases = new NetworkReviewCases(jdbc2, pa, orgAuth, ledger2, clock, notices, mock(FileReadPort.class), mock(AuthorizationPolicy.class));
        org.springframework.test.util.ReflectionTestUtils.setField(cases, "enabled", true);
        Map<String, Object> caseRow = new LinkedHashMap<>();
        caseRow.put("id", U1);
        caseRow.put("requester_id", U1);
        caseRow.put("application_id", U2);
        caseRow.put("state", "DRAFT");
        caseRow.put("version", 1L);
        caseRow.put("current_sequence", 1);
        caseRow.put("created_at", java.sql.Timestamp.from(clock.instant()));
        caseRow.put("updated_at", java.sql.Timestamp.from(clock.instant()));
        caseRow.put("draft_json", "{\"message\":\"hi\",\"evidence\":[]}");
        when(jdbc2.queryForList(contains("network_review_cases WHERE id=?"), anyString())).thenReturn(List.of(caseRow));
        assertEquals(U1, cases.row(U1, false).get("id"));
        assertEquals(U1, cases.row(U1, true).get("id"));
        when(jdbc2.queryForList(contains("network_review_cases WHERE id=?"), eq(U2))).thenReturn(List.of());
        assertThrows(OperationFailure.class, () -> cases.row(U2, false));

        when(pa.current(user)).thenReturn(U1);
        when(pa.caseRepresentatives(U2)).thenReturn(List.of(U1));
        when(jdbc2.queryForObject(contains("FROM organization_applications WHERE id=? AND owner_user_id=?"), eq(Long.class), eq(U2), eq(U1))).thenReturn(1L);
        when(jdbc2.queryForMap(eq("SELECT school_id,enterprise_id FROM network_connections WHERE id=?"), eq(U2))).thenReturn(Map.of("school_id", U2, "enterprise_id", U1));
        when(jdbc2.queryForObject(contains("FROM organization_mandates WHERE organization_id=?"), eq(Long.class), eq(U2), eq(U1))).thenReturn(1L);
        when(jdbc2.queryForList(startsWith("SELECT created_at FROM network_review_cases"), any(Object[].class))).thenReturn(List.of());
        when(jdbc2.queryForList(contains("FROM network_review_case_grants"), any(Object[].class))).thenReturn(List.of());
        when(jdbc2.queryForList(startsWith("SELECT * FROM network_review_cases WHERE id=?"), anyString())).thenReturn(List.of(caseRow));
        when(jdbc2.queryForList(startsWith("SELECT id,kind"), anyString())).thenReturn(List.of());
        when(jdbc2.queryForList(startsWith("SELECT * FROM network_review_case_entries"), anyString())).thenReturn(List.of());
        when(ledger2.execute(any(), eq(Map.class), any(), any())).thenAnswer(inv -> {
            java.util.function.Supplier<Map<String, Object>> fn = inv.getArgument(2);
            return fn.get();
        });
        for (String kind : List.of("APPLICATION", "CONNECTION", "ORGANIZATION")) {
            JsonNode in = PartnerJson.tree(Map.of("kind", kind, "contextId", U2, "message", "hello"));
            var created = cases.create(user, KEY, in);
            assertNotNull(created);
        }
        verify(jdbc2).update(contains("application_id,draft_json"), any(), any(), any(), any(), any(), any());
        verify(jdbc2).update(contains("connection_id,draft_json"), any(), any(), any(), any(), any(), any());
        verify(jdbc2).update(contains("organization_id,draft_json"), any(), any(), any(), any(), any(), any());
    }

    private static void invokeUnwrap(Method m, Object target, Object... args) throws Exception {
        try {
            m.invoke(target, args);
        } catch (InvocationTargetException e) {
            if (e.getCause() instanceof RuntimeException re) throw re;
            throw e;
        }
    }
}
