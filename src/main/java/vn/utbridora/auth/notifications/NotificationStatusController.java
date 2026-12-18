package vn.utbridora.auth.notifications;
import java.util.*;
import org.springframework.web.bind.annotation.*;
@RestController
public class NotificationStatusController {
    final NotificationConfig config;
    public NotificationStatusController(NotificationConfig c){config=c;}
    @GetMapping("/api/v1/notification-center/status") public Object status(){return Map.of("enabled",config.enabled(),"automaticEmail",config.enabled()&&config.workerEnabled()&&config.mailEnabled(),"digestMinutes",15);}
}
