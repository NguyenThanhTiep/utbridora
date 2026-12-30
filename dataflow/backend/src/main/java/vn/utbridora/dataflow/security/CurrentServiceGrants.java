package vn.utbridora.dataflow.security;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Current grant and binding verification. Called after service credentials, route and configured
 * case/connection are checked. The owning implementation must use authoritative metadata only,
 * with no business handler, receipt access, retries, or cached permission fallback.
 */
@FunctionalInterface
public interface CurrentServiceGrants {
    boolean permits(VerifiedRequest request);

    sealed interface Scope permits GatewayScope, ConnectionScope {}

    record GatewayScope(UUID subjectId, UUID caseId, UUID termId, UUID schoolId, UUID enterpriseId,
                        Instant observedAt, LocalDate requestedWeek) implements Scope {}

    record ConnectionScope(UUID connectionId) implements Scope {}

    record VerifiedRequest(String clientId, String credentialId, ServiceOperation.Target target,
                           Scope scope, UUID correlationId) {}
}
