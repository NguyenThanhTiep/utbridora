package vn.utbridora.dataflow.ingestion;

/** Sanitized transport failure: never carries raw input, SQL, path or credentials. */
public final class IngestionFailure extends RuntimeException {
    private final int status;
    private final String code;
    private final String reason;

    public IngestionFailure(int status, String code) {
        this(status, code, code);
    }

    public IngestionFailure(int status, String code, String reason) {
        super(code, null, false, false);
        this.status = status;
        this.code = code;
        this.reason = reason;
    }

    public int status() { return status; }
    public String code() { return code; }
    public String reason() { return reason; }
    public static IngestionFailure schema() { return new IngestionFailure(400, "DF_SCHEMA_INVALID"); }
    public static IngestionFailure manifest() { return new IngestionFailure(409, "DF_MANIFEST_CONFLICT"); }
    public static IngestionFailure unavailable() { return new IngestionFailure(503, "DF_DEPENDENCY_UNAVAILABLE"); }
}
