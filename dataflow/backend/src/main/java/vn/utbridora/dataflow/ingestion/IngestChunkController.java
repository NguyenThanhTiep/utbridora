package vn.utbridora.dataflow.ingestion;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

@RestController
@ConditionalOnProperty(prefix = "dataflow.ingestion", name = "enabled", havingValue = "true")
public final class IngestChunkController {
    private final IngestChunkService service;
    private final IngestionAdmission admission;
    private final IngestionJson json;
    public IngestChunkController(IngestChunkService service, IngestionAdmission admission, IngestionJson json) {
        this.service = service; this.admission = admission; this.json = json;
    }

    @PostMapping(value = "/internal/v1/ingest-chunks", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> ingest(Authentication authentication, HttpServletRequest request) throws IOException {
        var principal = IngestionHeaders.verified(authentication, request);
        IngestionHeaders.forbid(request, "X-Chunk-Key");
        Mode mode;
        try {
            String header = IngestionHeaders.optional(request, "X-Delivery-Mode");
            mode = header == null ? Mode.CHUNK : Mode.valueOf(header);
        } catch (IllegalArgumentException invalid) { throw IngestionFailure.schema(); }
        Integer seq = null;
        if (mode == Mode.MANIFEST_CHECK) IngestionHeaders.forbid(request, "X-Chunk-Seq");
        else {
            String value = IngestionHeaders.required(request, "X-Chunk-Seq");
            if (!value.matches("0|[1-9]")) throw IngestionFailure.schema();
            seq = Integer.parseInt(value);
        }
        var dispatch = new IngestChunkService.Dispatch(mode, IngestionHeaders.uuid(request, "X-Run-Id"), seq,
                IngestionHeaders.uuid(request, "Idempotency-Key"));
        try (var ticket = admission.enter()) {
            byte[] body = ImmutableRawStore.bounded(request.getInputStream(), mode == Mode.MANIFEST_CHECK ? MANIFEST_LIMIT : RAW_LIMIT);
            Object result = service.ingest(principal, dispatch, body);
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).header("Cache-Control", "no-store")
                    .header("X-Correlation-Id", principal.correlationId().toString()).body(json.bytes(result));
        }
    }
}
