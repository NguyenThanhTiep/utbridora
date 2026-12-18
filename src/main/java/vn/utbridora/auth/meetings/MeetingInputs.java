package vn.utbridora.auth.meetings;

import java.time.*;
import java.util.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

public final class MeetingInputs {
    private MeetingInputs() {}
    public record Owner(String ownerType,UUID ownerId) {
        public Owner {if(ownerId==null||!Set.of("GROUP","SCREENING_CASE","FREELANCE_AGREEMENT","FREELANCE_APPLICATION").contains(ownerType==null?"":ownerType))throw failure(400,"SCHEMA_VALIDATION");}
    }
    public record Participant(UUID userId,String role) {
        public Participant {if(userId==null||!Set.of("HOST","ATTENDEE").contains(role==null?"":role))throw failure(400,"SCHEMA_VALIDATION");}
    }
    public record Create(Owner owner,String title,Instant startsAt,Instant endsAt,List<Participant> participants) {
        public Create {if(owner==null)throw failure(400,"SCHEMA_VALIDATION");title=text(title,160);participants=people(participants);duration(startsAt,endsAt);}
    }
    public record Schedule(Long expectedVersion,String title,Instant startsAt,Instant endsAt,List<Participant> participants,String reason) {
        public Schedule {checkVersion(expectedVersion);title=text(title,160);reason=text(reason,500);participants=people(participants);duration(startsAt,endsAt);}
    }
    public record Cancel(Long expectedVersion,String reasonCode,String decisionRef) {
        public Cancel {checkVersion(expectedVersion);reasonCode=reason(reasonCode);decisionRef=text(decisionRef,120);}
    }
    public record Rsvp(Long expectedVersion,String response,Instant suggestedStartsAt,String note) {
        public Rsvp {checkVersion(expectedVersion);if(!Set.of("ACCEPT","DECLINE","PROPOSE_TIME").contains(response==null?"":response))throw failure(400,"SCHEMA_VALIDATION");
            if(response.equals("PROPOSE_TIME")!=(suggestedStartsAt!=null))throw failure(400,"SCHEMA_VALIDATION");if(note!=null)note=text(note,500);}
    }
    private static List<Participant> people(List<Participant> value) {
        if(value==null||value.size()<2||value.size()>50||value.stream().anyMatch(Objects::isNull)||value.stream().map(Participant::userId).distinct().count()!=value.size()||value.stream().filter(p->p.role().equals("HOST")).count()!=1)throw failure(400,"SCHEMA_VALIDATION");
        return value.stream().sorted(Comparator.comparing(p->p.userId().toString())).toList();
    }
    private static void checkVersion(Long value){if(value==null||value<0||value>9_007_199_254_740_991L)throw failure(400,"SCHEMA_VALIDATION");}
    private static void duration(Instant start,Instant end) {
        if(start==null||end==null||start.getNano()%1000!=0||end.getNano()%1000!=0)throw failure(400,"SCHEMA_VALIDATION");
    }
}
