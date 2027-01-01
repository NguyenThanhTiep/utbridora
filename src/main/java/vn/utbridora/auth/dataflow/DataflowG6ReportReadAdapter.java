package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** G6 views of operation 001; normal G5 overview is served through its authorized read-only seam. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name={"app.dataflow.g6.enabled","app.dataflow.g5.enabled"},havingValue="true")
public class DataflowG6ReportReadAdapter implements WebMvcConfigurer {
    private final DataflowG4NativeBoundary reads;
    private final DataflowG6HttpPort port;
    public DataflowG6ReportReadAdapter(DataflowG4NativeBoundary reads,DataflowG6HttpPort port){this.reads=reads;this.port=port;}
    @Override public void addInterceptors(InterceptorRegistry registry){registry.addInterceptor(new HandlerInterceptor(){
        @Override public boolean preHandle(HttpServletRequest request,HttpServletResponse response,Object handler)throws Exception {
            if(!request.getMethod().equals("GET")||!request.getRequestURI().equals("/api/v1/dataflow/work-preview"))return true;
            String view=request.getParameter("view")==null?"overview":request.getParameter("view");
            if(!Set.of("overview","evidence","report","history").contains(view))throw failure(400,"SCHEMA_VALIDATION");
            if(request.getParameterMap().keySet().stream().anyMatch(k->!Set.of("caseId","weekStart","view","cursor","limit").contains(k))||request.getParameterMap().values().stream().anyMatch(v->v.length!=1))throw failure(400,"SCHEMA_VALIDATION");
            var selected=DataflowG5GatewayController.scope(request.getParameter("caseId"),request.getParameter("weekStart"));
            boolean reports=Set.of("report","history").contains(view);
            String raw=request.getParameter("limit"),cursor=request.getParameter("cursor");int limit=reports?20:50;
            if(raw!=null){if(!raw.matches("[0-9]{1,3}"))throw failure(400,"SCHEMA_VALIDATION");limit=Integer.parseInt(raw);}
            if(limit<1||limit>(reports?20:100)||cursor!=null&&cursor.length()>256)throw failure(400,"SCHEMA_VALIDATION");
            final int pageSize=limit;
            var result=DataflowG6ReadCoordinator.read(()->reads.read(request,selected,c->{try{return port.reports(c.scope(),UUID.randomUUID(),cursor,pageSize,view);}catch(RuntimeException e){throw e;}catch(Exception unavailable){if(unavailable instanceof InterruptedException)Thread.currentThread().interrupt();throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");}}));
            response.setStatus(result.status());response.setContentType(MediaType.APPLICATION_JSON_VALUE);response.setHeader("Cache-Control","no-store");response.getOutputStream().write(result.bytes());return false;
        }
    }).addPathPatterns("/api/v1/dataflow/work-preview");}
}
