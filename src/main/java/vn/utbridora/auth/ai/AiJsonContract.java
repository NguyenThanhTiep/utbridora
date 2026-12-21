package vn.utbridora.auth.ai;

import java.util.Set;
import tools.jackson.databind.JsonNode;

public final class AiJsonContract {
    private AiJsonContract() {}
    public static boolean only(JsonNode node, Set<String> fields) {
        if (!node.isObject()) return false;
        for (String name : node.propertyNames()) if (!fields.contains(name)) return false;
        return true;
    }
    public static boolean text(JsonNode node, String field, int max) {
        JsonNode value = node.path(field);
        return value.isString() && !value.asString().isBlank() && value.asString().length() <= max;
    }
}
