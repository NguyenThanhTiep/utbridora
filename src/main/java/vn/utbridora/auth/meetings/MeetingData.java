package vn.utbridora.auth.meetings;
import java.time.*;
import java.util.Map;
/** UTC JDBC values shared by the new owner adapters; no authorization is inferred here. */
public final class MeetingData {
    private MeetingData(){}
    public static long num(Map<String,Object> r,String k){return ((Number)r.get(k)).longValue();}
    public static String str(Map<String,Object> r,String k){return r.get(k)==null?null:r.get(k).toString();}
    public static Instant time(Map<String,Object> r,String k){Object v=r.get(k);return v==null?null:v instanceof java.sql.Timestamp t?t.toLocalDateTime().toInstant(ZoneOffset.UTC):((LocalDateTime)v).toInstant(ZoneOffset.UTC);}
    public static Instant min(Instant a,Instant b){return a.isBefore(b)?a:b;}
}
