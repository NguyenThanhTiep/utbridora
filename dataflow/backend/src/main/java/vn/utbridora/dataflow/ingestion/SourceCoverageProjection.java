package vn.utbridora.dataflow.ingestion;

import java.time.Instant;
import java.util.*;

/** Derives coverage from durable evidence; transport never changes database state. */
public final class SourceCoverageProjection {
    public record Run(long generation,String state,Integer records,int terminal,boolean prepareReceipt,boolean completeChunkReceipts,Instant receivedAt,Instant processedAt){}
    public record Source(String coverage,Long activeGeneration,Long latestReceivedGeneration,boolean businessComplete,boolean empty,Instant lastReceivedAt,Instant lastSuccessfulProcessingAt,List<String>warnings){public Source{warnings=List.copyOf(warnings);}}
    public Source source(List<Run> runs,boolean currentAuthority,boolean rawProofAvailable){
        return source(runs,currentAuthority,rawProofAvailable,true);
    }
    public Source source(List<Run> runs,boolean currentAuthority,boolean rawProofAvailable,boolean currentReadVerified){
        if(!currentAuthority)return new Source("RESTRICTED",null,null,false,false,null,null,List.of("DF_PERMISSION_DENIED"));
        var sorted=runs.stream().sorted(Comparator.comparingLong(Run::generation)).toList();
        if(sorted.stream().anyMatch(r->r.generation()<1||r.terminal()<0||r.records()!=null&&(r.records()<0||r.terminal()>r.records())))throw IngestionFailure.manifest();
        if(sorted.stream().map(Run::generation).distinct().count()!=sorted.size())throw IngestionFailure.manifest();
        Run latest=sorted.isEmpty()?null:sorted.getLast(),active=null;
        for(var run:sorted)if(complete(run))active=run;
        Instant received=sorted.stream().filter(Run::prepareReceipt).map(Run::receivedAt).filter(Objects::nonNull).max(Instant::compareTo).orElse(null);
        Instant processed=sorted.stream().filter(SourceCoverageProjection::complete).map(Run::processedAt).filter(Objects::nonNull).max(Instant::compareTo).orElse(null);
        boolean fresh=latest!=null&&active!=null&&latest.generation()==active.generation(),empty=fresh&&active.records()==0;
        String coverage=!currentReadVerified?"UNVERIFIED":latest==null?"MISSING":fresh?"SOURCE_SNAPSHOT_COMPLETE":active!=null?"STALE":"PARTIAL";
        var warnings=new ArrayList<String>();if(empty)warnings.add("EMPTY_SOURCE");if(!rawProofAvailable)warnings.add("MISSING_CONTENT");
        return new Source(coverage,active==null?null:active.generation(),latest==null?null:latest.generation(),fresh&&rawProofAvailable&&currentReadVerified,empty,received,processed,warnings);
    }
    public boolean eligible(List<Source> required,boolean freshAuthority,boolean emptyAcknowledged,boolean hasOtherWork){
        return freshAuthority&&!required.isEmpty()&&required.stream().allMatch(Source::businessComplete)&&required.stream().allMatch(s->!s.empty()||emptyAcknowledged&&hasOtherWork);
    }
    public Instant lastFeedbackSynchronizationAt(List<Instant> committedSuccessfulObservations){return committedSuccessfulObservations.stream().filter(Objects::nonNull).max(Instant::compareTo).orElse(null);}
    private static boolean complete(Run r){return "COMPLETE".equals(r.state())&&r.records()!=null&&r.terminal()==r.records()&&r.prepareReceipt()&&(r.records()==0||r.completeChunkReceipts());}
}
