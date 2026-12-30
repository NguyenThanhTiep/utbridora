package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

public final class IngestionContracts {
    public static final int RAW_LIMIT = 2 * 1024 * 1024;
    public static final int MANIFEST_LIMIT = 16 * 1024 * 1024;
    public static final int RECORD_LIMIT = 200;
    public static final int CHUNK_SIZE = 20;
    public static final String PROCESSING_SIGNATURE = "nifi-v1";
    private IngestionContracts() {}

    public enum Format { CSV, JSON }
    public enum Mode { MANIFEST_CHECK, CHUNK }

    public record Preparation(UUID connectionId, UUID fileGeneration, String fileName, Format format,
                              String schemaVersion, LocalDate businessWeek, UUID correlationId) {
        public Preparation {
            Objects.requireNonNull(connectionId); Objects.requireNonNull(fileGeneration);
            Objects.requireNonNull(format); Objects.requireNonNull(businessWeek); Objects.requireNonNull(correlationId);
            if (!"1".equals(schemaVersion) || businessWeek.getDayOfWeek() != DayOfWeek.MONDAY
                    || fileName == null || fileName.isBlank() || fileName.codePointCount(0, fileName.length()) > 180
                    || fileName.equals(".") || fileName.equals("..")
                    || fileName.chars().anyMatch(c -> c < 32 || c == 127 || c == '/' || c == '\\' || c == ':')) {
                throw IngestionFailure.schema();
            }
        }
    }

    public record Locator(String kind, int logicalOrdinal, Integer physicalStartLine, String jsonPointer) {}

    public record NativeRecord(int ordinal, Locator locator, JsonNode original, List<String> originalCells) {
        public NativeRecord {
            Objects.requireNonNull(locator); original = Objects.requireNonNull(original).deepCopy();
            originalCells = originalCells == null ? null : List.copyOf(originalCells);
        }
        @Override public JsonNode original() { return original.deepCopy(); }
    }

    public record Parsed(List<String> originalHeaders, JsonNode rootMetadata, List<NativeRecord> records) {
        public Parsed {
            originalHeaders = originalHeaders == null ? null : List.copyOf(originalHeaders);
            rootMetadata = rootMetadata == null ? null : rootMetadata.deepCopy();
            records = List.copyOf(records);
            if (records.size() > RECORD_LIMIT) throw new IngestionFailure(422, "DF_INPUT_LIMIT");
        }
        @Override public JsonNode rootMetadata() { return rootMetadata == null ? null : rootMetadata.deepCopy(); }
    }

    public record Chunk(int seq, UUID key, int firstOrdinal, int lastOrdinal) {
        public Chunk {
            if (seq < 0 || seq >= 10 || key == null || firstOrdinal != seq * CHUNK_SIZE + 1
                    || lastOrdinal < firstOrdinal || lastOrdinal >= firstOrdinal + CHUNK_SIZE || lastOrdinal > RECORD_LIMIT) {
                throw IngestionFailure.manifest();
            }
        }
    }
    public record Manifest(UUID fileGeneration, UUID rawFileId, Integer recordCount, boolean eof,
                           String processingSignature, List<Chunk> chunks) {
        public Manifest {
            Objects.requireNonNull(fileGeneration); Objects.requireNonNull(rawFileId);
            chunks = List.copyOf(chunks);
            if (!PROCESSING_SIGNATURE.equals(processingSignature)
                    || (recordCount == null ? eof || !chunks.isEmpty()
                    : recordCount < 0 || recordCount > RECORD_LIMIT || !eof || chunks.size() != (recordCount + 19) / 20)) {
                throw IngestionFailure.manifest();
            }
            var keys = new java.util.HashSet<UUID>();
            for (int i = 0; i < chunks.size(); i++) {
                Chunk chunk = chunks.get(i);
                if (chunk.seq() != i || chunk.lastOrdinal() != Math.min(recordCount, (i + 1) * CHUNK_SIZE) || !keys.add(chunk.key())) {
                    throw IngestionFailure.manifest();
                }
            }
        }
    }

    public record Envelope(String schemaVersion, UUID connectionId, UUID runId, int chunkSeq, UUID chunkKey,
                           int ordinal, String rawRef, Locator locator, String sourceRevision,
                           Map<String, String> fields, Map<String, String> normalized,
                           Map<String, String> originalFields) {
        public Envelope {
            fields = frozen(fields); normalized = frozen(normalized); originalFields = frozen(originalFields);
        }
    }

    public record Prepared(int httpStatus, UUID connectionId, UUID runId, Integer recordCount, Integer expectedChunks,
                           List<Envelope> envelopes, String errorCode, String errorReason) {
        public Prepared { envelopes = List.copyOf(envelopes); }
    }
    public record ManifestAck(String kind, String state, UUID connectionId, UUID runId,
                              int recordCount, int expectedChunks) {}
    public record ChunkReceipt(UUID receiptId, String kind, UUID connectionId, UUID runId, int chunkSeq,
                               UUID chunkKey, String state, int terminalCount, int accepted, int duplicate,
                               int invalid, String runState) {}

    private static Map<String, String> frozen(Map<String, String> input) {
        return Collections.unmodifiableMap(new LinkedHashMap<>(Objects.requireNonNull(input)));
    }
}
