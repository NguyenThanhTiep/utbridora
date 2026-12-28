package vn.utbridora.auth.freelance;

import java.util.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Read-only assistance; these records are never business commands. */
public final class FreelanceAiModels {
 private FreelanceAiModels(){}
 public enum Kind { PROJECT, REVIEW, APPLICATION, CHECKLIST, DELIVERY }
 public static final Set<String> PROJECT_FIELDS=Set.of("title","scope","deliverables","acceptanceCriteria","skills","capacity","referenceFee","applyFrom","applyUntil","workStart","dueAt","milestones");
 public record Request(Kind kind,UUID objectId,UUID cooperationId,Long expectedVersion,Long revision,String description,Map<String,String> fields,List<String> selectedSkills,List<Integer> milestoneWeeks){
  public Request{
   if(kind==null||kind!=Kind.PROJECT&&objectId==null||objectId==null&&cooperationId==null||description==null||description.length()>4000||description.indexOf('\0')>=0||fields==null||fields.size()>12||selectedSkills==null||selectedSkills.size()>20||milestoneWeeks==null||milestoneWeeks.size()>5)throw failure(400,"SCHEMA_VALIDATION");
   var allowed=kind==Kind.PROJECT?PROJECT_FIELDS:kind==Kind.APPLICATION?Set.of("message"):kind==Kind.DELIVERY?Set.of("note"):Set.<String>of();
   for(var e:fields.entrySet())if(!allowed.contains(e.getKey())||e.getValue()==null||e.getValue().length()>10000||e.getValue().indexOf('\0')>=0)throw failure(400,"SCHEMA_VALIDATION");
   if(fields.values().stream().mapToInt(String::length).sum()>40000||selectedSkills.stream().anyMatch(s->s==null||s.isBlank()||s.length()>100)||new HashSet<>(selectedSkills).size()!=selectedSkills.size())throw failure(400,"SCHEMA_VALIDATION");
   int before=0;for(Integer w:milestoneWeeks){if(w==null||w<=before||w>104)throw failure(422,"MILESTONE_INVALID");before=w;}
   fields=Map.copyOf(fields);selectedSkills=List.copyOf(selectedSkills);milestoneWeeks=List.copyOf(milestoneWeeks);
  }
 }
 public record Validate(Request request,String sourceVersion){public Validate{if(request==null||sourceVersion==null||sourceVersion.length()>128)throw failure(400,"SCHEMA_VALIDATION");}}
 public record Draft(String source,String model,String status,String sourceVersion,Map<String,String> fields,Map<String,String> proposals,List<String> notices,List<String> checklist,List<String> missingSkills,String summary){}
 public record Context(String stamp,FreelanceInputs.Terms terms,String state,long revision,long version,int milestone,int deliveries,String enterpriseName){public Context(String stamp,FreelanceInputs.Terms terms,String state,long revision,long version,int milestone,int deliveries){this(stamp,terms,state,revision,version,milestone,deliveries,null);}}
}
