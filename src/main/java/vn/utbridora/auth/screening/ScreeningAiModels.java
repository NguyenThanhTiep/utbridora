package vn.utbridora.auth.screening;

import java.time.Instant;
import java.util.*;
import static vn.utbridora.auth.screening.ScreeningInputs.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Draft-only contracts. No candidate, answer, outcome, invitation or publication fields. */
public final class ScreeningAiModels {
    private ScreeningAiModels() {}
    public record Context(UUID cooperationId,UUID planId,Long expectedVersion) {
        public Context {if(cooperationId==null||(planId==null)!=(expectedVersion==null))throw failure(400,"SCHEMA_VALIDATION");if(expectedVersion!=null)safe(expectedVersion);}
    }
    public record Window(Instant opensAt,Instant activityClosesAt,Instant decisionDueAt,Instant closesAt) {
        public Window {times(opensAt,activityClosesAt,decisionDueAt,closesAt);}
    }
    public record Spec(Integer roundNo,String method,Integer durationMinutes,UUID templateId,String focus) {
        public Spec {if(roundNo==null||roundNo<1||roundNo>5)throw failure(422,"SCREENING_ROUND_LIMIT");method=choice(method,"INTERVIEW","WRITTEN");if(durationMinutes==null)throw failure(400,"SCHEMA_VALIDATION");duration(durationMinutes);focus=text(focus,300);if(method.equals("INTERVIEW")&&templateId!=null)throw failure(422,"ASSESSMENT_TEMPLATE_INVALID");}
    }
    public record Request(Context context,Window window,String progressionMode,List<Spec> rounds,String requirements) {
        public Request {if(context==null||window==null||rounds==null||rounds.isEmpty()||rounds.size()>5)throw failure(422,"SCREENING_ROUND_LIMIT");progressionMode=choice(progressionMode,"EACH_ROUND","AUTO","MANAGER");for(int i=0;i<rounds.size();i++)if(rounds.get(i)==null||rounds.get(i).roundNo()!=i+1)throw failure(422,"SCREENING_ROUND_ORDER");requirements=requirements==null?"":requirements.strip();if(requirements.length()>3000)throw failure(400,"SCHEMA_VALIDATION");rounds=List.copyOf(rounds);}
    }
    public record ContentRequest(Context context,Spec round,String part,String requirements) {
        public ContentRequest {if(context==null||round==null)throw failure(400,"SCHEMA_VALIDATION");part=choice(part,"QUESTIONS","SCORING");requirements=requirements==null?"":requirements.strip();if(requirements.length()>3000)throw failure(400,"SCHEMA_VALIDATION");}
    }
    public record Criterion(String label,Integer points) {}
    public record RoundDraft(Integer roundNo,String title,String objective,String method,Integer durationMinutes,UUID templateId,List<String> criteria) {
        public RoundDraft {if(roundNo==null||roundNo<1||roundNo>5)throw failure(422,"SCREENING_ROUND_LIMIT");title=text(title,160);objective=text(objective,300);method=choice(method,"INTERVIEW","WRITTEN");if(durationMinutes==null)throw failure(400,"SCHEMA_VALIDATION");duration(durationMinutes);criteria=lines(criteria,10,500);if(method.equals("INTERVIEW")&&templateId!=null)throw failure(422,"ASSESSMENT_TEMPLATE_INVALID");}
    }
    public record Response(String source,String status,String contextVersion,Window window,String progressionMode,List<RoundDraft> rounds,List<String> notices) {}
    public record ContentResponse(String source,String status,String contextVersion,String part,String title,List<String> questions,List<Criterion> scoring,List<String> notices) {}
    public record Check(Request plan,ContentRequest content,String contextVersion) {
        public Check {if((plan==null)==(content==null)||contextVersion==null||!contextVersion.matches("[a-f0-9]{64}"))throw failure(400,"SCHEMA_VALIDATION");}
    }
    /** Explicit save uses canonical plan/round commands, never an AI generation result as authority. */
    public record Save(Plan plan,List<RoundDraft> rounds) {
        public Save {if(plan==null||rounds==null||rounds.isEmpty()||rounds.size()>5)throw failure(422,"SCREENING_ROUND_LIMIT");rounds=List.copyOf(rounds);for(int i=0;i<rounds.size();i++){var r=rounds.get(i);if(r==null||r.roundNo()!=i+1)throw failure(422,"SCREENING_ROUND_ORDER");new Round(1L,r.title(),r.method(),r.templateId(),r.criteria());text(r.objective(),300);duration(r.durationMinutes());}if(!rounds.getFirst().method().equals(plan.method())||!Objects.equals(rounds.getFirst().templateId(),plan.templateId())||!rounds.getFirst().criteria().equals(plan.rubric()))throw failure(400,"SCHEMA_VALIDATION");}
    }
}
