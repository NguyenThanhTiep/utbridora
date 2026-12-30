package vn.utbridora.dataflow.contract;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

public record DataflowErrorResponse(ErrorDetails error) {
    public DataflowErrorResponse {
        Objects.requireNonNull(error, "error");
    }

    public enum SourceSystem {
        DATAFLOW, UTBRIDORA
    }

    public record ErrorDetails(
            String code, String message, SourceSystem sourceSystem, String sourceCode,
            List<Void> fieldErrors, UUID correlationId, boolean retryable) {
        public ErrorDetails {
            Objects.requireNonNull(code, "code");
            Objects.requireNonNull(message, "message");
            Objects.requireNonNull(sourceSystem, "sourceSystem");
            Objects.requireNonNull(correlationId, "correlationId");
            fieldErrors = List.copyOf(fieldErrors);
        }
    }
}
