package vn.utbridora.auth.onboarding;

import java.io.IOException;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Includes authentication/CSRF/error responses as well as private application data. */
@Component @Order(Ordered.HIGHEST_PRECEDENCE+10)
public class OrganizationNoStoreFilter extends OncePerRequestFilter {
    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws IOException,ServletException {
        String path=request.getServletPath();
        if(path.startsWith("/api/v1/onboarding/") || path.startsWith("/api/v1/organization-") || path.startsWith("/api/v1/organizations/") || path.startsWith("/api/v1/admin/") || path.startsWith("/api/v1/school/terms") || path.startsWith("/api/v1/partner") || path.startsWith("/api/v1/files") || path.startsWith("/api/v1/connections") || path.startsWith("/api/v1/review-cases") || path.startsWith("/api/v1/network-notifications")) {
            response.setHeader("Cache-Control","private, no-store");response.setHeader("X-Content-Type-Options","nosniff");
            response.setHeader("Vary","Cookie, X-Organization-Id");
        }
        chain.doFilter(request,response);
    }
}
