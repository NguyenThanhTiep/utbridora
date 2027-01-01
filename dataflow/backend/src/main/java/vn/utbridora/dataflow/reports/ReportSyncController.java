package vn.utbridora.dataflow.reports;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.CurrentServiceGrants;

@RestController
@ConditionalOnProperty(name="dataflow.reports.enabled",havingValue="true")
public final class ReportSyncController {
    private final ReportSyncService service;
    private final IngestionJson json;
    private final ReportSyncAuthority authority;
    public ReportSyncController(ReportSyncService service,IngestionJson json,ReportSyncAuthority authority){this.service=service;this.json=json;this.authority=authority;}
    @PostMapping(value="/internal/v1/report-observations",consumes=MediaType.APPLICATION_JSON_VALUE,produces=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> observe(Authentication authentication,HttpServletRequest request)throws java.io.IOException {
        if(!request.getParameterMap().isEmpty())throw IngestionFailure.schema();
        var result=service.observe(authority.bindRequest(principal(authentication)),ImmutableRawStore.bounded(request.getInputStream(),2097152));
        return ResponseEntity.status(result.status()).header("Cache-Control","no-store").contentType(MediaType.APPLICATION_JSON).body(json.bytes(result.body()));
    }
    static CurrentServiceGrants.VerifiedRequest principal(Authentication a){if(a==null||!(a.getPrincipal() instanceof CurrentServiceGrants.VerifiedRequest r))throw new IngestionFailure(401,"DF_SERVICE_AUTH");return r;}
}
