package vn.utbridora.dataflow.ingestion;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.HashSet;
import java.util.List;

/** USER_CONFIRMED G3A-DEC-001. Aliases are references, never tokens or encoded credential tuples. */
@ConfigurationProperties(prefix = "dataflow.ingestion-grants", ignoreUnknownFields = false)
public record OpaqueGrantBindings(List<Binding> bindings) {
    public OpaqueGrantBindings {
        bindings = bindings == null ? List.of() : List.copyOf(bindings);
        var aliases = new HashSet<String>();
        for (Binding binding : bindings) if (!aliases.add(binding.alias())) throw new IllegalArgumentException("Duplicate credential alias");
    }

    public record Binding(String alias, String clientId, String credentialId, boolean enabled) {
        public Binding {
            if (!identifier(alias, 128) || !identifier(clientId, 64) || !identifier(credentialId, 64)) {
                throw new IllegalArgumentException("Invalid explicit credential binding");
            }
        }
    }

    public boolean matches(String alias, String clientId, String credentialId) {
        return bindings.stream().anyMatch(b -> b.enabled() && b.alias().equals(alias)
                && b.clientId().equals(clientId) && b.credentialId().equals(credentialId));
    }

    private static boolean identifier(String value, int maximum) {
        return value != null && value.length() <= maximum && value.matches("[A-Za-z0-9][A-Za-z0-9._-]*");
    }
}
