package vn.utbridora.auth.freelance;
import java.io.IOException;import jakarta.servlet.*;import jakarta.servlet.http.*;import org.springframework.stereotype.Component;import org.springframework.web.filter.OncePerRequestFilter;
@Component public class FreelanceNoStoreFilter extends OncePerRequestFilter {
 protected void doFilterInternal(HttpServletRequest r,HttpServletResponse s,FilterChain c)throws ServletException,IOException{if(r.getRequestURI().startsWith("/api/v1/freelance/")){s.setHeader("Cache-Control","no-store");s.setHeader("Pragma","no-cache");}c.doFilter(r,s);}
}
