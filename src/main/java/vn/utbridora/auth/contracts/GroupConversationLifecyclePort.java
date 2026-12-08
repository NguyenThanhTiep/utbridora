package vn.utbridora.auth.contracts;

/** Called only by the persisted group owner's transaction, never from a public GET. */
public interface GroupConversationLifecyclePort {
    void groupCreated(String groupId);
}
