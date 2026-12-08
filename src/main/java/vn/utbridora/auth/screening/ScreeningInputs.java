package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import java.net.URI;
import static vn.utbridora.auth.operations.WorkflowValues.*;
public final class ScreeningInputs {
    private ScreeningInputs(){}
    public record Plan(UUID cooperationId,String method,Instant opensAt,Instant closesAt,UUID templateId,List<String> rubric,Instant activityClosesAt,Instant decisionDueAt){public Plan{if(cooperationId==null)throw failure(400,"SCHEMA_VALIDATION");method=choice(method,"INTERVIEW","WRITTEN");rubric=lines(rubric,10,500);times(opensAt,closesAt,activityClosesAt,decisionDueAt);}}
    public record PlanUpdate(Long expectedVersion,String method,Instant opensAt,Instant closesAt,UUID templateId,List<String> rubric,Instant activityClosesAt,Instant decisionDueAt){public PlanUpdate{safe(expectedVersion);method=choice(method,"INTERVIEW","WRITTEN");rubric=lines(rubric,10,500);times(opensAt,closesAt,activityClosesAt,decisionDueAt);}}
    public record Version(Long expectedVersion){public Version{safe(expectedVersion);}}
    public record Reason(Long expectedVersion,String reasonCode,String decisionRef){public Reason{safe(expectedVersion);reasonCode=reason(reasonCode);decisionRef=text(decisionRef,120);}}
    public record Assignment(UUID userId,List<String> capabilities,Instant effectiveFrom,Instant effectiveUntil,String decisionRef){public Assignment{if(userId==null||capabilities==null||capabilities.isEmpty()||capabilities.size()>3||new HashSet<>(capabilities).size()!=capabilities.size()||!Set.of("MANAGE","INTERVIEW","ASSESS").containsAll(capabilities))throw failure(400,"SCHEMA_VALIDATION");capabilities=capabilities.stream().sorted().toList();times(effectiveFrom,effectiveUntil);decisionRef=text(decisionRef,120);}}
    public record Invite(UUID proposalItemId,Long expectedProposalVersion,Long planVersion){public Invite{if(proposalItemId==null)throw failure(400,"SCHEMA_VALIDATION");safe(expectedProposalVersion);safe(planVersion);}}
    public record Response(Long expectedVersion,String decision){public Response{safe(expectedVersion);decision=choice(decision,"ACCEPT","DECLINE");}}
    public record Template(String title,String instructions,Integer durationMinutes,String answerMode,List<String> criteria,UUID enterpriseOrgId,UUID schoolOrgId){public Template{title=text(title,160);instructions=text(instructions,20000);duration(durationMinutes);answerMode=choice(answerMode,"TEXT","URL","FILES");criteria=lines(criteria,10,1000);if(enterpriseOrgId==null||schoolOrgId==null)throw failure(400,"SCHEMA_VALIDATION");}}
    public record TemplateUpdate(Long expectedVersion,String title,String instructions,Integer durationMinutes,String answerMode,List<String> criteria){public TemplateUpdate{safe(expectedVersion);title=text(title,160);instructions=text(instructions,20000);duration(durationMinutes);answerMode=choice(answerMode,"TEXT","URL","FILES");criteria=lines(criteria,10,1000);}}
    public record AnswerInput(Long expectedVersion,Map<String,Object> answer){public AnswerInput{safe(expectedVersion);answer=ScreeningInputs.answer(answer);}}
    public record Grade(Long expectedCaseVersion,Long expectedResultVersion,String outcome,String feedback,String internalNote){public Grade{safe(expectedCaseVersion);safe(expectedResultVersion);outcome=choice(outcome,"PASS","FAIL");feedback=text(feedback,2000);if(internalNote!=null)internalNote=text(internalNote,2000);}}
    public record Publish(Long expectedCaseVersion,Long expectedResultVersion,String reasonCode,String decisionRef){public Publish{safe(expectedCaseVersion);safe(expectedResultVersion);reasonCode=reason(reasonCode);decisionRef=text(decisionRef,120);}}
    public record Correction(Long expectedCaseVersion,Long expectedResultVersion,String reasonCode,String decisionRef,String reason){public Correction{safe(expectedCaseVersion);safe(expectedResultVersion);reasonCode=vn.utbridora.auth.operations.WorkflowValues.reason(reasonCode);decisionRef=text(decisionRef,120);reason=text(reason,2000);}}
    public record Attendance(Long expectedVersion,String outcome,String note,UUID meetingId,Long scheduleVersion){public Attendance{safe(expectedVersion);safe(scheduleVersion);outcome=choice(outcome,"HELD","NO_SHOW");note=text(note,2000);if(meetingId==null)throw failure(400,"SCHEMA_VALIDATION");}}
    public record Supplement(Long expectedVersion,Long expectedCaseVersion,UUID submissionId,Instant dueAt,String comment){public Supplement{safe(expectedVersion);safe(expectedCaseVersion);if(submissionId==null)throw failure(400,"SCHEMA_VALIDATION");times(dueAt);comment=text(comment,2000);}}
    public record Resume(Long expectedVersion,Long expectedCaseVersion){public Resume{safe(expectedVersion);safe(expectedCaseVersion);}}
    public static Map<String,Object> answer(Map<String,Object> a){
        if(a==null||!(a.get("kind") instanceof String k))throw failure(400,"SCHEMA_VALIDATION");Set<String> fields=switch(k){case "TEXT"->Set.of("kind","text");case "URL"->Set.of("kind","url","note");case "FILES"->Set.of("kind","fileIds","note");default->throw failure(400,"SCHEMA_VALIDATION");};if(!a.keySet().equals(fields))throw failure(400,"SCHEMA_VALIDATION");
        var result=new LinkedHashMap<String,Object>();result.put("kind",k);
        if(k.equals("TEXT")){if(!(a.get("text") instanceof String s)||s.isBlank()||s.codePointCount(0,s.length())>20000)throw failure(400,"SCHEMA_VALIDATION");result.put("text",s);}
        if(k.equals("URL")){if(!(a.get("url") instanceof String s)||s.length()>2048)throw failure(400,"SCHEMA_VALIDATION");try{var u=URI.create(s);if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null)throw new IllegalArgumentException();}catch(IllegalArgumentException invalid){throw failure(400,"SCHEMA_VALIDATION");}result.put("url",s);}
        if(k.equals("FILES")){if(!(a.get("fileIds") instanceof List<?> ids)||ids.isEmpty()||ids.size()>5||ids.stream().anyMatch(x->!(x instanceof String)))throw failure(400,"SCHEMA_VALIDATION");var canonical=ids.stream().map(x->uuid((String)x)).toList();if(new HashSet<>(canonical).size()!=canonical.size())throw failure(400,"SCHEMA_VALIDATION");result.put("fileIds",canonical);}
        if(!k.equals("TEXT")){if(a.get("note")!=null&&!(a.get("note")instanceof String))throw failure(400,"SCHEMA_VALIDATION");result.put("note",a.get("note")==null?null:text((String)a.get("note"),2000));}return Collections.unmodifiableMap(result);
    }
    static void safe(Long v){if(v==null||v<0||v>9_007_199_254_740_991L)throw failure(400,"SCHEMA_VALIDATION");}
    static void times(Instant... values){for(var v:values)if(v==null||v.getNano()%1000!=0)throw failure(400,"SCHEMA_VALIDATION");}
    static String choice(String v,String... allowed){if(v==null||!Set.of(allowed).contains(v))throw failure(400,"SCHEMA_VALIDATION");return v;}
    static List<String> lines(List<String> v,int count,int length){if(v==null||v.isEmpty()||v.size()>count)throw failure(400,"SCHEMA_VALIDATION");return v.stream().map(x->text(x,length)).toList();}
    static void duration(Integer v){if(v!=null&&(v<15||v>480))throw failure(400,"SCHEMA_VALIDATION");}
}
