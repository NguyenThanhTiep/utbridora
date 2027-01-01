package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** The existing native session/CSRF chain owns these two baseline browser operations. */
@RestController
@ConditionalOnProperty(name="app.dataflow.g6.enabled",havingValue="true")
public final class DataflowG6GatewayController {
    private static final Set<String> HANDOFF=Set.of("caseId","weekStart","commandId","snapshotId","snapshotVersion","action","targetReportId","expectedReportVersion");
    private static final Set<String> REFRESH=Set.of("caseId","weekStart","refreshId","commandId","reportId","revisionNo","beforeRevisionNo");
    private final DataflowG6GatewayService service;
    private final JsonMapper json=JsonMapper.builder(JsonFactory.builder().enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build()).enable(tools.jackson.databind.DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    public DataflowG6GatewayController(DataflowG6GatewayService service){this.service=service;}
    @PostMapping(value="/api/v1/dataflow/handoffs",consumes=MediaType.APPLICATION_JSON_VALUE,produces=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> handoff(HttpServletRequest request,Authentication actor)throws java.io.IOException {
        var b=body(request,HANDOFF);Handoff h;
        try{h=new Handoff(id(b,"caseId",false),LocalDate.parse(text(b,"weekStart")),id(b,"commandId",false),id(b,"snapshotId",false),version(b,"snapshotVersion",false),text(b,"action"),id(b,"targetReportId",true),version(b,"expectedReportVersion",true));}
        catch(RuntimeException invalid){throw failure(400,"SCHEMA_VALIDATION");}
        String key=request.getHeader("Idempotency-Key");if(key==null||Collections.list(request.getHeaders("Idempotency-Key")).size()!=1||!h.commandId().equals(uuid(key)))throw failure(400,"SCHEMA_VALIDATION");
        return response(service.handoff(request,actor,h));
    }
    @PostMapping(value="/api/v1/dataflow/refresh",consumes=MediaType.APPLICATION_JSON_VALUE,produces=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> refresh(HttpServletRequest request,Authentication actor)throws java.io.IOException {
        var b=body(request,REFRESH);DataflowG6GatewayService.Refresh refresh;
        try{refresh=new DataflowG6GatewayService.Refresh(id(b,"caseId",false),LocalDate.parse(text(b,"weekStart")),id(b,"refreshId",true),id(b,"commandId",true),id(b,"reportId",true),integer(b,"revisionNo"),integer(b,"beforeRevisionNo"));}
        catch(RuntimeException invalid){throw failure(400,"SCHEMA_VALIDATION");}
        return response(service.refresh(request,actor,refresh));
    }
    private JsonNode body(HttpServletRequest request,Set<String> allowed)throws java.io.IOException {
        if(!request.getParameterMap().isEmpty())throw failure(400,"SCHEMA_VALIDATION");byte[] bytes=request.getInputStream().readNBytes(2097153);if(bytes.length>2097152)throw failure(400,"SCHEMA_VALIDATION");
        try{String text=java.nio.charset.StandardCharsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT).decode(java.nio.ByteBuffer.wrap(bytes)).toString();JsonNode b=json.readTree(text);if(!b.isObject()||b.propertyNames().stream().anyMatch(k->!allowed.contains(k)))throw failure(400,"SCHEMA_VALIDATION");return b;}
        catch(RuntimeException|java.nio.charset.CharacterCodingException invalid){throw failure(400,"SCHEMA_VALIDATION");}
    }
    private ResponseEntity<byte[]> response(DataflowG6GatewayService.Result r){return ResponseEntity.status(r.status()).header("Cache-Control","no-store").contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsBytes(r.body()));}
    private static String text(JsonNode b,String key){if(!b.path(key).isString())throw failure(400,"SCHEMA_VALIDATION");return b.path(key).asString();}
    private static UUID id(JsonNode b,String key,boolean optional){return optional&&(b.path(key).isNull()||b.path(key).isMissingNode())?null:uuid(text(b,key));}
    private static UUID uuid(String value){try{UUID id=UUID.fromString(value);if(value.length()!=36||!id.toString().equalsIgnoreCase(value))throw failure(400,"SCHEMA_VALIDATION");return id;}catch(IllegalArgumentException invalid){throw failure(400,"SCHEMA_VALIDATION");}}
    private static Long version(JsonNode b,String key,boolean optional){JsonNode n=b.path(key);if(optional&&(n.isNull()||n.isMissingNode()))return null;if(!n.isIntegralNumber()||!n.toString().matches("[1-9][0-9]{0,15}")||n.asLong()>9007199254740991L)throw failure(400,"SCHEMA_VALIDATION");return n.asLong();}
    private static Integer integer(JsonNode b,String key){Long value=version(b,key,true);if(value!=null&&value>Integer.MAX_VALUE)throw failure(400,"SCHEMA_VALIDATION");return value==null?null:value.intValue();}
}
