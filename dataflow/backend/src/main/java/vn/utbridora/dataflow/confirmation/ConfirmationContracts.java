package vn.utbridora.dataflow.confirmation;
import tools.jackson.databind.JsonNode;import vn.utbridora.dataflow.ingestion.*;import java.time.*;import java.text.Normalizer;import java.util.*;
/** S07 closed wire contract; keeps missing distinct from explicit null. */
public final class ConfirmationContracts {
 private ConfirmationContracts(){}
 public enum Mode{PREVIEW,CONFIRM} public enum TargetKind{WORK,EVIDENCE} public enum Decision{EXCLUDE,RESTORE}
 public record Vector(long candidateVersion,long mappingVersion,long linkVersion,String ruleVersion,long coverageVersion,List<UUID> sourceVersions){public Vector{sourceVersions=List.copyOf(sourceVersions);}}
 public record Link(UUID resultId,UUID targetWorkId,long expectedWorkVersion,String reason){}
 public record Resolution(UUID workId,long expectedWorkVersion,String selectedStatus,String reason){}
 public record Selection(TargetKind targetKind,UUID targetId,Decision decision,long expectedDecisionVersion,String reason){}
 public record Plan(List<Link> links,List<Resolution> statusResolutions,List<Selection> selectionDecisions,List<String> acknowledgedWarnings){public Plan{links=List.copyOf(links);statusResolutions=List.copyOf(statusResolutions);selectionDecisions=List.copyOf(selectionDecisions);acknowledgedWarnings=List.copyOf(acknowledgedWarnings);}}
 public record Projection(String completedWork,String difficulties,String nextPlan,List<UUID> evidenceFileIds){public Projection{evidenceFileIds=List.copyOf(evidenceFileIds);text(completedWork,1,10000);text(difficulties,0,5000);text(nextPlan,1,5000);if(evidenceFileIds.size()>20)throw schema();}}
 public record Request(UUID caseId,LocalDate weekStart,Mode mode,Vector expected,Plan proposal,Projection expectedProjection,boolean projectionPresent){}
 public record Response(Mode mode,String state,UUID snapshotId,Long snapshotVersion,Projection projection,int selectedWorkCount,int selectedEvidenceCount,List<String> blockingErrors,List<String>warnings,String snapshotKind,boolean reportReady){}
 public record SelectionEvent(TargetKind targetKind,UUID targetId,Decision decision,long fromVersion,long toVersion,String reason,UUID actorId,Instant decidedAt,UUID sourceVersionId,String processingSignature){}
 public record ConfirmedDecisions(Plan inputPlan,List<SelectionEvent> selectionEvents){}
 public record CurrentSelection(TargetKind targetKind,UUID targetId,String selection,long decisionVersion,String reason){}
 public static Request parse(byte[] raw,IngestionJson json){
  if(raw.length>2097152)throw schema();var n=json.tree(raw);keys(n,Set.of("caseId","weekStart","mode","expected","proposal","expectedProjection"));var c=id(n,"caseId");LocalDate week;Mode mode;try{week=LocalDate.parse(string(n,"weekStart"));mode=Mode.valueOf(string(n,"mode"));}catch(RuntimeException e){throw schema();}if(week.getDayOfWeek()!=DayOfWeek.MONDAY)throw schema();
  var v=n.path("expected");keys(v,Set.of("candidateVersion","mappingVersion","linkVersion","coverageVersion","ruleVersion","sourceVersions"));var versions=array(v,"sourceVersions",400,true).stream().map(ConfirmationContracts::id).toList();unique(versions);var expected=new Vector(number(v,"candidateVersion"),number(v,"mappingVersion"),number(v,"linkVersion"),text(string(v,"ruleVersion"),1,64),number(v,"coverageVersion"),versions);
  var p=n.path("proposal");keys(p,Set.of("links","statusResolutions","selectionDecisions","acknowledgedWarnings"));
  var links=array(p,"links",200,false).stream().map(x->{keys(x,Set.of("resultId","targetWorkId","expectedWorkVersion","reason"));return new Link(id(x,"resultId"),id(x,"targetWorkId"),number(x,"expectedWorkVersion"),reason(x));}).toList();unique(links.stream().map(Link::resultId).toList());
  var resolutions=array(p,"statusResolutions",200,false).stream().map(x->{keys(x,Set.of("workId","expectedWorkVersion","selectedStatus","reason"));String status=string(x,"selectedStatus");if(!Set.of("OPEN","IN_PROGRESS","DONE").contains(status))throw schema();return new Resolution(id(x,"workId"),number(x,"expectedWorkVersion"),status,reason(x));}).toList();unique(resolutions.stream().map(Resolution::workId).toList());
  var decisions=array(p,"selectionDecisions",400,false).stream().map(x->{keys(x,Set.of("targetKind","targetId","decision","expectedDecisionVersion","reason"));try{return new Selection(TargetKind.valueOf(string(x,"targetKind")),id(x,"targetId"),Decision.valueOf(string(x,"decision")),number(x,"expectedDecisionVersion"),reason(x));}catch(IllegalArgumentException e){throw schema();}}).toList();unique(decisions.stream().map(x->x.targetKind()+":"+x.targetId()).toList());
  var warnings=array(p,"acknowledgedWarnings",100,false).stream().map(x->{if(!x.isString())throw schema();return text(x.asString(),1,128);}).toList();unique(warnings);Projection projection=null;if(n.has("expectedProjection")&&!n.path("expectedProjection").isNull())projection=projection(n.path("expectedProjection"));if(mode==Mode.CONFIRM&&!n.has("expectedProjection"))throw schema();return new Request(c,week,mode,expected,new Plan(links,resolutions,decisions,warnings),projection,n.has("expectedProjection"));
 }
 public static Projection projection(JsonNode n){keys(n,Set.of("completedWork","difficulties","nextPlan","evidenceFileIds"));return new Projection(string(n,"completedWork"),string(n,"difficulties"),string(n,"nextPlan"),array(n,"evidenceFileIds",20,true).stream().map(ConfirmationContracts::id).toList());}
 public static void keys(JsonNode n,Set<String> allowed){if(!n.isObject())throw schema();for(var e:n.properties())if(!allowed.contains(e.getKey()))throw schema();}
 public static String string(JsonNode n,String k){if(!n.path(k).isString())throw schema();return n.path(k).asString();}
 public static UUID id(JsonNode n,String k){return id(n.path(k));}public static UUID id(JsonNode n){if(!n.isString())throw schema();try{String s=n.asString();UUID v=UUID.fromString(s);if(s.length()!=36||!v.toString().equalsIgnoreCase(s))throw schema();return v;}catch(IllegalArgumentException e){throw schema();}}
 public static long number(JsonNode n,String k){var v=n.path(k);if(!v.isIntegralNumber()||!v.toString().matches("0|[1-9][0-9]{0,15}")||v.asLong()<0||v.asLong()>9007199254740991L)throw schema();return v.asLong();}
 public static List<JsonNode> array(JsonNode n,String k,int max,boolean required){var a=n.path(k);if(a.isMissingNode()&&!required)return List.of();if(!a.isArray()||a.size()>max)throw schema();var result=new ArrayList<JsonNode>();a.forEach(result::add);return result;}
 public static String reason(JsonNode n){return text(Normalizer.normalize(string(n,"reason").strip(),Normalizer.Form.NFC),1,500);}
 public static String text(String s,int min,int max){if(s==null||s.codePointCount(0,s.length())<min||s.codePointCount(0,s.length())>max)throw new IngestionFailure(422,"DF_REQUIRED_VALUE");return s;}
 private static void unique(List<?> items){if(new HashSet<>(items).size()!=items.size())throw schema();}public static IngestionFailure schema(){return IngestionFailure.schema();}
}
