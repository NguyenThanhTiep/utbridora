package dev.g7;
import java.util.*;import java.nio.file.*;import org.springframework.boot.SpringApplication;import org.springframework.jdbc.core.JdbcTemplate;import tools.jackson.databind.json.JsonMapper;import vn.utbridora.auth.files.FileScanWorker;
/** Opt-in bounded DEV runner. Canonical durable claim, real scanner and audit; no scheduled jobs. */
public final class G7NativeScanOnce {
 public static void main(String[] args)throws Exception {
  if(args.length<1||args.length>2)throw new IllegalArgumentException("Expected proof input");
  var json=JsonMapper.builder().build();var input=json.readTree(Files.readAllBytes(Path.of(args[0])));
  if(!input.path("runId").asString().equals(System.getenv("G7_RUN_ID")))throw new IllegalStateException("Wrong run");
  OwnedDataSource.configureTls("native");var check=new JdbcTemplate(new OwnedDataSource("native","app"));
  if(!input.path("serverUuid").asString().equals(check.queryForObject("SELECT @@server_uuid",String.class)))throw new IllegalStateException("Wrong UUID");
  boolean recovery=args.length==2&&args[1].equals("recover-existing");var expected=new TreeSet<String>();for(var id:input.path("fileIds"))expected.add(id.asString());if(expected.size()!=2)throw new IllegalStateException("Expected exactly two new files");
  var pending=new TreeSet<>(check.queryForList("SELECT id FROM files WHERE scan_status='PENDING' AND deleted_at IS NULL",String.class));if(recovery?!expected.containsAll(pending):!pending.equals(expected)){System.out.println("G7_SCAN_PREFLIGHT "+json.writeValueAsString(Map.of("expected",expected,"pending",pending,"files",check.queryForList("SELECT id,scan_status,scanner_reason_code,scan_attempt FROM files ORDER BY id"))));throw new IllegalStateException("Unexpected pending work");}
  var app=new SpringApplication(G7NativeMain.class);app.setDefaultProperties(Map.of("spring.config.location","file:/run/g7/native/application.properties"));
  try(var context=app.run("--server.port=0")) {
   if(context.containsBean("org.springframework.context.annotation.internalScheduledAnnotationProcessor"))throw new IllegalStateException("Scheduling not isolated");
   var worker=context.getBean(FileScanWorker.class);int attempts=0;for(int i=0;i<(recovery?pending.size():2);i++)if(worker.runOne())attempts++;
   var rows=check.queryForList("SELECT id,scan_status,scanner_reason_code,scan_attempt,scan_lease_id FROM files WHERE id IN (?,?) ORDER BY id",expected.first(),expected.last());
   if(!recovery&&(attempts!=2||rows.size()!=2||rows.stream().anyMatch(x->!"CLEAN".equals(x.get("scan_status"))||x.get("scan_lease_id")!=null)))throw new IllegalStateException("Real scan incomplete");
   System.out.println("G7_BOUNDED_SCAN_RESULT "+json.writeValueAsString(Map.of("attempts",attempts,"files",rows,"canonicalWorker",true,"schedulingProcessor","ABSENT","fakeClean",false,"recoveryOnlyNotCleanPass",recovery)));
  }
 }
}
