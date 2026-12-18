package vn.utbridora.auth.tokens;
/** Purpose-specific owner checks around the shared T1 dispatcher; no separate SMTP worker. */
public interface PublicationNoticePort {
    void prepare();
    boolean current(String notificationId);
    String organization(String notificationId);
    String invitation(String notificationId);
    void acknowledged(String notificationId);
}
