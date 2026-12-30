package vn.utbridora.dataflow.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import static vn.utbridora.dataflow.security.ServiceOperation.PrincipalKind;

@ConfigurationProperties(prefix = "dataflow.service-security", ignoreUnknownFields = false)
public record ServiceSecurityProperties(
        @DefaultValue("30s") Duration contextMaxAge,
        @DefaultValue("5s") Duration contextFutureSkew,
        List<Client> clients) {

    public ServiceSecurityProperties {
        clients = clients == null ? List.of() : List.copyOf(clients);
        if (contextMaxAge.isNegative() || contextMaxAge.isZero() || contextMaxAge.compareTo(Duration.ofSeconds(30)) > 0
                || contextFutureSkew.isNegative() || contextFutureSkew.compareTo(Duration.ofSeconds(5)) > 0) {
            throw new IllegalArgumentException("Invalid DataFlow service context freshness settings");
        }
        Set<String> clientIds = new HashSet<>();
        Set<String> credentialIds = new HashSet<>();
        for (Client client : clients) {
            if (!clientIds.add(client.clientId())) throw invalidClient();
            for (Credential credential : client.credentials()) {
                if (!credentialIds.add(credential.credentialId())) throw invalidClient();
            }
        }
    }

    public record Client(
            String clientId, PrincipalKind kind, boolean enabled, Set<ServiceOperation> operations,
            Set<UUID> caseIds, Set<UUID> connectionIds, List<Credential> credentials) {
        public Client {
            operations = operations == null ? Set.of() : Set.copyOf(operations);
            caseIds = caseIds == null ? Set.of() : Set.copyOf(caseIds);
            connectionIds = connectionIds == null ? Set.of() : Set.copyOf(connectionIds);
            credentials = credentials == null ? List.of() : List.copyOf(credentials);
            if (!identifier(clientId) || kind == null || operations.stream().anyMatch(op -> op.kind() != kind)
                    || (kind == PrincipalKind.GATEWAY && !connectionIds.isEmpty())
                    || (kind == PrincipalKind.NIFI && !caseIds.isEmpty())
                    || (enabled && (credentials.isEmpty() || operations.isEmpty()
                    || (kind == PrincipalKind.GATEWAY ? caseIds.isEmpty() : connectionIds.isEmpty())))) {
                throw invalidClient();
            }
        }
    }

    /** A BCrypt verifier from protected configuration, never an incoming token. */
    public record Credential(String credentialId, boolean enabled, Instant expiresAt, String verifier) {
        private static final Pattern BCRYPT = Pattern.compile("\\$2[aby]\\$(?:0[4-9]|[12][0-9]|3[01])\\$[./A-Za-z0-9]{53}");

        public Credential {
            if (!identifier(credentialId) || expiresAt == null || verifier == null || !BCRYPT.matcher(verifier).matches()) {
                throw new IllegalArgumentException("Invalid DataFlow service credential configuration");
            }
        }

        @Override
        public String toString() {
            return "Credential[credentialId=" + credentialId + ", enabled=" + enabled + ", expiresAt=" + expiresAt + "]";
        }
    }

    private static boolean identifier(String value) {
        return value != null && value.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,63}");
    }

    private static IllegalArgumentException invalidClient() {
        return new IllegalArgumentException("Invalid DataFlow service principal configuration");
    }
}
