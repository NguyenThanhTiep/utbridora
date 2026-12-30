package vn.utbridora.dataflow.security;

import java.util.UUID;

/** The transport boundary for DF-API-005 through DF-API-010. */
public enum ServiceOperation {
    WORK_PREVIEW(PrincipalKind.GATEWAY, "GET", "/internal/v1/work-previews"),
    CONFIRMED_SNAPSHOT(PrincipalKind.GATEWAY, "GET", "/internal/v1/confirmed-snapshots/"),
    CONFIRMATION(PrincipalKind.GATEWAY, "POST", "/internal/v1/confirmations"),
    REPORT_OBSERVATION(PrincipalKind.GATEWAY, "POST", "/internal/v1/report-observations"),
    RAW_PREPARE(PrincipalKind.NIFI, "POST", "/internal/v1/raw-files:prepare"),
    INGEST_CHUNK(PrincipalKind.NIFI, "POST", "/internal/v1/ingest-chunks");

    public enum PrincipalKind { GATEWAY, NIFI }

    private final PrincipalKind kind;
    private final String method;
    private final String path;

    ServiceOperation(PrincipalKind kind, String method, String path) {
        this.kind = kind;
        this.method = method;
        this.path = path;
    }

    public PrincipalKind kind() {
        return kind;
    }

    static Target target(String method, String path) {
        for (ServiceOperation operation : values()) {
            if (!operation.method.equals(method)) continue;
            if (operation == CONFIRMED_SNAPSHOT && path.startsWith(operation.path)) {
                UUID id = canonicalUuid(path.substring(operation.path.length()));
                if (id != null) return new Target(operation, id);
            } else if (operation.path.equals(path) && operation != CONFIRMED_SNAPSHOT) {
                return new Target(operation, null);
            }
        }
        return null;
    }

    static UUID canonicalUuid(String value) {
        if (value == null || value.length() != 36) return null;
        try {
            UUID id = UUID.fromString(value);
            return id.toString().equalsIgnoreCase(value) ? id : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    public record Target(ServiceOperation operation, UUID snapshotId) {}
}
