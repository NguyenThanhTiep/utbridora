package vn.utbridora.auth.partner;

import java.text.Normalizer;
import java.util.*;
import tools.jackson.databind.JsonNode;

/** Optional JSON-array filters; legacy scalar parameters retain their existing meaning. */
public record PartnerDirectoryFilters(List<String> organizationTypes, List<Sector> sectors) {
    public record Sector(String namespace, String code) {}

    public static PartnerDirectoryFilters from(Map<String, String> values) {
        try {
            if (values.containsKey("organizationTypes") && values.containsKey("organizationType")
                    || values.containsKey("sectorRefs") && (values.containsKey("sectorNamespace") || values.containsKey("sectorCode")))
                throw new IllegalArgumentException("Conflicting filter forms");
            var types = new ArrayList<String>();
            if (values.containsKey("organizationTypes")) {
                for (var type : array(values.get("organizationTypes"), 2)) types.add(code(type));
            } else if (values.containsKey("organizationType")) types.add(values.get("organizationType"));
            if (!Set.of("UNIVERSITY", "ENTERPRISE").containsAll(types) || new HashSet<>(types).size() != types.size())
                throw new IllegalArgumentException("Invalid organization types");

            var sectors = new ArrayList<Sector>();
            if (values.containsKey("sectorRefs")) {
                for (var sector : array(values.get("sectorRefs"), 100)) {
                    if (!sector.isObject() || sector.size() != 2 || !sector.has("namespace") || !sector.has("code"))
                        throw new IllegalArgumentException("Invalid sector pair");
                    sectors.add(new Sector(code(sector.get("namespace")), code(sector.get("code"))));
                }
            } else if (values.containsKey("sectorNamespace") || values.containsKey("sectorCode")) {
                sectors.add(new Sector(code(PartnerJson.tree(values.get("sectorNamespace"))), code(PartnerJson.tree(values.get("sectorCode")))));
            }
            if (new HashSet<>(sectors).size() != sectors.size()) throw new IllegalArgumentException("Duplicate sectors");
            return new PartnerDirectoryFilters(List.copyOf(types), List.copyOf(sectors));
        } catch (RuntimeException invalid) {
            throw new IllegalArgumentException("Invalid directory filters", invalid);
        }
    }

    private static JsonNode array(String value, int maximum) {
        var node = PartnerJson.JSON.readTree(value);
        if (!node.isArray() || node.isEmpty() || node.size() > maximum) throw new IllegalArgumentException("Invalid filter list");
        return node;
    }

    private static String code(JsonNode value) {
        if (value == null || !value.isString()) throw new IllegalArgumentException("Expected reference code");
        String text = Normalizer.normalize(value.asString().trim(), Normalizer.Form.NFC);
        if (text.isEmpty() || text.codePointCount(0, text.length()) > 64 || text.codePoints().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("Invalid reference code");
        return text;
    }
}
