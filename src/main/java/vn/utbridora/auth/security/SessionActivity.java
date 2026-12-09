package vn.utbridora.auth.security;

import jakarta.servlet.http.HttpSession;
import java.time.Instant;

/** Browser interaction is distinct from polling, SSE and background reads. */
public final class SessionActivity {
    private static final String KEY=SessionActivity.class.getName()+".lastInteraction";
    private SessionActivity() {}
    public static long last(HttpSession session,Instant now) {
        Object value=session.getAttribute(KEY);
        if(value instanceof Long timestamp)return timestamp;
        mark(session,now);
        return now.toEpochMilli();
    }
    public static void mark(HttpSession session,Instant now) {session.setAttribute(KEY,now.toEpochMilli());}
    public static boolean expired(HttpSession session,Instant now) {
        int seconds=session.getMaxInactiveInterval();
        return seconds>0 && now.toEpochMilli()-last(session,now)>=seconds*1000L;
    }
}
