package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Deterministic projection from retained native records; no stringification of wrong native types. */
public final class LexicalEnvelopeFactory {
    public List<Envelope> create(UUID connection, UUID run, String rawRef, Parsed parsed, Manifest manifest) {
        if (manifest.recordCount() != parsed.records().size()) throw IngestionFailure.manifest();
        var result = new ArrayList<Envelope>();
        boolean csv = parsed.originalHeaders() != null;
        for (NativeRecord row : parsed.records()) {
            JsonNode nativeValues = row.original();
            var original = new LinkedHashMap<String, String>();
            if (nativeValues.isObject()) {
                nativeValues.properties().forEach(e -> {
                    JsonNode v = e.getValue();
                    if ((csv || !e.getKey().equals("evidenceMetadata")) && (v.isString() || v.isNull())) {
                        original.put(e.getKey(), v.isNull() ? null : v.asString());
                    }
                });
            }
            var fields = new LinkedHashMap<String, String>();
            fields.put("externalId", scalar(nativeValues, csv ? "journalId" : "taskKey"));
            fields.put("studentRef", scalar(nativeValues, csv ? "studentRef" : "assigneeAccountId"));
            fields.put("workRef", scalar(nativeValues, "workRef"));
            fields.put("title", scalar(nativeValues, "title"));
            fields.put("status", scalar(nativeValues, csv ? "declaredStatus" : "status"));
            fields.put("workDate", csv ? scalar(nativeValues, "workDate") : null);
            fields.put("updatedAt", scalar(nativeValues, "updatedAt"));
            Map<String, String> normalized = new LinkedHashMap<>();
            normalized.put("title", null); normalized.put("status", null);
            int seq = (row.ordinal() - 1) / CHUNK_SIZE;
            result.add(new Envelope("1", connection, run, seq, manifest.chunks().get(seq).key(), row.ordinal(),
                    rawRef, row.locator(), scalar(nativeValues, "sourceRevision"), fields, normalized, original));
        }
        return List.copyOf(result);
    }

    private static String scalar(JsonNode values, String name) {
        JsonNode value = values.get(name);
        return value != null && value.isString() ? value.asString() : null;
    }
}
