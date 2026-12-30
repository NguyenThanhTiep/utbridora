package vn.utbridora.dataflow.security;

import org.springframework.mock.web.*;import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.json.JsonMapper;
import java.time.Clock;import java.util.UUID;import java.util.concurrent.atomic.AtomicReference;import java.util.function.Function;

/** Actual production credential/filter classes with mock servlet transport; no controller or PREVIEW endpoint. */
public final class G4ServiceBoundaryHarness {
    public record Outcome<T>(int filterStatus,T result,String errorBody){}
    public static <T>Outcome<T> gateway(ServiceSecurityProperties properties,CurrentServiceGrants grants,Clock clock,JsonMapper json,String token,CurrentServiceGrants.GatewayScope scope,Function<CurrentServiceGrants.VerifiedRequest,T> read)throws Exception{
        var request=new MockHttpServletRequest("GET","/internal/v1/work-previews");request.setSecure(true);request.addHeader("Authorization","Bearer "+token);request.addHeader("X-Correlation-Id",UUID.randomUUID().toString());request.addHeader("X-Subject-Id",scope.subjectId().toString());request.addHeader("X-Case-Id",scope.caseId().toString());request.addHeader("X-Term-Id",scope.termId().toString());request.addHeader("X-School-Id",scope.schoolId().toString());request.addHeader("X-Enterprise-Id",scope.enterpriseId().toString());request.addHeader("X-Context-Observed-At",scope.observedAt().toString());request.addParameter("caseId",scope.caseId().toString());request.addParameter("weekStart",scope.requestedWeek().toString());var response=new MockHttpServletResponse();var result=new AtomicReference<T>();
        new ServiceRequestFilter(new ServiceCredentialAuthentication(properties,clock),grants,properties,clock,json).doFilter(request,response,(req,res)->{var authentication=SecurityContextHolder.getContext().getAuthentication();if(authentication==null||!(authentication.getPrincipal() instanceof CurrentServiceGrants.VerifiedRequest verified))throw new AssertionError("Real service authentication missing");result.set(read.apply(verified));});return new Outcome<>(response.getStatus(),result.get(),response.getContentAsString());
    }
}
