package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class CoreRowClassifierTest {
    private final IngestionJson json = new IngestionJson();
    private final CoreRowClassifier policy = new CoreRowClassifier(json);
    private final NativeLexicalParser parser = new NativeLexicalParser();
    private final JdbcIngestionAuthority.Connection connection = new JdbcIngestionAuthority.Connection(UUID.randomUUID(), UUID.randomUUID(),
            UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
            LocalDate.parse("2026-12-21"), "JOURNAL", null, null, "1", "r1", 1);
    private static final String HEADER = "schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision\n";
    private static final String ROW = "1,J1,AN01,2026-12-22,W1, Title ,DONE,2026-12-22T10:00:00+07:00,1";

    @Test void validJournalNormalizesOnlyBusinessProjection() {
        var parsed = csv(ROW); var result = decide(parsed, true);
        assertTrue(result.valid()); assertEquals("Title", result.title()); assertEquals("DONE", result.status());
        assertEquals(" Title ", parsed.records().getFirst().original().get("title").asString());
    }
    @Test void impossibleDateMissingValueAndUnknownAliasBecomeDurableRowErrors() {
        var badDate = decide(csv(ROW.replace("2026-12-22", "2026-02-31")), true);
        assertFalse(badDate.valid()); assertTrue(json.write(badDate.errors()).contains("DF_DATE_INVALID"));
        assertFalse(decide(csv(ROW.replace(" Title ", "")), true).valid());
        var wrong = decide(csv(ROW), false);
        assertFalse(wrong.valid()); assertTrue(json.write(wrong.errors()).contains("DF_UNKNOWN_IDENTITY"));
        assertFalse(json.write(wrong.errors()).contains("AN01"));
    }
    @Test void outsideWeekHasExclusionReasonAndMissingCellsRemainInvalid() {
        var outside = decide(csv(ROW.replace("2026-12-22", "2026-12-28")), true);
        assertTrue(outside.valid());
        assertTrue(json.write(outside.warnings()).contains("EXCLUDED_WITH_REASON"));
        assertFalse(json.write(outside.errors()).contains("DF_DATE_INVALID"));
        assertFalse(decide(csv("1,J1"), true).valid());
    }
    @Test void jsonNativeWrongTypeNeverBecomesValidAfterLexicalNullProjection() {
        var parsed = task("{\"taskKey\":42,\"assigneeAccountId\":\"AN01\",\"workRef\":\"W1\",\"title\":\"Title\",\"status\":\"DONE\",\"createdAt\":\"2026-12-21T10:00:00+07:00\",\"updatedAt\":\"2026-12-22T10:00:00+07:00\",\"sourceRevision\":\"1\"}");
        assertFalse(decide(parsed, true).valid());
        assertTrue(parsed.records().getFirst().original().get("taskKey").isNumber());
    }
    @Test void optionalEvidenceAllowsMissingNullAndClosedObjectsWithOptionalLabel() {
        String base = "\"taskKey\":\"T1\",\"assigneeAccountId\":\"AN01\",\"workRef\":\"W1\",\"title\":\"Title\",\"status\":\"DONE\",\"createdAt\":\"2026-12-21T10:00:00+07:00\",\"updatedAt\":\"2026-12-22T10:00:00+07:00\",\"sourceRevision\":\"1\"";
        assertTrue(decide(task("{" + base + "}"), true).valid());
        assertTrue(decide(task("{" + base + ",\"evidenceMetadata\":null}"), true).valid());
        assertTrue(decide(task("{" + base + ",\"evidenceMetadata\":[{\"kind\":\"NOTE\",\"reference\":\"x\"}]}"), true).valid());
        assertTrue(decide(task("{" + base + ",\"evidenceMetadata\":[{\"kind\":\"URL\",\"reference\":\"https://example.invalid\",\"label\":null}]}"), true).valid());
        assertFalse(decide(task("{" + base + ",\"evidenceMetadata\":{}}"), true).valid());
    }
    @Test void unicodeEdgesAndLineEndingsCanonicalizeWithoutChangingInteriorWhitespace() {
        assertEquals("A  B\nC", CoreRowClassifier.canonical("\u00a0 A  B\r\nC \u00a0"));
        assertEquals("é", CoreRowClassifier.canonical("e\u0301"));
    }
    @Test void timestampsOutsideDatabaseRangeRemainInvalidRowsRatherThanFailingWholeChunk() {
        assertFalse(decide(csv(ROW.replace("2026-12-22T10:00:00+07:00", "0001-01-01T00:00:00Z")), true).valid());
        assertFalse(decide(csv(ROW.replace("2026-12-22T10:00:00+07:00", "+10000-01-01T00:00:00Z")), true).valid());
    }
    private Parsed csv(String row) { return parser.parse((HEADER + row).getBytes(StandardCharsets.UTF_8), Format.CSV); }
    private Parsed task(String record) {
        return parser.parse(("{\"schemaVersion\":\"1\",\"sourceMode\":\"FULL_WEEK_SNAPSHOT\",\"taskSystemId\":\"TASKSYS\",\"projectId\":\"ABC\",\"capturedAt\":\"2026-12-22T10:00:00+07:00\",\"records\":[" + record + "]}").getBytes(StandardCharsets.UTF_8), Format.JSON);
    }
    private CoreRowClassifier.Decision decide(Parsed parsed, boolean mapped) { return policy.classify(connection, parsed, parsed.records().getFirst(), alias -> mapped); }
}
