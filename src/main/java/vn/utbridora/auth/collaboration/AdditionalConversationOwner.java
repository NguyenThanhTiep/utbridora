package vn.utbridora.auth.collaboration;
import java.time.Instant;
import java.util.List;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.meetings.MeetingInputs;
/** Genuine non-T3 owner boundary. Missing adapters fail closed; no synthetic Placement/InternshipCase. */
public interface AdditionalConversationOwner {
    String ownerType();
    void lockBoundary(String id);
    GroupConversationOwner.Access require(Authentication auth,String id);
    boolean organize(Authentication auth,GroupConversationOwner.Access access);
    Instant mediaUntil(Authentication auth,GroupConversationOwner.Access access);
    void window(GroupConversationOwner.Access access,Instant from,Instant until);
    void participants(GroupConversationOwner.Access access,List<MeetingInputs.Participant> people);
    default java.util.Map<String,String> labels(Authentication auth,GroupConversationOwner.Access a,java.util.Set<String> requested){return java.util.Map.of();}
    default List<String> candidates(Authentication auth){return List.of();}
    /** Acquire shared aggregate roots in a deterministic order before a multi-owner read. */
    default void lockReadBatchRoots(List<String> ownerIds){}
    default void opened(Authentication host,GroupConversationOwner.Access access){}
}
