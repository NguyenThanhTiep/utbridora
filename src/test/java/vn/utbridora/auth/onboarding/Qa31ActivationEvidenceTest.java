package vn.utbridora.auth.onboarding;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class Qa31ActivationEvidenceTest {
    private static final String ORG = "00000000-0000-4000-8000-000000000001";
    private static final Instant NOW = Instant.parse("2026-12-31T00:00:00Z");

    @Test
    void AE01_missingDecisionHasNoProof() {
        assertNull(source(List.of()).read(ORG));
    }

    @Test
    void AE02_ambiguousDecisionHasNoProof() {
        assertNull(source(List.of(row("h1", NOW, "DEMO", "DEMO"),
                                  row("h2", NOW, "DEMO", "DEMO"))).read(ORG));
    }

    @Test
    void AE03_effectiveTimeMustNotBeInTheFuture() {
        assertNull(source(List.of(row("h1", NOW.plusSeconds(1), "DEMO", "DEMO"))).read(ORG));
        assertEquals(NOW, source(List.of(row("h1", NOW, "DEMO", "DEMO"))).read(ORG).get("effectiveAt"));
    }

    @Test
    void AE04_policyAndOrganizationModesMustMatchAndBeSupported() {
        assertNull(source(List.of(row("h1", NOW, "DEMO", "OPERATIONAL"))).read(ORG));
        assertNull(source(List.of(row("h1", NOW, "OTHER", "OTHER"))).read(ORG));
    }

    @Test
    void AE05_projectsModesAndSourceWatermark() {
        var operational = source(List.of(row("h-operation", NOW, "OPERATIONAL", "OPERATIONAL"))).read(ORG);
        var demo = source(List.of(row("h-demo", NOW, "DEMO", "DEMO"))).read(ORG);
        assertEquals(List.of("OPERATIONAL", "MANUAL", "h-operation:7"),
                     List.of(operational.get("dataMode"), operational.get("sourceMode"), operational.get("watermark")));
        assertEquals(List.of("DEMO", "MOCK", "h-demo:7"),
                     List.of(demo.get("dataMode"), demo.get("sourceMode"), demo.get("watermark")));
        assertEquals(NOW, operational.get("effectiveAt"));
        assertEquals(NOW, demo.get("effectiveAt"));
        assertTrue(operational.get("sourceSha256") instanceof String value && value.matches("[a-f0-9]{64}"));
        assertTrue(demo.get("sourceSha256") instanceof String value && value.matches("[a-f0-9]{64}"));
        assertNotEquals(operational.get("sourceSha256"), demo.get("sourceSha256"));
    }

    private static OrganizationActivationEvidence source(List<Map<String, Object>> rows) {
        var jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(argThat(sql -> sql.contains("a.target_organization_id=?")
            && sql.contains("a.purpose='NEW_ORGANIZATION'")
            && sql.contains("a.state='APPROVED'")), eq(ORG))).thenReturn(rows);
        return new OrganizationActivationEvidence(jdbc, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static Map<String, Object> row(String history, Instant time, String policyMode, String organizationMode) {
        return Map.of("application_id", "application", "policy_version", "p1", "submission_no", 2,
                      "history_id", history, "occurred_at", LocalDateTime.ofInstant(time, ZoneOffset.UTC),
                      "application_version", 7, "snapshot_sha256", "a".repeat(64),
                      "rules_json", "{\"mode\":\"" + policyMode + "\"}", "data_mode", organizationMode);
    }
}
