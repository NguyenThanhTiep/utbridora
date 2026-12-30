package vn.utbridora.dataflow.ingestion;

import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Native UTF-8 parsing only. Business-invalid values survive as native values for CHUNK validation. */
public final class NativeLexicalParser {
    static final Set<String> JOURNAL_REQUIRED = Set.of("schemaVersion", "journalId", "studentRef", "workDate",
            "workRef", "title", "declaredStatus", "updatedAt", "sourceRevision");
    static final Set<String> JOURNAL_OPTIONAL = Set.of("description", "evidenceRef", "durationMinutes");
    static final Set<String> TASK_FIELDS = Set.of("taskKey", "workRef", "assigneeAccountId", "title", "status",
            "createdAt", "updatedAt", "sourceRevision", "dueAt", "evidenceMetadata");
    private static final Set<String> ROOT = Set.of("schemaVersion", "sourceMode", "taskSystemId", "projectId", "capturedAt", "records");
    private final JsonMapper json;

    public NativeLexicalParser() {
        json = JsonMapper.builder(JsonFactory.builder()
                        .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                        .streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(64)
                                .maxStringLength(RAW_LIMIT).maxNumberLength(256).build()).build())
                .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    }

    public Parsed parse(byte[] bytes, Format format) {
        if (bytes.length > RAW_LIMIT) throw new IngestionFailure(413, "DF_INPUT_LIMIT");
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException invalid) { throw fileError("DF_INVALID_UTF8"); }
        if (text.startsWith("\uFEFF")) text = text.substring(1);
        return format == Format.CSV ? csv(text) : task(text);
    }

    private Parsed csv(String text) {
        List<String> headers = null;
        List<NativeRecord> records = new ArrayList<>();
        List<String> row = new ArrayList<>();
        var cell = new StringBuilder();
        int line = 1, rowLine = 1;
        boolean quoted = false, closedQuote = false, active = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (quoted) {
                if (ch == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') { cell.append('"'); i++; }
                    else { quoted = false; closedQuote = true; }
                } else {
                    cell.append(ch);
                    if (ch == '\r') {
                        if (i + 1 < text.length() && text.charAt(i + 1) == '\n') cell.append(text.charAt(++i));
                        line++;
                    } else if (ch == '\n') line++;
                }
                continue;
            }
            if (closedQuote && ch != ',' && ch != '\r' && ch != '\n') throw fileError("DF_CSV_BOUNDARY");
            if (ch == '"') {
                if (cell.length() != 0 || closedQuote) throw fileError("DF_CSV_BOUNDARY");
                quoted = true; active = true;
            } else if (ch == ',') {
                row.add(cell.toString()); cell.setLength(0); closedQuote = false; active = true;
            } else if (ch == '\r' || ch == '\n') {
                row.add(cell.toString()); cell.setLength(0); closedQuote = false;
                headers = append(headers, row, rowLine, records);
                row = new ArrayList<>(); active = false;
                if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                rowLine = ++line;
            } else { cell.append(ch); active = true; }
        }
        if (quoted) throw fileError("DF_CSV_BOUNDARY");
        if (active || closedQuote || !row.isEmpty() || cell.length() != 0) {
            row.add(cell.toString()); headers = append(headers, row, rowLine, records);
        }
        if (headers == null) throw fileError("DF_CSV_HEADER");
        return new Parsed(headers, null, records);
    }

    private List<String> append(List<String> headers, List<String> cells, int line, List<NativeRecord> records) {
        if (headers == null) {
            var names = new LinkedHashSet<>(cells);
            if (names.size() != cells.size() || !names.containsAll(JOURNAL_REQUIRED)
                    || names.stream().anyMatch(x -> !JOURNAL_REQUIRED.contains(x) && !JOURNAL_OPTIONAL.contains(x))) {
                throw fileError("DF_CSV_HEADER");
            }
            return List.copyOf(cells);
        }
        if (records.size() == RECORD_LIMIT) throw fileError("DF_FILE_LIMIT");
        var source = json.createObjectNode();
        for (int i = 0; i < Math.min(headers.size(), cells.size()); i++) source.put(headers.get(i), cells.get(i));
        int ordinal = records.size() + 1;
        records.add(new NativeRecord(ordinal, new Locator("CSV", ordinal, line, null), source, cells));
        return headers;
    }

    private Parsed task(String text) {
        JsonNode source;
        try { source = json.readTree(text); }
        catch (RuntimeException invalid) { throw fileError("DF_JSON_BOUNDARY"); }
        requireUnicodeScalars(source);
        if (source == null || !source.isObject() || !new HashSet<>(source.propertyNames()).equals(ROOT)
                || !string(source, "schemaVersion", "1") || !string(source, "sourceMode", "FULL_WEEK_SNAPSHOT")
                || !reference(source.get("taskSystemId")) || !reference(source.get("projectId"))
                || !source.path("capturedAt").isString() || !source.path("records").isArray()) {
            throw fileError("DF_JSON_SCHEMA");
        }
        try { OffsetDateTime.parse(source.get("capturedAt").asString()); }
        catch (DateTimeParseException invalid) { throw fileError("DF_JSON_SCHEMA"); }
        if (source.get("records").size() > RECORD_LIMIT) throw fileError("DF_FILE_LIMIT");
        var records = new ArrayList<NativeRecord>();
        for (JsonNode record : source.get("records")) {
            int ordinal = records.size() + 1;
            records.add(new NativeRecord(ordinal, new Locator("JSON", ordinal, null, "/records/" + (ordinal - 1)), record, null));
        }
        var root = source.deepCopy();
        ((tools.jackson.databind.node.ObjectNode) root).remove("records");
        return new Parsed(null, root, records);
    }

    private static boolean reference(JsonNode node) {
        return node != null && node.isString() && !node.asString().isBlank()
                && node.asString().codePointCount(0,node.asString().length()) <= 128;
    }
    private static void requireUnicodeScalars(JsonNode node) {
        if (node == null) return;
        if (node.isString()) requireUnicodeScalars(node.asString());
        else if (node.isObject()) for (String key : node.propertyNames()) {
            requireUnicodeScalars(key); requireUnicodeScalars(node.get(key));
        }
        else if (node.isArray()) for (JsonNode child : node) requireUnicodeScalars(child);
    }
    private static void requireUnicodeScalars(String text) {
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (Character.isHighSurrogate(ch)) {
                if (++i >= text.length() || !Character.isLowSurrogate(text.charAt(i))) throw fileError("DF_INVALID_UNICODE");
            } else if (Character.isLowSurrogate(ch)) throw fileError("DF_INVALID_UNICODE");
        }
    }
    private static boolean string(JsonNode root, String field, String expected) {
        return root.path(field).isString() && expected.equals(root.get(field).asString());
    }
    private static IngestionFailure fileError(String reason) {
        return new IngestionFailure(422, reason.equals("DF_FILE_LIMIT") ? "DF_INPUT_LIMIT" : "DF_FILE_FORMAT", reason);
    }
}
