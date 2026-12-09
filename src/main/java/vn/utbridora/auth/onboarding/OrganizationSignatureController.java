package vn.utbridora.auth.onboarding;

import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.modules.cooperation.api.SignatureCheckView;
import vn.utbridora.auth.modules.cooperation.application.SignatureAttestationService;
import vn.utbridora.auth.modules.cooperation.domain.TaxCodeValidator;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Purpose;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/**
 * Optional digital-signature attestation for enterprise registration: evidence that the applicant may represent the company.
 * Access reuses the owner and admin reads of the application; the result supports the admin decision and never decides.
 */
@RestController
@RequestMapping("/api/v1")
public class OrganizationSignatureController {
    private static final String RECEIVER = "Quản trị nền tảng UT.Bridora";
    private final OrganizationApplications apps;
    private final OrganizationReview review;
    private final SignatureAttestationService signatures;

    public OrganizationSignatureController(OrganizationApplications apps, OrganizationReview review, SignatureAttestationService signatures) {
        this.apps = apps; this.review = review; this.signatures = signatures;
    }

    @GetMapping("/organization-applications/{id}/attestation")
    public ResponseEntity<byte[]> attestation(Authentication auth, @PathVariable String id) {
        return pdf(signatures.blank(Purpose.ORGANIZATION_REGISTRATION, fields(apps.detail(auth, id))));
    }
    @GetMapping("/organization-applications/{id}/attestation/demo-signed")
    public ResponseEntity<byte[]> demoSigned(Authentication auth, @PathVariable String id) {
        return pdf(signatures.demoSigned(Purpose.ORGANIZATION_REGISTRATION, fields(apps.detail(auth, id))));
    }
    @GetMapping("/organization-applications/{id}/signature-check")
    public SignatureCheckView check(Authentication auth, @PathVariable String id) {
        return check(apps.detail(auth, id), true);
    }
    @GetMapping("/admin/organization-applications/{id}/signature-check")
    @SuppressWarnings("unchecked")
    public SignatureCheckView adminCheck(Authentication auth, @PathVariable String id) {
        return check((Map<String, Object>) review.detail(auth, id).get("application"), false);
    }

    private SignatureCheckView check(Map<String, Object> application, boolean owner) {
        JsonNode data = enterprise(application);
        List<String> evidence = new ArrayList<>();
        for (JsonNode file : data.get("evidence")) evidence.add(file.get("fileId").asString());
        Object submission = application.get("submissionNo");
        return signatures.checkEvidence(Purpose.ORGANIZATION_REGISTRATION, application.get("id").toString(),
            submission == null ? 0 : ((Number) submission).intValue(), evidence, data.get("identityKey").get("code").asString(), owner);
    }
    private AttestationPdf.Fields fields(Map<String, Object> application) {
        JsonNode data = enterprise(application);
        String id = application.get("id").toString();
        return new AttestationPdf.Fields(signatures.code(Purpose.ORGANIZATION_REGISTRATION, id), data.get("registeredName").asString(),
            TaxCodeValidator.normalize(data.get("identityKey").get("code").asString()), RECEIVER, id,
            data.get("contactName").asString(), data.get("contactEmail").asString(), signatures.now());
    }
    /** Universities have no tax-code certificate to match, so the attestation only exists for enterprise registrations. */
    private static JsonNode enterprise(Map<String, Object> application) {
        if (!"ENTERPRISE".equals(application.get("organizationType"))) throw failure(404, "RESOURCE_NOT_FOUND");
        return OrganizationJson.JSON.valueToTree(application.get("data"));
    }
    private static ResponseEntity<byte[]> pdf(SignatureAttestationService.PdfFile file) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).header(HttpHeaders.CACHE_CONTROL, "no-store")
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.fileName()).build().toString()).body(file.content());
    }
}
