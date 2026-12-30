package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class ManifestValidatorTest {
    private final IngestionJson json = new IngestionJson();
    private final ManifestValidator validator = new ManifestValidator(json);
    private List<Envelope> expected;
    private UUID run;

    @BeforeEach void setup() {
        String header = "schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision\n";
        Parsed parsed = new NativeLexicalParser().parse((header + "1,J1,AN01,2026-12-22,W1, Title ,done,2026-12-22T10:00:00+07:00,1\n".repeat(21)).getBytes(StandardCharsets.UTF_8), Format.CSV);
        var manifest = new Manifest(UUID.randomUUID(), UUID.randomUUID(), 21, true, PROCESSING_SIGNATURE,
                List.of(new Chunk(0, UUID.randomUUID(), 1, 20), new Chunk(1, UUID.randomUUID(), 21, 21)));
        run = UUID.randomUUID();
        expected = new LexicalEnvelopeFactory().create(UUID.randomUUID(), run, "opaque", parsed, manifest);
    }

    @Test void completeManifestTwentyPlusOneAndEmptyAreAccepted() {
        assertEquals(21, validator.validate(json.bytes(expected), Mode.MANIFEST_CHECK, expected).size());
        assertEquals(0, validator.validate("[]".getBytes(StandardCharsets.UTF_8), Mode.MANIFEST_CHECK, List.of()).size());
    }

    @Test void normalizedChunksKeepExactRangeAndZeroSequence() {
        var first = chunk(expected.subList(0, 20));
        assertEquals(0, first.get(0).get("chunkSeq").asInt());
        assertEquals(20, validator.validate(json.bytes(first), Mode.CHUNK, expected.subList(0, 20)).size());
        assertEquals(1, validator.validate(json.bytes(chunk(expected.subList(20, 21))), Mode.CHUNK, expected.subList(20, 21)).size());
    }

    @Test void normalizedValuesMustMatchExactNifiRuleNotClientClaims() {
        var body = chunk(expected.subList(0, 20));
        ((ObjectNode) body.get(0).get("normalized")).put("title", "altered");
        failure(409, () -> validator.validate(json.bytes(body), Mode.CHUNK, expected.subList(0, 20)));
        failure(409, () -> validator.validate(json.bytes(chunk(expected)), Mode.MANIFEST_CHECK, expected));
    }

    @Test void droppedReorderedDuplicatedAndExtraRowsFailWholeArray() {
        var body = array(); body.remove(1);
        failure(409, () -> validator.validate(json.bytes(body), Mode.MANIFEST_CHECK, expected));
        var reversed = array(); reversed.set(0, json.mapper.valueToTree(expected.get(1)));
        failure(409, () -> validator.validate(json.bytes(reversed), Mode.MANIFEST_CHECK, expected));
        var extra = array(); extra.add(json.mapper.valueToTree(expected.getFirst()));
        failure(409, () -> validator.validate(json.bytes(extra), Mode.MANIFEST_CHECK, expected));
    }

    @ParameterizedTest
    @ValueSource(strings = {"connectionId", "runId", "chunkKey", "rawRef", "sourceRevision", "schemaVersion"})
    void anyRowBindingChangeRejectsEvenIfFirstRowMatches(String property) {
        var body = array(); ((ObjectNode) body.get(20)).put(property, "wrong");
        failure(409, () -> validator.validate(json.bytes(body), Mode.MANIFEST_CHECK, expected));
    }

    @Test void structuralUnknownMissingTypeAndFractionalIntegerAreBadRequest() {
        var unknown = array(); ((ObjectNode) unknown.get(0)).put("extra", 1);
        failure(400, () -> validator.validate(json.bytes(unknown), Mode.MANIFEST_CHECK, expected));
        var missing = array(); ((ObjectNode) missing.get(0)).remove("sourceRevision");
        failure(400, () -> validator.validate(json.bytes(missing), Mode.MANIFEST_CHECK, expected));
        var decimal = array(); ((ObjectNode) decimal.get(0)).put("ordinal", 1.0);
        failure(400, () -> validator.validate(json.bytes(decimal), Mode.MANIFEST_CHECK, expected));
        var type = array(); ((ObjectNode) type.get(0).get("fields")).put("externalId", 42);
        failure(400, () -> validator.validate(json.bytes(type), Mode.MANIFEST_CHECK, expected));
    }

    @Test void duplicateJsonFieldsAndNonUtf8WireCannotBypassGuard() {
        failure(400, () -> validator.validate("[{\"ordinal\":1,\"ordinal\":2}]".getBytes(StandardCharsets.UTF_8), Mode.MANIFEST_CHECK, expected));
        failure(400, () -> validator.validate("[]".getBytes(StandardCharsets.UTF_16), Mode.MANIFEST_CHECK, List.of()));
        failure(400, () -> validator.validate("[]{}".getBytes(StandardCharsets.UTF_8), Mode.MANIFEST_CHECK, List.of()));
    }

    @Test void modeSpecificLimitsAndEmptyChunkHaveDifferentRules() {
        failure(400, () -> validator.validate("[]".getBytes(StandardCharsets.UTF_8), Mode.CHUNK, List.of()));
        failure(400, () -> validator.validate(json.bytes(chunk(expected)), Mode.CHUNK, expected));
        failure(422, () -> validator.validate(("[" + "{},".repeat(200) + "{}]").getBytes(StandardCharsets.UTF_8), Mode.MANIFEST_CHECK, expected));
        failure(413, () -> validator.validate(new byte[RAW_LIMIT + 1], Mode.CHUNK, List.of()));
    }

    @Test void canonicalHashIgnoresObjectOrderButKeepsTypesAndArrayOrder() {
        assertEquals(json.hash(json.tree("{\"a\":1,\"b\":null}".getBytes(StandardCharsets.UTF_8))),
                json.hash(json.tree("{\"b\":null,\"a\":1}".getBytes(StandardCharsets.UTF_8))));
        assertNotEquals(hash("{\"x\":null}"), hash("{}"));
        assertNotEquals(hash("{\"x\":0}"), hash("{\"x\":false}"));
        assertNotEquals(hash("{\"x\":1}"), hash("{\"x\":\"1\"}"));
        assertNotEquals(hash("[1,2]"), hash("[2,1]"));
    }

    @Test void immutableManifestRejectsWrongRangeDuplicateKeysAndUnknownCountWithEof() {
        assertThrows(IngestionFailure.class, () -> new Chunk(1, UUID.randomUUID(), 1, 20));
        UUID key = UUID.randomUUID();
        assertThrows(IngestionFailure.class, () -> new Manifest(UUID.randomUUID(), UUID.randomUUID(), 21, true, PROCESSING_SIGNATURE,
                List.of(new Chunk(0, key, 1, 20), new Chunk(1, key, 21, 21))));
        assertThrows(IngestionFailure.class, () -> new Manifest(UUID.randomUUID(), UUID.randomUUID(), null, true, PROCESSING_SIGNATURE, List.of()));
    }

    @Test void headerDispatchBindsModeRunSequenceAndKey() {
        assertDoesNotThrow(() -> new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, run, null, run));
        assertThrows(IngestionFailure.class, () -> new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, run, 0, run));
        assertThrows(IngestionFailure.class, () -> new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, run, null, UUID.randomUUID()));
        assertThrows(IngestionFailure.class, () -> new IngestChunkService.Dispatch(Mode.CHUNK, run, null, UUID.randomUUID()));
        assertDoesNotThrow(() -> new IngestChunkService.Dispatch(Mode.CHUNK, run, 0, UUID.randomUUID()));
    }

    private String hash(String text) { return json.hash(json.tree(text.getBytes(StandardCharsets.UTF_8))); }
    private ArrayNode array() { return (ArrayNode) json.mapper.valueToTree(expected); }
    private ArrayNode chunk(List<Envelope> rows) {
        ArrayNode tree = json.mapper.valueToTree(rows);
        for (JsonNode row : tree) {
            var n = (ObjectNode) row.get("normalized");
            n.put("title", row.get("fields").get("title").asString().trim());
            n.put("status", row.get("fields").get("status").asString().toUpperCase(java.util.Locale.ROOT));
        }
        return tree;
    }
    private static void failure(int expected, Runnable action) { assertEquals(expected, assertThrows(IngestionFailure.class, action::run).status()); }
}
