package dev.g7;
import java.nio.file.*;import java.nio.charset.StandardCharsets;import java.time.*;import java.util.*;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.support.JdbcTransactionManager;import org.springframework.transaction.support.TransactionTemplate;import tools.jackson.databind.JsonNode;import tools.jackson.databind.json.JsonMapper;
/** Masked offline business restore into new owned schema only; never copies auth/session or weekly outputs. */
public final class G7NativeCopyImport {
 static String s(JsonNode v,String k){return v.path(k).asString();}
 static String mapped(String root,String type,String origin){return UUID.nameUUIDFromBytes((root+":"+type+":"+origin).getBytes(StandardCharsets.UTF_8)).toString();}
 static LocalDateTime time(String v){return LocalDateTime.parse(v.replace(' ','T'));}
 public static void main(String[] args)throws Exception {
  OwnedDataSource.configureTls("native");var json=JsonMapper.builder().build();var input=json.readTree(Files.readAllBytes(Path.of("/run/g7/native/seed-input.json")));var data=json.readTree(Files.readAllBytes(Path.of("/run/g7/native/copied-business.json")));
  if(!s(input,"ownerId").equals(System.getenv("G7_OWNER_ID"))||!s(input,"runId").equals(System.getenv("G7_RUN_ID"))||!s(data,"classification").equals("COPIED_MASKED_NATIVE_DATA"))throw new IllegalStateException("Copy ownership/classification mismatch");
  var ds=new OwnedDataSource("native","migrator");var jdbc=new JdbcTemplate(ds);var tx=new TransactionTemplate(new JdbcTransactionManager(ds));
  if(jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1",Integer.class)!=74)throw new IllegalStateException("Validated native lineage required");
  for(var scope:input.path("scopes")){
   String root=s(scope,"root"),caseId=s(scope,"caseId"),subject=s(scope,"subject");
   if(jdbc.queryForObject("SELECT COUNT(*) FROM internship_cases WHERE id=? AND student_user_id=? AND school_org_id=? AND enterprise_org_id=? AND term_id=?",Integer.class,caseId,subject,s(scope,"school"),s(scope,"enterprise"),s(scope,"term"))!=1)throw new IllegalStateException("Copy scope mismatch");
   if(jdbc.queryForObject("SELECT COUNT(*) FROM internship_weekly_reports WHERE case_id=?",Integer.class,caseId)!=0)throw new IllegalStateException("Never restore over consumed weekly scope");
   tx.executeWithoutResult(status->{
    for(var task:data.path("tasks")){
     String taskId=mapped(root,"task",s(task,"originId")),assignmentId=mapped(root,"assignment",s(task,"assignmentOriginId"));
     if(jdbc.queryForObject("SELECT COUNT(*) FROM internship_tasks WHERE id=?",Integer.class,taskId)!=0)throw new IllegalStateException("Copy already exists: use verification not import again");
     jdbc.update("INSERT INTO internship_tasks(id,group_id,title,description,due_at,priority,late_allowed,version) VALUES (?,?,?,?,?,?,?,?)",taskId,s(scope,"group"),s(task,"title"),s(task,"description"),time(s(task,"dueAt")),s(task,"priority"),task.path("lateAllowed").asBoolean(),task.path("sourceVersion").asLong());
     jdbc.update("INSERT INTO internship_task_assignments(id,task_id,case_id,student_user_id,state,version,current_submission_id) VALUES (?,?,?,?,?,?,NULL)",assignmentId,taskId,caseId,subject,s(task,"assignmentState"),task.path("assignmentVersion").asLong());
     String latest=null;long version=-1;
     for(var sub:data.path("journals"))if(s(sub,"assignmentOriginId").equals(s(task,"assignmentOriginId"))){
      String sid=mapped(root,"submission",s(sub,"originId"));
      jdbc.update("INSERT INTO internship_submissions(id,assignment_id,version_no,url,note,submitted_at,late_flag) VALUES (?,?,?,?,?,?,?)",sid,assignmentId,sub.path("sourceVersion").asLong(),"https://evidence.invalid/redacted/"+s(sub,"originId"),s(sub,"content"),time(s(sub,"submittedAt")),sub.path("late").asBoolean());
      if(sub.path("sourceVersion").asLong()>version){version=sub.path("sourceVersion").asLong();latest=sid;}
     }
     if(latest!=null)jdbc.update("UPDATE internship_task_assignments SET current_submission_id=? WHERE id=?",latest,assignmentId);
    }
   });
   System.out.println("COPY_MASKED_NATIVE_BUSINESS scope="+s(scope,"label")+" tasks="+data.path("tasks").size()+" submissions="+data.path("journals").size()+" weeklyOutputs=0 authCopied=false");
  }
 }
}
