package vn.utbridora.auth.notifications;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Explicit runtime activation; local SMTP capture is independent of real mail delivery. */
@Component
public record NotificationConfig(boolean enabled,boolean workerEnabled,boolean mailEnabled,boolean localPreview,
                                 String publicUrl,String from) {
    public NotificationConfig(
        @Value("${app.notification-center.enabled:false}") boolean enabled,
        @Value("${app.notification-center.worker-enabled:false}") boolean workerEnabled,
        @Value("${app.notification-center.mail-enabled:false}") boolean mailEnabled,
        @Value("${app.notification-center.local-preview:false}") boolean localPreview,
        @Value("${app.public-url}") String publicUrl,
        @Value("${app.mail-from}") String from) {
        this.enabled=enabled;this.workerEnabled=workerEnabled;this.mailEnabled=mailEnabled;
        this.localPreview=localPreview;this.publicUrl=vn.utbridora.auth.operations.WorkflowValues.stripTrailingSlashes(publicUrl);this.from=from;
    }
}
