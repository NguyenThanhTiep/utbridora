package vn.utbridora.auth.freelance;
import java.util.*;import org.springframework.beans.factory.annotation.Value;import org.springframework.web.bind.annotation.*;
@RestController public class FreelanceStatus {
 private final boolean enabled;public FreelanceStatus(@Value("${app.freelance.enabled:false}")boolean value){enabled=value;}
 @GetMapping("/api/v1/freelance/status") public Map<String,Object> status(){return Map.of("enabled",enabled,"features",enabled?List.of("PROJECTS","APPLICATIONS","OFFERS","AGREEMENTS","MAIL_OUTBOX"):List.of());}
}
