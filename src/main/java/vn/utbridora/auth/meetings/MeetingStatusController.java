package vn.utbridora.auth.meetings;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;
@RestController
public class MeetingStatusController {
    private final boolean enabled,media;
    public MeetingStatusController(@Value("${app.meetings.enabled:false}")boolean enabled,@Value("${app.meetings.media-enabled:false}")boolean media){this.enabled=enabled;this.media=media;}
    @GetMapping("/api/v1/meetings/status")public Map<String,Object> status(){return Map.of("enabled",enabled,"features",!enabled?List.of():media?List.of("GROUP_CALENDAR","RSVP","MEDIA"):List.of("GROUP_CALENDAR","RSVP"));}
}
