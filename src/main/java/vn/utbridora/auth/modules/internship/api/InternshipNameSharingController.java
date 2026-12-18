package vn.utbridora.auth.modules.internship.api;

import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.infrastructure.InternshipNameSharing;

@RestController
@RequestMapping("/api/v1/t3/me/placements/{placementId}/name-sharing")
public class InternshipNameSharingController {
    private final InternshipNameSharing sharing;
    public InternshipNameSharingController(InternshipNameSharing sharing) { this.sharing = sharing; }

    @GetMapping
    public InternshipNameSharing.Status read(Authentication auth, @PathVariable UUID placementId) {
        return sharing.readMine(auth, placementId);
    }

    @PostMapping
    public InternshipNameSharing.Status update(Authentication auth, @PathVariable UUID placementId,
            @RequestHeader("Idempotency-Key") String key, @RequestBody InternshipNameSharing.Update input) {
        return sharing.updateMine(auth, placementId, key, input);
    }
}
