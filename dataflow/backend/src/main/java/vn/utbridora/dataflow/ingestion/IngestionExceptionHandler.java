package vn.utbridora.dataflow.ingestion;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import vn.utbridora.dataflow.contract.DataflowErrorResponse;

import java.util.List;
import java.util.UUID;

@RestControllerAdvice(assignableTypes = {RawPreparationController.class, IngestChunkController.class})
public final class IngestionExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(IngestionExceptionHandler.class);
    @ExceptionHandler(IngestionFailure.class)
    ResponseEntity<DataflowErrorResponse> known(IngestionFailure failure, HttpServletRequest request) {
        return response(failure.status(), failure.code(), failure.reason(), request);
    }
    @ExceptionHandler({RuntimeException.class, java.io.IOException.class})
    ResponseEntity<DataflowErrorResponse> unavailable(Exception failure, HttpServletRequest request) {
        LOG.warn("Ingestion dependency failed type={}", failure.getClass().getSimpleName());
        return response(503, "DF_DEPENDENCY_UNAVAILABLE", null, request);
    }
    private static ResponseEntity<DataflowErrorResponse> response(int status, String code, String reason, HttpServletRequest request) {
        UUID correlation;
        try { correlation = UUID.fromString(request.getHeader("X-Correlation-Id")); }
        catch (RuntimeException invalid) { correlation = UUID.randomUUID(); }
        return ResponseEntity.status(status).header("Cache-Control", "no-store").header("X-Correlation-Id", correlation.toString())
                .body(new DataflowErrorResponse(new DataflowErrorResponse.ErrorDetails(code, "Ingestion request could not be completed",
                        DataflowErrorResponse.SourceSystem.DATAFLOW, reason, List.of(), correlation, status == 503)));
    }
}
