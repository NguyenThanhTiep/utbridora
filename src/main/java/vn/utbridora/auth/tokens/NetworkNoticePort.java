package vn.utbridora.auth.tokens;
/** Checks the current purpose of a network notice around the shared T1 dispatcher. */
public interface NetworkNoticePort {boolean current(String outboxId);String link(String outboxId);}
