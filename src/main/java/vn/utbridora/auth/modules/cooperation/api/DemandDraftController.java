package vn.utbridora.auth.modules.cooperation.api;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.cooperation.application.DemandDraftGenerator;
import vn.utbridora.auth.modules.cooperation.application.DemandService;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;

@RestController
@RequestMapping("/api/v1/enterprise/demands/ai-preview")
public class DemandDraftController {
    public record Input(String description) {}

    private final DemandService demands;
    private final DemandDraftGenerator generator;

    public DemandDraftController(DemandService demands, DemandDraftGenerator generator) {
        this.demands = demands;
        this.generator = generator;
    }

    @PostMapping
    public ResponseEntity<DemandDraftGenerator.Draft> preview(Authentication auth,
            @RequestHeader("X-Organization-Id") String organization, @RequestBody String body) {
        demands.authorizeDraftPreview(auth, organization);
        Input input = DemandJson.rawRequest(body, Input.class);
        String description = input == null ? null : input.description();
        if (description == null || description.isBlank() || description.length() > 1500) {
            throw DemandFailure.invalid("description", "Nhập mô tả nhu cầu từ 1 đến 1.500 ký tự.");
        }
        // Authorization and its database transaction finish before the external call.
        return generator.generate(description.strip())
            .map(draft -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(draft))
            .orElseGet(() -> ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build());
    }
}
