package vn.utbridora.auth.screening;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController public class ScreeningStatusController {
    private final boolean enabled;private final ObjectProvider<ScreeningOptions> options;
    public ScreeningStatusController(@Value("${app.screening.enabled:false}")boolean enabled,ObjectProvider<ScreeningOptions> options){this.enabled=enabled;this.options=options;}
    @GetMapping("/api/v1/screening/status") public Map<String,Object> status(Authentication auth){return Map.of("enabled",enabled,"available",enabled&&options.getObject().available(auth));}
}
