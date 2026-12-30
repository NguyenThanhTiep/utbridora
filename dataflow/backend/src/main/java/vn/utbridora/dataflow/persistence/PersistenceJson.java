package vn.utbridora.dataflow.persistence;

import org.springframework.dao.DataRetrievalFailureException;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.MapperFeature;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

final class PersistenceJson {
    private static final TypeReference<List<UUID>> IDS = new TypeReference<>() {};

    private PersistenceJson() {}

    static JsonMapper mapper() {
        return JsonMapper.builder()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                        DeserializationFeature.FAIL_ON_TRAILING_TOKENS, DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES,
                        DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
                .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS)
                .build();
    }

    static <T> T read(JsonMapper mapper, String value, Class<T> target) {
        try {
            T result = mapper.readValue(value, target);
            if (result == null) throw invalid();
            return result;
        } catch (JacksonException | IllegalArgumentException invalid) {
            throw invalid();
        }
    }

    static List<UUID> ids(JsonMapper mapper, String value) {
        try {
            List<UUID> result = mapper.readValue(value, IDS);
            if (result == null || result.stream().anyMatch(id -> id == null)) throw invalid();
            return List.copyOf(result);
        } catch (JacksonException | IllegalArgumentException invalid) {
            throw invalid();
        }
    }

    static DataRetrievalFailureException invalid() {
        return new DataRetrievalFailureException("Invalid typed DataFlow persistence value");
    }
}
