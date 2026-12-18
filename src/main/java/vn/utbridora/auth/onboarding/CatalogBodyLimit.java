package vn.utbridora.auth.onboarding;
import java.io.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
/** The catalog alone has a 2MiB transport allowance, including chunked requests. */
@Component @Order(Ordered.HIGHEST_PRECEDENCE+20)
public class CatalogBodyLimit extends OncePerRequestFilter {
    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain)throws IOException,ServletException{
        if(!request.getMethod().equals("PUT")||!request.getServletPath().matches("/api/v1/school/terms/[0-9a-f-]{36}/academic-catalog")){chain.doFilter(request,response);return;}
        int limit=2097152;byte[] bytes=request.getContentLengthLong()>limit?null:request.getInputStream().readNBytes(limit+1);
        if(bytes==null||bytes.length>limit){String id=request.getAttribute("bridora.request_id") instanceof String value?value:java.util.UUID.randomUUID().toString();response.setStatus(413);response.setContentType("application/json");response.setCharacterEncoding("UTF-8");response.setHeader("X-Request-ID",id);response.getWriter().write(OrganizationJson.encode(new vn.utbridora.auth.operations.OperationErrors.Error("REQUEST_TOO_LARGE","REQUEST_TOO_LARGE","Academic catalog exceeds 2 MiB.",id,java.util.List.of(),null)));return;}
        chain.doFilter(new HttpServletRequestWrapper(request){
            @Override public ServletInputStream getInputStream(){var input=new ByteArrayInputStream(bytes);return new ServletInputStream(){public int read(){return input.read();}public boolean isFinished(){return input.available()==0;}public boolean isReady(){return true;}public void setReadListener(ReadListener listener){throw new UnsupportedOperationException();}};}
            @Override public BufferedReader getReader(){return new BufferedReader(new InputStreamReader(getInputStream(),java.nio.charset.StandardCharsets.UTF_8));}
        },response);
    }
}
