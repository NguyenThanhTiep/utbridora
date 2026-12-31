package vn.utbridora.auth.dataflow;
import java.net.*;import java.net.http.*;import java.time.*;import java.nio.charset.StandardCharsets;import java.util.*;
/** HTTPS only. Retry ownership is in gateway controller; this transport never retries. */
public final class DataflowG5HttpPort {
 public record Result(int status,byte[] bytes){public Result{bytes=bytes.clone();}@Override public byte[] bytes(){return bytes.clone();}}
 private final URI base;private final String token;private final HttpClient client;
 public DataflowG5HttpPort(URI base,String token,HttpClient client){if(!"https".equals(base.getScheme())||base.getUserInfo()!=null)throw new IllegalArgumentException("G5 service requires HTTPS");this.base=base;this.token=token;this.client=client;}
 public Result confirm(DataflowG5GatewayBoundary.Context c,byte[] body,UUID key)throws java.io.IOException,InterruptedException{var b=request(c,"/internal/v1/confirmations").header("Content-Type","application/json");if(key!=null)b.header("Idempotency-Key",key.toString());return send(b.POST(HttpRequest.BodyPublishers.ofByteArray(body)).build());}
 public Result snapshot(DataflowG5GatewayBoundary.Context c,UUID id)throws java.io.IOException,InterruptedException{return send(request(c,"/internal/v1/confirmed-snapshots/"+id).GET().build());}
 public Result preview(DataflowG4NativeBoundary.Context c,String view,String cursor,int limit)throws java.io.IOException,InterruptedException{
  var scope=c.scope();String query="?caseId="+scope.caseId()+"&weekStart="+scope.weekStart()+"&view="+view+"&limit="+limit+(cursor==null?"":"&cursor="+URLEncoder.encode(cursor,StandardCharsets.UTF_8));
  return send(request(new DataflowG5GatewayBoundary.Context(c.root(),scope,"WORK_PREVIEW",UUID.randomUUID()),"/internal/v1/work-previews"+query).GET().build());
 }
 private HttpRequest.Builder request(DataflowG5GatewayBoundary.Context c,String path){var s=c.scope();return HttpRequest.newBuilder(base.resolve(path)).timeout(Duration.ofSeconds(8)).header("Accept","application/json").header("Authorization","Bearer "+token).header("X-Correlation-Id",c.correlationId().toString()).header("X-Subject-Id",s.subjectId().toString()).header("X-Case-Id",s.caseId().toString()).header("X-Term-Id",s.termId().toString()).header("X-School-Id",s.schoolId().toString()).header("X-Enterprise-Id",s.enterpriseId().toString()).header("X-Context-Observed-At",s.observedAt().toString());}
 private Result send(HttpRequest r)throws java.io.IOException,InterruptedException{var response=client.send(r,HttpResponse.BodyHandlers.ofInputStream());try(var body=response.body()){byte[] bytes=body.readNBytes(2097153);if(bytes.length>2097152||!response.headers().firstValue("Content-Type").orElse("").toLowerCase(Locale.ROOT).startsWith("application/json"))throw new java.io.IOException("Invalid G5 service response");return new Result(response.statusCode(),bytes);}}
}
