package vn.utbridora.auth.ai;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.internship.ai.*;
import static org.junit.jupiter.api.Assertions.*;
class Ai04ServingSchemaTest {
 private static final JsonMapper JSON=JsonMapper.builder().build();
 private static final LocalDate TODAY=LocalDate.of(2026,12,25);
 private TaskPlanAnonymizer.SanitizedInput input(){var s=new TaskPlanAnonymizer.StudentSlot("SV_1",UUID.randomUUID(),"Synthetic member",0,0,0);return new TaskPlanAnonymizer.SanitizedInput("Prepare sample observation report",List.of(s),Map.of("SV_1",s),0);}
 private Map<String,Object> task(){var t=new LinkedHashMap<String,Object>();t.put("title","Synthetic sample task");t.put("description","Observe synthetic data and prepare a report.");t.put("priority","NORMAL");t.put("dueDate","2026-12-27");t.put("assigneeTokens",List.of("SV_1"));t.put("reason","Synthetic suggestion");t.put("checklist",Collections.nCopies(8,"Check synthetic evidence"));t.put("dependencies",Collections.nCopies(8,"Reference only"));return t;}
 private AiTaskPlannerClient.GenerationResult generate(List<Map<String,Object>> tasks,AtomicInteger calls){var ai=AiTestConnections.create(AiTestConnections.environment(),(r,max)->{calls.incrementAndGet();return AiConnectionTest.gemini(JSON.writeValueAsString(Map.of("tasks",tasks)),true);});return new AiTaskPlannerClient(ai).generate("synthetic-actor","synthetic-scope",input(),"BALANCED",TODAY,TODAY.plusDays(30),TODAY.plusDays(2),()->{});}
 @Test void otherFeatureAndRoadmapSchemasRemainExactlyAtFIX02()throws Exception{try(var stream=getClass().getResourceAsStream("/ai/ai04-fix02-schemas.json")){assertNotNull(stream);var expected=JSON.readTree(stream);for(var feature:AiConnection.Feature.values())if(feature!=AiConnection.Feature.TASK_PLAN)assertEquals(expected.path(feature.name()),JSON.valueToTree(AiResponseSchemas.defaultFor(feature)),feature.name());assertEquals(expected.path("SCORING_OVERRIDE"),JSON.valueToTree(AiResponseSchemas.screeningScoring()));assertEquals(expected.path("ROADMAP_OVERRIDE"),JSON.valueToTree(AiResponseSchemas.taskRoadmap()));}}
 @Test void knownRejectedSchemaIsNotSentAgainAndValidBoundaryOutputIsAccepted()throws Exception{
  JsonNode rejected;try(var stream=getClass().getResourceAsStream("/ai/ai04-fix02-schemas.json")){rejected=JSON.readTree(stream).path("TASK_PLAN");}
  var calls=new AtomicInteger();var good=Collections.nCopies(20,task());var ai=AiTestConnections.create(AiTestConnections.environment(),(request,max)->{calls.incrementAndGet();JsonNode sent;try{sent=JSON.readTree(Ai04Http400Probe.body(request)).path("generationConfig").path("responseJsonSchema");}catch(Exception e){throw new java.io.IOException(e);}if(sent.equals(rejected))return new AiConnection.WireResponse(400,"{\"error\":{\"code\":400,\"status\":\"INVALID_ARGUMENT\",\"message\":\"The specified schema produces a constraint that has too many states for serving.\"}}");assertEquals("object",sent.path("type").asString());assertFalse(sent.path("additionalProperties").asBoolean());assertEquals("date",sent.path("properties").path("tasks").path("items").path("properties").path("dueDate").path("format").asString());return AiConnectionTest.gemini(JSON.writeValueAsString(Map.of("tasks",good)),true);});
  var result=new AiTaskPlannerClient(ai).generate("synthetic-actor","synthetic-scope",input(),"BALANCED",TODAY,TODAY.plusDays(30),TODAY.plusDays(2),()->{});assertEquals("gemini",result.mode());assertEquals(20,result.tasks().size());assertEquals(8,result.tasks().getFirst().checklist().size());assertEquals(8,result.tasks().getFirst().dependencies().size());assertEquals(1,calls.get());
 }
 @ParameterizedTest @ValueSource(strings={"TASKS_21","CHECKLIST_9","DEPENDENCIES_9","INVALID_DATE","UNKNOWN_RECIPIENT"})
 void relaxedServingCardinalityNeverWeakensBackendValidation(String malformed){var t=task();List<Map<String,Object>> all=List.of(t);switch(malformed){case "TASKS_21"->all=Collections.nCopies(21,t);case "CHECKLIST_9"->t.put("checklist",Collections.nCopies(9,"Over limit"));case "DEPENDENCIES_9"->t.put("dependencies",Collections.nCopies(9,"Over limit"));case "INVALID_DATE"->t.put("dueDate","2027-02-30");case "UNKNOWN_RECIPIENT"->t.put("assigneeTokens",List.of("SV_999"));default->throw new AssertionError();}var calls=new AtomicInteger();var result=generate(all,calls);assertEquals("fallback",result.mode());assertTrue(result.note().contains("INVALID_RESPONSE"));assertEquals(1,calls.get());}
 @Test void servingErrorKeepsOneAttemptAndExistingJavaFallback(){var calls=new AtomicInteger();var ai=AiTestConnections.create(AiTestConnections.environment(),(r,max)->{calls.incrementAndGet();return new AiConnection.WireResponse(400,"{\"error\":{\"status\":\"INVALID_ARGUMENT\",\"message\":\"Schema state limit\"}}");});var result=new AiTaskPlannerClient(ai).generate("synthetic-actor","synthetic-scope",input(),"BALANCED",TODAY,TODAY.plusDays(30),TODAY.plusDays(2),()->{});assertEquals("fallback",result.mode());assertTrue(result.note().contains("HTTP_400"));assertEquals(1,calls.get());}
}
