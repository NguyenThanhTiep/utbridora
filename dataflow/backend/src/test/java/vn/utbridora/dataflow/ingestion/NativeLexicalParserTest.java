package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class NativeLexicalParserTest {
    private final NativeLexicalParser parser = new NativeLexicalParser();
    private static final String HEADER = "schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision";
    private static final String ROW = "1,J1,AN01,2026-12-22,W1,Title,DONE,2026-12-22T10:00:00+07:00,1";

    @Test void parsesBomAndPreservesExactCsvCellWhitespaceAndOrdinal() {
        Parsed parsed = csv("\uFEFF" + HEADER + "\r\n" + ROW.replace("Title", "  Title  ") + "\r\n");
        assertEquals(1, parsed.records().size());
        assertEquals("  Title  ", parsed.records().getFirst().original().get("title").asString());
        assertEquals(2, parsed.records().getFirst().locator().physicalStartLine());
        assertEquals(1, parsed.records().getFirst().ordinal());
    }

    @Test void quotedCommaNewlineAndEscapedQuoteKeepPhysicalStartLine() {
        Parsed parsed = csv(HEADER + "\r\n" + ROW.replace("Title", "\"One,\r\ntwo \"\"quoted\"\"\"") + "\r\n" + ROW);
        assertEquals("One,\r\ntwo \"quoted\"", parsed.records().getFirst().original().get("title").asString());
        assertEquals(2, parsed.records().getFirst().locator().physicalStartLine());
        assertEquals(4, parsed.records().get(1).locator().physicalStartLine());
    }

    @Test void headerOnlyIsEmptyButNoHeaderIsFileError() {
        assertTrue(csv(HEADER + "\n").records().isEmpty());
        fileError(() -> csv(""), "DF_CSV_HEADER");
    }

    @ParameterizedTest
    @ValueSource(strings = {"\"not closed", "bad\"quote", "\"closed\"garbage"})
    void malformedCsvBoundaryIsNeverPartialSuccess(String cell) {
        fileError(() -> csv(HEADER + "\n" + ROW.replace("Title", cell)), "DF_CSV_BOUNDARY");
    }

    @Test void unknownDuplicateAndMissingHeadersAreRejected() {
        fileError(() -> csv(HEADER + ",unknown\n" + ROW + ",x"), "DF_CSV_HEADER");
        fileError(() -> csv(HEADER + ",title\n" + ROW + ",x"), "DF_CSV_HEADER");
        fileError(() -> csv(HEADER.replace("journalId,", "") + "\n" + ROW), "DF_CSV_HEADER");
    }

    @Test void fewerOrExtraCsvCellsSurviveAsRowsForBusinessValidation() {
        Parsed parsed = csv(HEADER + "\n1,J1\n" + ROW + ",extra\n");
        assertEquals(2, parsed.records().size());
        assertEquals(2, parsed.records().getFirst().originalCells().size());
        assertEquals(10, parsed.records().get(1).originalCells().size());
        assertFalse(parsed.records().getFirst().original().has("studentRef"));
    }

    @Test void invalidDatesAndMissingValuesAreNotCoercedOrDropped() {
        Parsed parsed = csv(HEADER + "\n" + ROW.replace("2026-12-22", "2026-02-31").replace("Title", ""));
        assertEquals(1, parsed.records().size());
        assertEquals("2026-02-31", parsed.records().getFirst().original().get("workDate").asString());
        assertEquals("", parsed.records().getFirst().original().get("title").asString());
    }

    @Test void maximumTwoHundredRecordsAndNoSilentTruncation() {
        assertEquals(200, csv(HEADER + "\n" + (ROW + "\n").repeat(200)).records().size());
        var failure = assertThrows(IngestionFailure.class, () -> csv(HEADER + "\n" + (ROW + "\n").repeat(201)));
        assertEquals(422, failure.status()); assertEquals("DF_INPUT_LIMIT", failure.code());
    }

    @Test void strictUtf8AndRawLimitAreEnforcedBeforeDecoding() {
        var bad = assertThrows(IngestionFailure.class, () -> parser.parse(new byte[]{(byte) 0xc3, 0x28}, Format.CSV));
        assertEquals("DF_INVALID_UTF8", bad.reason());
        var tooBig = assertThrows(IngestionFailure.class, () -> parser.parse(new byte[RAW_LIMIT + 1], Format.JSON));
        assertEquals(413, tooBig.status());
    }

    @Test void jsonRetainsNativeNumberNullObjectArrayAndMissingSeparately() {
        Parsed parsed = task("[{\"taskKey\":42,\"title\":null,\"status\":false,\"sourceRevision\":{},\"evidenceMetadata\":[]},null]");
        var first = parsed.records().getFirst();
        assertTrue(first.original().get("taskKey").isNumber());
        assertTrue(first.original().get("title").isNull());
        assertFalse(first.original().has("workRef"));
        assertTrue(first.original().get("sourceRevision").isObject());
        assertTrue(parsed.records().get(1).original().isNull());
        assertEquals("/records/0", first.locator().jsonPointer());
    }

    @Test void jsonEmptySnapshotIsValid() { assertTrue(task("[]").records().isEmpty()); }

    @Test void jsonEscapesRequirePairedUnicodeScalarsWithoutDiscardingRaw() {
        fileError(() -> task("[{\"title\":\"\\uD800\"}]"), "DF_INVALID_UNICODE");
        fileError(() -> task("[{\"\\uDC00\":\"x\"}]"), "DF_INVALID_UNICODE");
        assertEquals("\uD83D\uDE00", task("[{\"title\":\"\\uD83D\\uDE00\"}]").records().getFirst().original().get("title").asString());
    }

    @Test void duplicateKeysTrailingTokensMalformedRootAndUnknownRootAreRejected() {
        fileError(() -> task("[{\"title\":\"a\",\"title\":\"b\"}]"), "DF_JSON_BOUNDARY");
        fileError(() -> parser.parse((json("[]") + "{}").getBytes(StandardCharsets.UTF_8), Format.JSON), "DF_JSON_BOUNDARY");
        fileError(() -> task("["), "DF_JSON_BOUNDARY");
        fileError(() -> parser.parse(json("[]").replace("\"schemaVersion\":\"1\"", "\"schemaVersion\":1").getBytes(StandardCharsets.UTF_8), Format.JSON), "DF_JSON_SCHEMA");
        fileError(() -> parser.parse(json("[]").replace("\"records\":", "\"extra\":0,\"records\":").getBytes(StandardCharsets.UTF_8), Format.JSON), "DF_JSON_SCHEMA");
    }

    @Test void twoHundredJsonRowsAreAcceptedAndTwoHundredOneRejected() {
        assertEquals(200, task("[" + "{},".repeat(199) + "{}]").records().size());
        fileError(() -> task("[" + "{},".repeat(200) + "{}]"), "DF_FILE_LIMIT");
    }

    @Test void lexicalProjectionDoesNotTurnNativeNumbersIntoStringsOrLeakEvidenceMetadata() {
        Parsed parsed = task("[{\"taskKey\":42,\"title\":\" Title \",\"status\":\"done\",\"sourceRevision\":null,\"dueAt\":null,\"evidenceMetadata\":null}]");
        var manifest = new Manifest(UUID.randomUUID(), UUID.randomUUID(), 1, true, PROCESSING_SIGNATURE,
                List.of(new Chunk(0, UUID.randomUUID(), 1, 1)));
        var envelope = new LexicalEnvelopeFactory().create(UUID.randomUUID(), UUID.randomUUID(), "opaque", parsed, manifest).getFirst();
        assertNull(envelope.fields().get("externalId"));
        assertEquals(" Title ", envelope.fields().get("title"));
        assertNull(envelope.fields().get("workDate"));
        assertFalse(envelope.fields().containsKey("createdAt"));
        assertFalse(envelope.originalFields().containsKey("taskKey"));
        assertTrue(envelope.originalFields().containsKey("dueAt"));
        assertFalse(envelope.originalFields().containsKey("evidenceMetadata"));
        assertNull(envelope.sourceRevision());
        assertNull(envelope.normalized().get("title"));
        assertThrows(UnsupportedOperationException.class, () -> envelope.fields().put("x", "y"));
    }

    @Test void nativeRecordsAndMetadataAreDefensivelyCopied() {
        Parsed parsed = task("[{\"title\":\"Original\"}]");
        ((tools.jackson.databind.node.ObjectNode) parsed.records().getFirst().original()).put("title", "Changed");
        assertEquals("Original", parsed.records().getFirst().original().get("title").asString());
    }

    private Parsed csv(String text) { return parser.parse(text.getBytes(StandardCharsets.UTF_8), Format.CSV); }
    private Parsed task(String records) { return parser.parse(json(records).getBytes(StandardCharsets.UTF_8), Format.JSON); }
    private static String json(String records) {
        return "{\"schemaVersion\":\"1\",\"sourceMode\":\"FULL_WEEK_SNAPSHOT\",\"taskSystemId\":\"TASKSYS\",\"projectId\":\"ABC\",\"capturedAt\":\"2026-12-22T10:00:00+07:00\",\"records\":" + records + "}";
    }
    private static void fileError(Runnable action, String reason) {
        var failure = assertThrows(IngestionFailure.class, action::run);
        assertEquals(422, failure.status()); assertEquals(reason, failure.reason());
    }
}
