package vn.utbridora.dataflow.ingestion;

import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.util.TreeMap;

/** Closed transport trees; canonical hashes preserve native types, missing/null and array order. */
public final class IngestionJson {
    public final JsonMapper mapper = JsonMapper.builder(JsonFactory.builder()
                    .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                    .streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(64)
                            .maxStringLength(IngestionContracts.MANIFEST_LIMIT).maxNumberLength(256).build()).build())
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                    DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES, DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS).build();

    public JsonNode tree(byte[] bytes) {
        try {
            String text = java.nio.charset.StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
                    .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT)
                    .decode(java.nio.ByteBuffer.wrap(bytes)).toString();
            if (text.startsWith("\uFEFF")) text = text.substring(1);
            return mapper.readTree(text);
        } catch (RuntimeException | java.nio.charset.CharacterCodingException invalid) { throw IngestionFailure.schema(); }
    }

    public String write(Object value) { return mapper.writeValueAsString(value); }
    public byte[] bytes(Object value) { return mapper.writeValueAsBytes(value); }

    public String hash(JsonNode value) {
        return ImmutableRawStore.sha256(write(sorted(value)).getBytes(StandardCharsets.UTF_8));
    }

    private JsonNode sorted(JsonNode node) {
        if (node.isObject()) {
            var result = mapper.createObjectNode(); var properties = new TreeMap<String, JsonNode>();
            node.properties().forEach(e -> properties.put(e.getKey(), e.getValue()));
            properties.forEach((key, value) -> result.set(key, sorted(value))); return result;
        }
        if (node.isArray()) {
            var result = mapper.createArrayNode(); node.forEach(value -> result.add(sorted(value))); return result;
        }
        return node.deepCopy();
    }
}
