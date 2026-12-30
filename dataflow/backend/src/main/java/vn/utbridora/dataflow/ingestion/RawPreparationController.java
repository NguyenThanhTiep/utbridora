package vn.utbridora.dataflow.ingestion;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.utbridora.dataflow.contract.DataflowErrorResponse;
import vn.utbridora.dataflow.security.CurrentServiceGrants;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

@RestController
@ConditionalOnProperty(prefix = "dataflow.ingestion", name = "enabled", havingValue = "true")
public final class RawPreparationController {
    private final RawPreparationService service;
    private final IngestionAdmission admission;
    private final IngestionJson json;
    public RawPreparationController(RawPreparationService service, IngestionAdmission admission, IngestionJson json) {
        this.service = service; this.admission = admission; this.json = json;
    }

    @PostMapping(value = "/internal/v1/raw-files:prepare", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> prepare(Authentication authentication, HttpServletRequest request) throws IOException {
        var principal = IngestionHeaders.verified(authentication, request);
        IngestionHeaders.forbid(request, "X-Run-Id", "X-Chunk-Seq", "X-Chunk-Key", "X-Delivery-Mode");
        var generation = IngestionHeaders.uuid(request, "X-File-Generation");
        if (!generation.equals(IngestionHeaders.uuid(request, "Idempotency-Key"))) throw IngestionFailure.schema();
        Preparation input;
        try {
            input = new Preparation(((CurrentServiceGrants.ConnectionScope) principal.scope()).connectionId(), generation,
                    IngestionHeaders.required(request, "X-File-Name"), Format.valueOf(IngestionHeaders.required(request, "X-Source-Format")),
                    IngestionHeaders.required(request, "X-Schema-Version"), LocalDate.parse(IngestionHeaders.required(request, "X-Business-Week")),
                    principal.correlationId());
        } catch (java.time.DateTimeException | IllegalArgumentException invalid) { throw IngestionFailure.schema(); }
        try (var ticket = admission.enter()) {
            byte[] bytes = ImmutableRawStore.bounded(request.getInputStream(), RAW_LIMIT);
            Prepared result = service.prepare(principal, input, bytes);
            var response = ResponseEntity.status(result.httpStatus()).contentType(MediaType.APPLICATION_JSON)
                    .header("Cache-Control", "no-store").header("X-Correlation-Id", principal.correlationId().toString())
                    .header("df-run-id", result.runId().toString()).header("df-connection-id", result.connectionId().toString());
            if (result.errorCode() != null) {
                return response.body(json.bytes(new DataflowErrorResponse(new DataflowErrorResponse.ErrorDetails(
                        result.errorCode(), "File preparation failed", DataflowErrorResponse.SourceSystem.DATAFLOW,
                        result.errorReason(), List.of(), principal.correlationId(), false))));
            }
            return response.header("df-record-count", Integer.toString(result.recordCount()))
                    .header("df-expected-chunks", Integer.toString(result.expectedChunks())).body(json.bytes(result.envelopes()));
        }
    }
}
