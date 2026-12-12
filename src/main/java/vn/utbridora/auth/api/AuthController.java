package vn.utbridora.auth.api;

import java.util.*;
import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.authentication.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.core.context.*;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.*;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.EffectivePermissionService;
import vn.utbridora.auth.core.AccountService;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.*;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.tokens.AccountTokenService;
import vn.utbridora.auth.api.ApiDtos.*;

@RestController @RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthenticationManager authManager; private final SecurityContextRepository contexts;
    private final CsrfTokenRepository csrfTokens; private final AccountService accounts;
    private final UserRepository users; private final MembershipRepository memberships;
    private final AccountTokenService tokens; private final AuditService audit;
    private final EffectivePermissionService effectivePermissions;
    private final SessionAuthenticationStrategy sessionStrategy;
    public AuthController(AuthenticationManager authManager,SecurityContextRepository contexts,
            CsrfTokenRepository csrfTokens,AccountService accounts,UserRepository users,
            MembershipRepository memberships,AccountTokenService tokens,AuditService audit,
            EffectivePermissionService effectivePermissions, SessionAuthenticationStrategy sessionStrategy) {
        this.authManager=authManager;this.contexts=contexts;this.csrfTokens=csrfTokens;
        this.accounts=accounts;this.users=users;this.memberships=memberships;
        this.tokens=tokens;this.audit=audit;this.effectivePermissions=effectivePermissions;
        this.sessionStrategy=sessionStrategy;
    }
    @GetMapping("/csrf")
    public Map<String,String> csrf(HttpServletRequest request) {
        CsrfToken token=(CsrfToken)request.getAttribute("_csrf");
        if(token==null) throw new IllegalStateException("CSRF filter is not configured");
        return Map.of("headerName",token.getHeaderName(),"token",token.getToken());
    }
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody Login body,HttpServletRequest request,HttpServletResponse response) {
        try {
            if(body.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length>72)
                throw new BadCredentialsException("Invalid credentials");
            Authentication authentication=authManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(body.email().trim().toLowerCase(Locale.ROOT),body.password()));
            AppPrincipal principal=(AppPrincipal)authentication.getPrincipal();
            long nextVersion=accounts.successfulLogin(principal);
            AppPrincipal rotatedPrincipal=new AppPrincipal(principal.userId(),principal.getUsername(),null,nextVersion,
                new ArrayList<>(principal.getAuthorities()));
            Authentication rotatedAuth=UsernamePasswordAuthenticationToken.authenticated(rotatedPrincipal,null,rotatedPrincipal.getAuthorities());
            sessionStrategy.onAuthentication(rotatedAuth,request,response);
            SecurityContext context=SecurityContextHolder.createEmptyContext();context.setAuthentication(rotatedAuth);
            SecurityContextHolder.setContext(context);
            contexts.saveContext(context,request,response); // mandatory for manually-authenticated requests
            vn.utbridora.auth.security.SessionActivity.mark(request.getSession(),java.time.Instant.now());
            return ResponseEntity.ok(meView(rotatedPrincipal.userId()));
        } catch(AuthenticationException error) {
            accounts.failedLogin(body.email());
            audit.write(null,"LOGIN","user",null,"FAILURE");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error","INVALID_CREDENTIALS","message","Invalid credentials or account unavailable"));
        }
    }
    @PostMapping("/logout")
    public ResponseEntity<?> logout(Authentication auth,HttpServletRequest request,HttpServletResponse response) {
        if(auth!=null && auth.getPrincipal() instanceof AppPrincipal p)
            audit.write(p.userId(),"LOGOUT","user",p.userId(),"SUCCESS");
        new SecurityContextLogoutHandler().logout(request,response,auth);
        // Spring Session expires its configured cookie with the same path/security attributes.
        return ResponseEntity.ok(new Message("Logged out"));
    }
    @GetMapping("/me")
    public Me me(Authentication auth){ return meView(principal(auth).userId()); }
    @RequestMapping(value="/activity",method={RequestMethod.GET,RequestMethod.POST})
    public Map<String,Object> activity(Authentication auth,HttpServletRequest request) {
        principal(auth);
        HttpSession session=request.getSession(false);
        if(session==null)throw new org.springframework.security.authentication.CredentialsExpiredException("Session expired");
        var now=java.time.Instant.now();
        if("POST".equals(request.getMethod()))vn.utbridora.auth.security.SessionActivity.mark(session,now);
        return Map.of("idleTimeoutSeconds",session.getMaxInactiveInterval(),"lastActivityAt",
            java.time.Instant.ofEpochMilli(vn.utbridora.auth.security.SessionActivity.last(session,now)).toString());
    }
    @GetMapping("/me/permissions")
    public List<EffectivePermissionService.PermissionGrant> permissions(Authentication auth){
        return effectivePermissions.forUser(principal(auth).userId());
    }
    @PostMapping("/password/change")
    public Message changePassword(Authentication auth,@Valid @RequestBody ChangePassword body,HttpServletRequest request) {
        AppPrincipal p=principal(auth);
        tokens.changePassword(p.userId(),p.securityVersion(),body.currentPassword(),body.newPassword(),body.emailToken());
        HttpSession session=request.getSession(false);if(session!=null)session.invalidate();
        SecurityContextHolder.clearContext();
        return new Message("Password changed; please sign in again");
    }
    @PostMapping("/password/change/request")
    public Message requestPasswordChange(Authentication auth,@Valid @RequestBody PasswordChangeRequest body) {
        AppPrincipal p=principal(auth);
        try {tokens.requestPasswordChange(p.userId(),p.securityVersion(),body.currentPassword());}
        catch(org.springframework.mail.MailException deliveryFailure) {
            throw vn.utbridora.auth.operations.WorkflowValues.failure(503,"MAIL_DELIVERY_UNAVAILABLE");
        }
        return new Message("Check your email to confirm and set your new password");
    }
    @PostMapping("/password/forgot")
    public Message forgot(@Valid @RequestBody ForgotPassword body) {
        try { tokens.forgotPassword(body.email()); }
        catch(org.springframework.mail.MailException deliveryFailure) {
            // Preserve the same response for unknown accounts and SMTP failure. Never log mail content.
            org.slf4j.LoggerFactory.getLogger(AuthController.class).warn("Password recovery mail delivery failed");
        }
        return new Message("If the address exists, a reset email will be sent");
    }
    @PostMapping("/password/reset")
    public Message reset(@Valid @RequestBody ResetPassword body) {
        tokens.resetPassword(body.token(),body.newPassword());
        return new Message("Password reset completed; sign in again");
    }
    @PostMapping("/invitations/accept")
    public Message accept(@RequestBody String raw,@RequestHeader(value="X-UTB-Contract-Version",required=false) String contract,
        @RequestHeader(value="Idempotency-Key",required=false) String key) {
        if("1.1".equals(contract)) {
            tools.jackson.databind.JsonNode tree;
            try {tree=vn.utbridora.auth.operations.WorkflowValues.JSON.readTree(raw);}
            catch(tools.jackson.core.JacksonException invalid) {throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");}
            if(!tree.isObject() || tree.properties().stream().anyMatch(e->!java.util.Set.of("token","newPassword","displayName").contains(e.getKey()))
                || !tree.hasNonNull("token") || !tree.get("token").isString() || tree.get("token").asString().isBlank() || tree.get("token").asString().length()>128
                || !tree.hasNonNull("newPassword") || !tree.get("newPassword").isString() || tree.get("newPassword").asString().length()>1000
                || tree.has("displayName") && (!tree.get("displayName").isString() || tree.get("displayName").asString().isBlank() || tree.get("displayName").asString().codePointCount(0,tree.get("displayName").asString().length())>150)) throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");
            tokens.acceptInvitationV11(tree.get("token").asString(),tree.has("displayName")?tree.get("displayName").asString():null,tree.get("newPassword").asString(),key);
        } else {
            if(contract!=null && !contract.equals("1.0")) throw vn.utbridora.auth.operations.WorkflowValues.failure(400,"SCHEMA_VALIDATION");
            AcceptInvitation body;
            try {body=vn.utbridora.auth.operations.WorkflowValues.body(raw,AcceptInvitation.class);}
            catch(vn.utbridora.auth.operations.OperationFailure invalid) {throw new IllegalArgumentException("Please check request fields");}
            if(body.token().isBlank() || body.token().length()>128 || body.displayName().isBlank() || body.displayName().length()>150 || body.password().isBlank() || body.password().length()>1000) throw new IllegalArgumentException("Please check request fields");
            tokens.acceptInvitation(body.token(),body.displayName(),body.password());
        }
        return new Message("Account activated; please sign in");
    }
    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public org.springframework.http.ResponseEntity<?> malformedBody(jakarta.servlet.http.HttpServletRequest request) {
        if(request.getRequestURI().endsWith("/auth/invitations/accept") && "1.1".equals(request.getHeader("X-UTB-Contract-Version"))) {
            String id=request.getAttribute("bridora.request_id") instanceof String value?value:java.util.UUID.randomUUID().toString();
            return org.springframework.http.ResponseEntity.badRequest().body(new vn.utbridora.auth.operations.OperationErrors.Error("SCHEMA_VALIDATION","SCHEMA_VALIDATION","Vui lòng kiểm tra các trường yêu cầu.",id,java.util.List.of(),null));
        }
        return org.springframework.http.ResponseEntity.badRequest().body(java.util.Map.of("error","INVALID_REQUEST","message","Please check request fields"));
    }
    private AppPrincipal principal(Authentication auth) {
        if(auth==null || !(auth.getPrincipal() instanceof AppPrincipal p)) throw new IllegalStateException("Authentication required");
        return p;
    }
    private Me meView(String id) {
        UserAccount user=users.findById(id).orElseThrow();
        List<MembershipView> ms=memberships.findByUserIdAndActiveTrue(id).stream()
            .map(m->new MembershipView(m.role,m.organizationId)).toList();
        return new Me(user.id,user.email,user.displayName,ms);
    }
}
