package vn.utbridora.auth.screening;
@org.springframework.stereotype.Component
public class ScreeningNoStoreFilter extends org.springframework.web.filter.OncePerRequestFilter {
    protected void doFilterInternal(jakarta.servlet.http.HttpServletRequest request,jakarta.servlet.http.HttpServletResponse response,jakarta.servlet.FilterChain chain)throws jakarta.servlet.ServletException,java.io.IOException{if(request.getServletPath().startsWith("/api/v1/screening/")){response.setHeader("Cache-Control","no-store");response.setHeader("Pragma","no-cache");}chain.doFilter(request,response);}
}
