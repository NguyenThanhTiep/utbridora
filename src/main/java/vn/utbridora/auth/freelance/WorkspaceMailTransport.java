package vn.utbridora.auth.freelance;
/** The adapter reports SMTP acceptance only. It does not prove inbox delivery. */
public interface WorkspaceMailTransport {void send(String recipient,String stableMessageId,String resourceType,String resourceId);}
