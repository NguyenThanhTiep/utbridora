package vn.utbridora.auth.meetings;

import java.time.Instant;

/** All network methods are called outside the business transaction. Implementations never log credentials. */
public interface MeetingProvider {
    record Event(String id,String type,String room,String identity,Instant occurredAt) {}
    void create(String room);
    boolean absent(String room);
    void remove(String room,String identity,long cutoffSeconds);
    void delete(String room);
    String token(String room,String identity,Instant expiresAt);
    String serverUrl();
    Event verify(String raw,String authorization);
}
