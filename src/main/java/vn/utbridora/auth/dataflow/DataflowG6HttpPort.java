package vn.utbridora.auth.dataflow;

import java.net.*;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Fixed 005/006/008 transport. No browser cookies, redirects, implicit retry or native URL. */
public final class DataflowG6HttpPort {
    public record Response(int status,byte[] bytes){public Response{bytes=bytes.clone();}@Override public byte[] bytes(){return bytes.clone();}}
    private final URI base;private final String token;private final HttpClient client;
    public DataflowG6HttpPort(URI base,String token,HttpClient client){if(!"https".equals(base.getScheme())||base.getHost()==null||base.getUserInfo()!=null||base.getQuery()!=null||base.getFragment()!=null||!Set.of("","/").contains(base.getPath()))throw new IllegalArgumentException("Scoped HTTPS backend required");this.base=base;this.token=token;this.client=client;}
    public Response snapshot(DataflowScopeAdapter.VerifiedScope s,UUID correlation,UUID id)throws Exception{return send(request(s,correlation,"/internal/v1/confirmed-snapshots/"+id).GET().build());}
    public Response reports(DataflowScopeAdapter.VerifiedScope s,UUID correlation,String cursor)throws Exception {
        return reports(s,correlation,cursor,20,"report");
    }
    public Response reports(DataflowScopeAdapter.VerifiedScope s,UUID correlation,String cursor,int limit,String view)throws Exception {
        if(!Set.of("overview","evidence","report","history").contains(view)||limit<1||limit>(Set.of("report","history").contains(view)?20:100)||cursor!=null&&cursor.length()>256)throw failure(400,"SCHEMA_VALIDATION");
        String q="?caseId="+s.caseId()+"&weekStart="+s.weekStart()+"&view="+view+"&limit="+limit+(cursor==null?"":"&cursor="+URLEncoder.encode(cursor,java.nio.charset.StandardCharsets.UTF_8));
        return send(request(s,correlation,"/internal/v1/work-previews"+q).GET().build());
    }
    public Response observe(DataflowScopeAdapter.VerifiedScope s,UUID correlation,byte[] body)throws Exception{return send(request(s,correlation,"/internal/v1/report-observations").header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofByteArray(body)).build());}
    private HttpRequest.Builder request(DataflowScopeAdapter.VerifiedScope s,UUID correlation,String path){return HttpRequest.newBuilder(base.resolve(path)).timeout(Duration.ofSeconds(8)).header("Accept","application/json").header("Authorization","Bearer "+token).header("X-Correlation-Id",correlation.toString()).header("X-Subject-Id",s.subjectId().toString()).header("X-Case-Id",s.caseId().toString()).header("X-Term-Id",s.termId().toString()).header("X-School-Id",s.schoolId().toString()).header("X-Enterprise-Id",s.enterpriseId().toString()).header("X-Context-Observed-At",s.observedAt().toString());}
    private Response send(HttpRequest request)throws Exception {
        if(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())throw failure(503,"DF_NATIVE_TRANSACTION_OPEN");
        var result=client.send(request,HttpResponse.BodyHandlers.ofInputStream());try(var in=result.body()){
            byte[] bytes=in.readNBytes(2097153);if(bytes.length>2097152||!result.headers().firstValue("Content-Type").orElse("").toLowerCase(Locale.ROOT).startsWith("application/json"))throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");
            java.nio.charset.StandardCharsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT).decode(java.nio.ByteBuffer.wrap(bytes));return new Response(result.statusCode(),bytes);
        }
    }
}
