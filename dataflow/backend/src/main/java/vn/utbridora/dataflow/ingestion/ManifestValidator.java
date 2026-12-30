package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

public final class ManifestValidator {
    private static final Set<String> ENVELOPE = Set.of("schemaVersion", "connectionId", "runId", "chunkSeq", "chunkKey",
            "ordinal", "rawRef", "locator", "sourceRevision", "fields", "normalized", "originalFields");
    private static final Set<String> FIELDS = Set.of("externalId", "studentRef", "workRef", "title", "status", "workDate", "updatedAt");
    private static final Set<String> LOCATOR = Set.of("kind", "logicalOrdinal", "physicalStartLine", "jsonPointer");
    private final IngestionJson json;

    public ManifestValidator(IngestionJson json) { this.json = json; }

    public JsonNode validate(byte[] bytes, Mode mode, List<Envelope> expected) {
        JsonNode tree = read(bytes, mode);
        validateParsed(tree, mode, expected);
        return tree;
    }

    /** Parse the closed transport schema before any stored receipt can be used. */
    public JsonNode read(byte[] bytes, Mode mode) {
        int limit = mode == Mode.MANIFEST_CHECK ? MANIFEST_LIMIT : RAW_LIMIT;
        if (bytes.length > limit) throw new IngestionFailure(413, "DF_INPUT_LIMIT");
        JsonNode tree = json.tree(bytes);
        if (tree == null || !tree.isArray()) throw IngestionFailure.schema();
        if (tree.size() > (mode == Mode.MANIFEST_CHECK ? RECORD_LIMIT : CHUNK_SIZE)) {
            throw new IngestionFailure(mode == Mode.MANIFEST_CHECK ? 422 : 400, "DF_INPUT_LIMIT");
        }
        if (mode == Mode.CHUNK && tree.isEmpty()) throw IngestionFailure.schema();
        for (JsonNode row : tree) structure(row);
        return tree;
    }

    /** Immutable delivery identity is checked before comparing a committed slot's request hash. */
    public void validateBinding(JsonNode tree, List<Envelope> expected) {
        if (tree.size() != expected.size()) throw IngestionFailure.manifest();
        for (int i = 0; i < expected.size(); i++) {
            JsonNode wanted = json.mapper.valueToTree(expected.get(i));
            for (String key : List.of("schemaVersion", "connectionId", "runId", "chunkSeq", "chunkKey", "ordinal", "rawRef", "locator", "sourceRevision")) {
                if (!wanted.get(key).equals(tree.get(i).get(key))) throw IngestionFailure.manifest();
            }
        }
    }

    public void validateParsed(JsonNode tree, Mode mode, List<Envelope> expected) {
        validateBinding(tree, expected);
        for (int i = 0; i < expected.size(); i++) {
            Envelope source = expected.get(i);
            JsonNode wanted = json.mapper.valueToTree(source);
            if (mode == Mode.CHUNK) {
                var normalized = json.mapper.createObjectNode();
                String title = source.fields().get("title"), status = source.fields().get("status");
                if (title == null) normalized.putNull("title"); else normalized.put("title", title.trim());
                if (status == null) normalized.putNull("status"); else normalized.put("status", status.toUpperCase(Locale.ROOT));
                ((tools.jackson.databind.node.ObjectNode) wanted).set("normalized", normalized);
            }
            if (!wanted.equals(tree.get(i))) throw IngestionFailure.manifest();
        }
    }

    private static void structure(JsonNode row) {
        keys(row, ENVELOPE); keys(row.get("fields"), FIELDS);
        keys(row.get("normalized"), Set.of("title", "status")); keys(row.get("locator"), LOCATOR);
        for (String name : List.of("schemaVersion", "connectionId", "runId", "chunkKey", "rawRef")) {
            if (!row.get(name).isString()) throw IngestionFailure.schema();
        }
        if (!integer(row.get("ordinal")) || !integer(row.get("chunkSeq"))) throw IngestionFailure.schema();
        nullableString(row.get("sourceRevision"));
        strings(row.get("fields")); strings(row.get("normalized")); strings(row.get("originalFields"));
        JsonNode locator = row.get("locator");
        if (!locator.get("kind").isString() || !integer(locator.get("logicalOrdinal"))) throw IngestionFailure.schema();
        if (!locator.get("physicalStartLine").isNull() && !integer(locator.get("physicalStartLine"))) throw IngestionFailure.schema();
        nullableString(locator.get("jsonPointer"));
    }

    private static boolean integer(JsonNode value) { return value != null && value.isIntegralNumber() && value.canConvertToInt(); }
    private static void nullableString(JsonNode value) {
        if (value == null || (!value.isNull() && !value.isString())) throw IngestionFailure.schema();
    }
    private static void strings(JsonNode node) {
        if (node == null || !node.isObject()) throw IngestionFailure.schema();
        node.properties().forEach(e -> nullableString(e.getValue()));
    }
    private static void keys(JsonNode node, Set<String> expected) {
        if (node == null || !node.isObject() || !new HashSet<>(node.propertyNames()).equals(expected)) throw IngestionFailure.schema();
    }
}
