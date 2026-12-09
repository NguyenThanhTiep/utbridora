package vn.utbridora.auth.meetings;
import java.util.UUID;
import static vn.utbridora.auth.operations.WorkflowValues.*;
public final class MeetingMediaInputs {
    private MeetingMediaInputs(){}
    public record Open(Long expectedVersion){public Open{safe(expectedVersion);}}
    public record Request(Long scheduleVersion){public Request{safe(scheduleVersion);}}
    public record Decision(Long expectedVersion,String decision){public Decision{safe(expectedVersion);if(!java.util.Set.of("APPROVE","DENY").contains(decision==null?"":decision))throw failure(400,"SCHEMA_VALIDATION");}}
    public record Join(UUID admissionId,Long scheduleVersion){public Join{if(admissionId==null)throw failure(400,"SCHEMA_VALIDATION");safe(scheduleVersion);}}
    private static void safe(Long v){if(v==null||v<0||v>9_007_199_254_740_991L)throw failure(400,"SCHEMA_VALIDATION");}
}
