package vn.utbridora.auth.modules.cooperation.api;

import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.cooperation.application.SignatureAttestationService;

@RestController
@RequestMapping("/api/v1")
public class SignatureAttestationController {
    private final SignatureAttestationService service;
    public SignatureAttestationController(SignatureAttestationService service) { this.service = service; }

    @GetMapping("/enterprise/verifications/{id}/attestation")
    public ResponseEntity<byte[]> attestation(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id) {
        return pdf(service.attestation(auth, org, id));
    }
    @GetMapping("/enterprise/verifications/{id}/attestation/demo-signed")
    public ResponseEntity<byte[]> demoSigned(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id) {
        return pdf(service.demoSigned(auth, org, id));
    }
    @GetMapping("/enterprise/verifications/{id}/signature-check")
    public SignatureCheckView enterpriseCheck(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id) {
        return service.check(auth, org, id, false);
    }
    @GetMapping("/school/verifications/{id}/signature-check")
    public SignatureCheckView schoolCheck(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id) {
        return service.check(auth, org, id, true);
    }
    private static ResponseEntity<byte[]> pdf(SignatureAttestationService.PdfFile file) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).header(HttpHeaders.CACHE_CONTROL, "no-store")
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.fileName()).build().toString()).body(file.content());
    }
}
