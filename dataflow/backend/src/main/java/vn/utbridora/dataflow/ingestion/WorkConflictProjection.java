package vn.utbridora.dataflow.ingestion;

import java.time.*;
import java.util.*;

/** Read-only G4 input for future G5; does not select, confirm, resolve or write a snapshot. */
public final class WorkConflictProjection {
    public record Evidence(UUID scope,LocalDate week,String project,String workRef,UUID resultId,UUID sourceVersion,
                           UUID connection,String externalId,String revision,String canonicalHash,String status,
                           String semantics,Instant activity,boolean valid) {}
    public record WorkKey(UUID scope,LocalDate week,String project,String workRef) {}
    public record Flag(UUID resultId,String code,String groupKey) {}
    public record Candidate(WorkKey key,List<UUID> resultIds,List<Flag> flags) {
        public Candidate{resultIds=List.copyOf(resultIds);flags=List.copyOf(flags);}
    }
    public List<Candidate> project(UUID scope,LocalDate week,String project,List<Evidence> input){
        Objects.requireNonNull(scope);Objects.requireNonNull(week);Objects.requireNonNull(project);
        var unique=new TreeMap<String,Evidence>();
        for(var e:input){
            if(!scope.equals(e.scope())||!week.equals(e.week())||!project.equals(e.project()))throw new IngestionFailure(404,"DF_PERMISSION_DENIED");
            if(!e.valid()||e.workRef()==null||e.workRef().isBlank())continue;
            var prior=unique.putIfAbsent(e.resultId().toString(),e);if(prior!=null&&!prior.equals(e))throw new IngestionFailure(409,"DF_VERSION_CONFLICT");
        }
        var groups=new TreeMap<String,List<Evidence>>();for(var e:unique.values())groups.computeIfAbsent(e.workRef(),k->new ArrayList<>()).add(e);
        var out=new ArrayList<Candidate>();
        for(var entry:groups.entrySet()){
            var evidence=entry.getValue();var flags=new ArrayList<Flag>();
            for(var e:evidence){
                boolean status=evidence.stream().anyMatch(other->!other.resultId().equals(e.resultId())&&Objects.equals(e.semantics(),other.semantics())&&e.semantics()!=null&&e.activity()!=null&&other.activity()!=null&&sameWeek(e.activity(),week)&&sameWeek(other.activity(),week)&&!Objects.equals(e.status(),other.status()));
                boolean variant=evidence.stream().anyMatch(other->!other.resultId().equals(e.resultId())&&e.connection().equals(other.connection())&&Objects.equals(e.externalId(),other.externalId())&&Objects.equals(e.revision(),other.revision())&&!Objects.equals(e.canonicalHash(),other.canonicalHash()));
                if(status)flags.add(new Flag(e.resultId(),"STATUS_CONFLICT","status:"+scope+":"+week+":"+entry.getKey()));
                if(variant)flags.add(new Flag(e.resultId(),"CONTENT_VARIANT","variant:"+scope+":"+week+":"+entry.getKey()));
            }
            out.add(new Candidate(new WorkKey(scope,week,project,entry.getKey()),evidence.stream().map(Evidence::resultId).toList(),flags));
        }
        return List.copyOf(out);
    }
    private static boolean sameWeek(Instant instant,LocalDate week){var zone=ZoneId.of("Asia/Ho_Chi_Minh");return !instant.isBefore(week.atStartOfDay(zone).toInstant())&&instant.isBefore(week.plusDays(7).atStartOfDay(zone).toInstant());}
}
