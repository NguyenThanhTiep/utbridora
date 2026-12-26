package vn.utbridora.auth.modules.cooperation.api;

import java.io.IOException;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.utbridora.auth.modules.cooperation.application.EkycService;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** eKYC DEMO of the person submitting an enterprise verification; results hold personal data, so they are never cached. */
@RestController
@RequestMapping("/api/v1")
public class EkycController {
    private final EkycService service;
    public EkycController(EkycService service) { this.service = service; }

    /** "/check": the page shows the result inline, so no generic success toast. */
    @PostMapping(path = "/enterprise/verifications/{id}/ekyc/check", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<EkycView> submit(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id,
            @RequestPart("card") MultipartFile card, @RequestPart(name = "cardBack", required = false) MultipartFile back,
            @RequestParam boolean consent, @RequestParam boolean blinked, @RequestParam boolean turned,
            @RequestParam(defaultValue = "false") boolean nodded, @RequestParam boolean cardFaceFound, @RequestParam(required = false) Double faceDistance) {
        return noStore(service.submit(auth, org, id, image(card), back == null ? null : image(back),
            new EkycService.Submission(consent, blinked, turned, nodded, cardFaceFound, faceDistance)));
    }
    /** Reads only the QR of the front photo just taken, so a blurred photo is retaken at once; "/check": no toast either. */
    @PostMapping(path = "/enterprise/verifications/{id}/ekyc/card/check", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<EkycService.CardCheck> card(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id,
            @RequestPart("card") MultipartFile card, @RequestParam boolean consent) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.checkCard(auth, org, id, image(card), consent));
    }
    private static EkycService.Image image(MultipartFile file) {
        try { return new EkycService.Image(file.getSize() > 4 * 1024 * 1024 ? null : file.getBytes(), file.getContentType()); }
        catch (IOException unreadable) { throw failure(400, "EKYC_CARD_IMAGE_INVALID"); }
    }
    @GetMapping("/enterprise/verifications/{id}/ekyc")
    public ResponseEntity<EkycView> enterprise(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id) {
        return noStore(service.view(auth, org, id, false));
    }
    @GetMapping("/school/verifications/{id}/ekyc")
    public ResponseEntity<EkycView> school(Authentication auth, @RequestHeader("X-Organization-Id") String org, @PathVariable String id) {
        return noStore(service.view(auth, org, id, true));
    }
    private static ResponseEntity<EkycView> noStore(EkycView view) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(view); }
}
