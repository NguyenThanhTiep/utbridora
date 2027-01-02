package dev.g7;
import java.nio.file.*;import java.util.*;import tools.jackson.databind.json.JsonMapper;
/** Observer-only scoped export from this new masked Native copy; not a production connector. */
public final class G7NativeCopyExport {
 public static void main(String[] args)throws Exception{
  OwnedDataSource.configureTls("native");var json=JsonMapper.builder().build();var plan=json.readTree(Files.readAllBytes(Path.of("/g7-copy-scope/fixture-intent.json")));var out=new ArrayList<Map<String,Object>>();
  if(!plan.path("runId").asString().equals(System.getenv("G7_RUN_ID")))throw new IllegalStateException("Copy export scope mismatch");
  try(var c=new OwnedDataSource("native","observer").getConnection()){
   c.setReadOnly(true);c.setTransactionIsolation(java.sql.Connection.TRANSACTION_REPEATABLE_READ);c.setAutoCommit(false);
   for(var scope:plan.path("scopes")){
    var row=new LinkedHashMap<String,Object>();row.put("scopeLabel",scope.path("label").asString());row.put("root",scope.path("root").asString());row.put("caseId",scope.path("caseId").asString());
    for(var q:Map.of("tasks","SELECT t.id,t.title,t.description,t.due_at,t.priority,t.late_allowed,t.version AS task_version,a.id AS assignment_id,a.state,a.version AS assignment_version,a.current_submission_id FROM internship_tasks t JOIN internship_task_assignments a ON a.task_id=t.id WHERE a.case_id=? AND a.student_user_id=? ORDER BY t.title,t.id", "journals","SELECT s.id,s.assignment_id,s.version_no,s.note,s.submitted_at,s.late_flag FROM internship_submissions s JOIN internship_task_assignments a ON a.id=s.assignment_id WHERE a.case_id=? AND a.student_user_id=? ORDER BY s.submitted_at,s.id").entrySet()){
     var rows=new ArrayList<Map<String,Object>>();try(var st=c.prepareStatement(q.getValue())){st.setString(1,scope.path("caseId").asString());st.setString(2,scope.path("subject").asString());try(var rs=st.executeQuery()){var m=rs.getMetaData();while(rs.next()){var x=new LinkedHashMap<String,Object>();for(int i=1;i<=m.getColumnCount();i++)x.put(m.getColumnLabel(i),rs.getString(i));rows.add(x);}}}row.put(q.getKey(),rows);
    }out.add(row);
   }c.commit();
  }System.out.println(json.writeValueAsString(Map.of("classification","COPIED_MASKED_NATIVE_DATA","source","NEW_OWNED_NATIVE_DB_OBSERVER_REPEATABLE_READ","scopes",out)));
 }
}
