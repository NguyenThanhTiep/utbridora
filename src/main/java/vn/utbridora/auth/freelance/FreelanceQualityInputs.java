package vn.utbridora.auth.freelance;

import java.time.Instant;
import java.math.BigDecimal;
import java.util.*;
import static vn.utbridora.auth.freelance.FreelanceInputs.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

public final class FreelanceQualityInputs {
 private FreelanceQualityInputs(){}
 public record Criterion(String code,String label,Integer weight){public Criterion{
  if(code==null||!code.matches("[A-Z][A-Z0-9_]{0,29}")||weight==null||weight<1||weight>100)throw failure(400,"SCHEMA_VALIDATION");label=text(label,160);
 }}
 public record Selection(String mode,String instructions,Integer durationMinutes,Integer passMark,List<Criterion> criteria){public Selection{
  if(!Set.of("PROFILE","WRITTEN","INTERVIEW","BOTH").contains(mode==null?"":mode))throw failure(400,"SCHEMA_VALIDATION");
  instructions=text(instructions,10000);
  if(durationMinutes==null||durationMinutes<15||durationMinutes>180||passMark==null||passMark<1||passMark>100||criteria==null||criteria.isEmpty()||criteria.size()>10||criteria.stream().anyMatch(Objects::isNull)||criteria.stream().mapToInt(Criterion::weight).sum()!=100||criteria.stream().map(Criterion::code).distinct().count()!=criteria.size())throw failure(422,"SELECTION_CRITERIA_INVALID");
  criteria=List.copyOf(criteria);
 }}
 public record Milestone(String title,String acceptanceCriteria,Instant dueAt){public Milestone{title=text(title,160);acceptanceCriteria=text(acceptanceCriteria,2000);if(dueAt==null)throw failure(400,"SCHEMA_VALIDATION");}}
 public record Start(Long expectedVersion){public Start{ver(expectedVersion);}}
 public record Submit(Long expectedVersion,String answer){public Submit{ver(expectedVersion);answer=text(answer,20000);}}
 public record Evaluate(Long expectedVersion,Map<String,Object> scores,String feedback,UUID meetingId,Long meetingScheduleVersion,Instant offerConfirmBy){public Evaluate{ver(expectedVersion);feedback=text(feedback,2000);if(scores==null)throw failure(400,"SCHEMA_VALIDATION");}}
 public record Complete(Long expectedVersion,UUID deliveryId,Map<String,Object> scores,String comment){public Complete{ver(expectedVersion);if(deliveryId==null)throw failure(400,"SCHEMA_VALIDATION");comment=text(comment,2000);qualityScores(scores);}}
 public record Feedback(Long expectedVersion,Map<String,Object> scores,String comment,Boolean shareEvidence){public Feedback{ver(expectedVersion);comment=text(comment,2000);if(shareEvidence==null)throw failure(400,"SCHEMA_VALIDATION");qualityScores(scores);}}
 static BigDecimal score(Object value){
  if(!(value instanceof Number))throw failure(400,"SCHEMA_VALIDATION");
  try{var n=new BigDecimal(value.toString());if(n.signum()<0||n.compareTo(BigDecimal.valueOf(5))>0||n.stripTrailingZeros().scale()>2)throw failure(422,"SCORE_OUT_OF_RANGE");return n;}catch(NumberFormatException e){throw failure(400,"SCHEMA_VALIDATION");}
 }
 static void qualityScores(Map<String,Object> scores){if(scores==null||!scores.keySet().equals(Set.of("QUALITY","TIMELINESS","COMMUNICATION")))throw failure(400,"SCHEMA_VALIDATION");scores.values().forEach(FreelanceQualityInputs::score);}
 static boolean written(Selection s){return s!=null&&Set.of("WRITTEN","BOTH").contains(s.mode());}
 static boolean interview(Selection s){return s!=null&&Set.of("INTERVIEW","BOTH").contains(s.mode());}
}
