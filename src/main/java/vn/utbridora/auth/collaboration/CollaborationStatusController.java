package vn.utbridora.auth.collaboration;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

@RestController
public class CollaborationStatusController {
    private final boolean enabled;
    public CollaborationStatusController(@Value("${app.collaboration.enabled:false}")boolean enabled){this.enabled=enabled;}
    @GetMapping("/api/v1/collaboration/status") public Map<String,Object> status(){return Map.of("enabled",enabled,"features",enabled?List.of("GROUP_TEXT","REPLY","MENTION","READ_CURSOR","IN_APP_NOTIFICATIONS","SSE"):List.of());}
}
