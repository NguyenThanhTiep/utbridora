package vn.utbridora.dataflow.reports;

import jakarta.servlet.http.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.*;
import vn.utbridora.dataflow.ingestion.*;

/** Decorates the two G6 views of existing 005 after the normal service security filter. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name="dataflow.reports.enabled",havingValue="true")
public class ReportSyncReadAdapter implements WebMvcConfigurer {
    private final ReportSyncService service;private final IngestionJson json;
    public ReportSyncReadAdapter(ReportSyncService service,IngestionJson json){this.service=service;this.json=json;}
    @Override public void addInterceptors(InterceptorRegistry registry){registry.addInterceptor(new HandlerInterceptor(){
        @Override public boolean preHandle(HttpServletRequest request,HttpServletResponse response,Object handler)throws Exception {
            if(!request.getMethod().equals("GET")||!request.getRequestURI().equals("/internal/v1/work-previews")||!java.util.Set.of("report","history").contains(String.valueOf(request.getParameter("view"))))return true;
            if(request.getParameterMap().keySet().stream().anyMatch(k->!java.util.Set.of("caseId","weekStart","view","cursor","limit").contains(k))||request.getParameterMap().values().stream().anyMatch(v->v.length!=1))throw IngestionFailure.schema();
            var verified=ReportSyncController.principal(SecurityContextHolder.getContext().getAuthentication());
            var scope=(vn.utbridora.dataflow.security.CurrentServiceGrants.GatewayScope)verified.scope();
            if(!scope.caseId().toString().equalsIgnoreCase(String.valueOf(request.getParameter("caseId")))||!scope.requestedWeek().toString().equals(request.getParameter("weekStart")))throw IngestionFailure.schema();
            int limit=20;if(request.getParameter("limit")!=null){String raw=request.getParameter("limit");if(!raw.matches("[0-9]{1,3}"))throw IngestionFailure.schema();limit=Integer.parseInt(raw);}
            byte[] bytes=json.bytes(service.view(verified,limit,request.getParameter("cursor")));response.setStatus(200);response.setContentType(MediaType.APPLICATION_JSON_VALUE);response.setHeader("Cache-Control","no-store");response.getOutputStream().write(bytes);return false;
        }
    }).addPathPatterns("/internal/v1/work-previews");}
}
