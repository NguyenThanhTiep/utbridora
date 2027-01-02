package vn.utbridora.auth.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.*;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.authentication.session.*;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import vn.utbridora.auth.user.UserRepository;
import vn.utbridora.auth.audit.AuditService;

@Configuration @EnableMethodSecurity
public class SecurityConfig {
    @Bean PasswordEncoder passwordEncoder(){ return new BCryptPasswordEncoder(12); }
    @Bean AuthenticationManager authenticationManager(UserDetailsService userDetails,PasswordEncoder encoder) {
        DaoAuthenticationProvider provider=new DaoAuthenticationProvider(userDetails);
        provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }
    @Bean SecurityContextRepository securityContextRepository(){ return new HttpSessionSecurityContextRepository(); }
    @Bean CsrfTokenRepository csrfTokenRepository(){ return new HttpSessionCsrfTokenRepository(); }
    @Bean SessionAuthenticationStrategy sessionAuthenticationStrategy(CsrfTokenRepository csrfTokens) {
        return new CompositeSessionAuthenticationStrategy(java.util.List.of(
            new ChangeSessionIdAuthenticationStrategy(), new CsrfAuthenticationStrategy(csrfTokens)));
    }
    @Bean SecurityFilterChain filterChain(HttpSecurity http, UserRepository users,
            SecurityContextRepository contexts, CsrfTokenRepository csrfRepository, AuditService audit,vn.utbridora.auth.authorization.EmergencyAuthority restrictions) throws Exception {
        http
           .csrf(csrf->csrf.csrfTokenRepository(csrfRepository).ignoringRequestMatchers("/api/v1/integrations/livekit/webhooks"))
           .securityContext(ctx->ctx.securityContextRepository(contexts))
           .requestCache(cache->cache.disable())
           .formLogin(form->form.disable())
           .httpBasic(basic->basic.disable())
           .logout(logout->logout.disable())
           .authorizeHttpRequests(auth->auth
               .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
               .requestMatchers(HttpMethod.GET,"/api/v1/auth/csrf").permitAll()
               .requestMatchers(HttpMethod.GET,"/api/v1/auth/me/navigation-school-scopes").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/public-assistant/chat","/api/v1/public-assistant/feedback").permitAll()
               .requestMatchers(HttpMethod.POST,"/api/v1/assistant/chat","/api/v1/assistant/feedback").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/community-reviews").permitAll()
               .requestMatchers(HttpMethod.GET,"/api/v1/public-articles","/api/v1/public-articles/*","/api/v1/public-articles/covers/*").permitAll()
               .requestMatchers("/api/v1/community-reviews/mine").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/integrations/livekit/webhooks").permitAll()
                .requestMatchers("/api/v1/collaboration/**","/api/v1/notifications/**","/api/v1/notification-center/**","/api/v1/realtime/events","/api/v1/meetings/**","/api/v1/screening/**").authenticated()
               .requestMatchers(HttpMethod.GET,"/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness").permitAll()
               // Only exposed by compose.monitoring.yaml; nginx proxies /api only and the backend publishes no port, so just Prometheus reaches it.
               .requestMatchers(HttpMethod.GET,"/actuator/prometheus").permitAll()
               .requestMatchers(HttpMethod.POST,"/api/v1/auth/login","/api/v1/auth/password/forgot",
                       "/api/v1/auth/password/reset","/api/v1/auth/invitations/accept").permitAll()
               .requestMatchers(HttpMethod.POST,"/api/v1/onboarding/registrations","/api/v1/onboarding/email-verifications/resend","/api/v1/onboarding/email-verifications/accept").permitAll()
               .requestMatchers(HttpMethod.POST,"/api/v1/organization-member-invitations/*/accept","/api/v1/organization-member-invitations/*/decline").permitAll()
               .requestMatchers("/api/v1/organization-mandates","/api/v1/organization-nominations/me","/api/v1/organization-member-invitations/me","/api/v1/organizations/*/members","/api/v1/organizations/*/members/*/revoke","/api/v1/organizations/*/member-invitations","/api/v1/organizations/*/member-invitations/*/resend","/api/v1/organizations/*/member-invitations/*/revoke","/api/v1/school/terms","/api/v1/school/terms/*/activate","/api/v1/school/terms/*/close","/api/v1/school/terms/*/academic-catalog","/api/v1/school/terms/*/root-delegations").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/school/terms/*").authenticated()
               .requestMatchers("/api/v1/onboarding/**","/api/v1/organization-applications","/api/v1/organization-applications/**").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/taxonomy/**").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/taxonomy/categories","/api/v1/taxonomy/skills","/api/v1/taxonomy/skills/resolve","/api/v1/taxonomy/skills/*/aliases").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/taxonomy/categories/*","/api/v1/taxonomy/skills/*").authenticated()
               .requestMatchers(HttpMethod.DELETE,"/api/v1/taxonomy/skills/*/aliases/*").authenticated()
               .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
               .requestMatchers("/api/v1/connections","/api/v1/connections/**","/api/v1/organization-relations/**","/api/v1/review-cases","/api/v1/review-cases/**","/api/v1/network-notifications","/api/v1/network-notifications/**","/api/v1/partner-discovery/**","/api/v1/partner-directory/**","/api/v1/partner-media/**","/api/v1/partners/**","/api/v1/partner-references","/api/v1/organizations/*/partner-profile","/api/v1/organizations/*/partner-profile/**","/api/v1/organizations/*/partner-publication-invitations","/api/v1/organizations/*/partner-publication-invitations/**").authenticated()
               .requestMatchers("/api/v1/auth/**", "/api/v1/demo/**").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/files").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/files/*/metadata","/api/v1/files/*/content").authenticated()
               .requestMatchers(HttpMethod.HEAD,"/api/v1/files/*/metadata","/api/v1/files/*/content").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/cooperation/organizations").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/terms","/api/v1/terms/*").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/permission-management/overview","/api/v1/permission-management/grants","/api/v1/permission-management/history","/api/v1/permission-management/help").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/t3/**").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/t3/**").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/t3/evaluations/*").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/t3/cases/*/hiring-interest").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/t3/school/issues/*").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/t3/schools/*/terms/*/result-visibility","/api/v1/t3/organizations/*/grade-visibility").authenticated()
               // T2-01 own student profile (BC11); the VERIFIED school scope is checked in StudentProfileService.
               .requestMatchers(HttpMethod.GET,"/api/v1/students/me/profile","/api/v1/students/me/profile/academic-identity","/api/v1/students/me/catalogs").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/students/me/profile").authenticated()
               // T2-07 Preference (BC22); owner, school scope and delegation are checked in StudentPreferenceService.
               .requestMatchers(HttpMethod.GET,"/api/v1/students/me/preferences").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/preferences","/api/v1/school/preferences/*").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/students/me/preferences","/api/v1/school/preferences/*/review").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/demands").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/demand-references/schools","/api/v1/enterprise/demand-references/terms","/api/v1/enterprise/demand-references/academic-catalog","/api/v1/enterprise/demand-references/majors").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/demands/*/next-steps","/api/v1/enterprise/cooperations/*/next-steps","/api/v1/school/cooperations/*/next-steps").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/enterprise/demands").authenticated()
               // Preview endpoints keep CSRF and defer organization/author scope to DemandDraftAccess.
               .requestMatchers(HttpMethod.POST,"/api/v1/enterprise/demands/ai-draft","/api/v1/enterprise/demands/ai-draft/validate-context").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/enterprise/demands/{id}").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/enterprise/demands/*/reopen","/api/v1/enterprise/demands/*/soft-delete","/api/v1/enterprise/demands/*/restore").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/verifications","/api/v1/enterprise/verifications/*","/api/v1/school/verifications","/api/v1/school/verifications/*").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/enterprise/verifications").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/enterprise/verifications/*","/api/v1/enterprise/verifications/*/submit","/api/v1/school/verifications/*/decision").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/school/terms/*/delegations").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/school-delegations","/api/v1/school/school-delegations/*").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/invitations/me","/api/v1/invitations/*","/api/v1/students/me/consents","/api/v1/students/*/profile","/api/v1/school/terms/*/profile-sharing-policy").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/invitations/*/decision","/api/v1/invitations/*/withdraw","/api/v1/students/me/consents","/api/v1/students/me/consents/*/revoke","/api/v1/school/proposals/*/shares","/api/v1/school/profile-shares/*/revoke","/api/v1/school/student-eligibilities/decisions").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/school/terms/*/profile-sharing-policy").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/cooperations/*").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/matching/runs/*/candidates","/api/v1/school/student-eligibilities/*","/api/v1/school/cooperations/*/nomination-candidates").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/school/matching/evaluate","/api/v1/matching/evaluate","/api/v1/matching/runs/*/nominate","/api/v1/enterprise/cooperations","/api/v1/enterprise/demands/submit-with-cooperation","/api/v1/school/proposals/*/invite").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/matching/runs/*/advisories").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/matching/advisories/*","/api/v1/matching/advisories/*/items").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/matching/runs/*/details","/api/v1/enterprise/cooperations","/api/v1/school/cooperations","/api/v1/school/cooperations/*","/api/v1/school/cooperations/*/submission-history","/api/v1/school/cooperations/*/capacity","/api/v1/school/cooperations/*/proposals","/api/v1/school/terms/*/majors").authenticated()
               // DEV08 bổ sung: yêu cầu đăng nhập cho các route JSON, CSV và biểu đồ của release matching; MatchingService tiếp tục kiểm tra phạm vi tổ chức.
               .requestMatchers(HttpMethod.GET,"/api/v1/matching/runs/*/summary","/api/v1/matching/runs/*/summary.csv","/api/v1/matching/runs/*/summary.chart").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/matching-reports","/api/v1/school/matching-reports/export.csv").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/enterprise/cooperations/*/submit","/api/v1/enterprise/cooperations/*/reopen","/api/v1/school/cooperations/*/decision").authenticated()
               .requestMatchers(HttpMethod.DELETE,"/api/v1/school/delegations/*","/api/v1/t3/context-assignments/*").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/school/delegations/*","/api/v1/t3/context-assignments/*").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/cooperations/*/proposals","/api/v1/enterprise/cooperations/*/proposal-batches","/api/v1/enterprise/proposals/*/profile","/api/v1/opportunities","/api/v1/opportunities/*").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/enterprise/proposals/*/decision").authenticated()
               .requestMatchers(HttpMethod.PUT,"/api/v1/school/cooperations/*/publication").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/cooperations/*/publication").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/cooperations/*/nomination-candidates").authenticated()
               // T5-07 Placement state machine (both CP-T5UI1 header-based and path-variable routes)
               .requestMatchers(HttpMethod.GET,"/api/v1/school/placements/progress","/api/v1/enterprise/placements/progress").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/school/placements","/api/v1/school/*/placements",
                   "/api/v1/placements/*/approve","/api/v1/placements/*/activate","/api/v1/placements/*/cancel").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/placements","/api/v1/school/placements/summary","/api/v1/school/placements/*/internship-link",
                   "/api/v1/enterprise/placements","/api/v1/enterprise/placements/summary","/api/v1/enterprise/placements/*/internship-link",
                   "/api/v1/school/*/placements","/api/v1/school/*/placements/summary","/api/v1/school/*/placements/*/internship-link",
                   "/api/v1/enterprise/*/placements","/api/v1/enterprise/*/placements/summary","/api/v1/enterprise/*/placements/*/internship-link").authenticated()
               .requestMatchers(HttpMethod.PATCH,"/api/v1/t3/assignments/*/status","/api/v1/t3/reports/*").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/school/student-imports/preview","/api/v1/school/student-imports/*/confirm","/api/v1/school/student-imports/*/resume","/api/v1/school/student-imports/*/rows/*/resend").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/school/student-imports","/api/v1/school/student-imports/*","/api/v1/school/student-imports/*/rows","/api/v1/school/student-rosters").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/verifications/tax-lookup","/api/v1/school/verifications/*/tax-assessment","/api/v1/school/verifications/*/tax-check").authenticated()
               .requestMatchers(HttpMethod.POST,"/api/v1/school/verifications/*/tax-check").authenticated()
               .requestMatchers(HttpMethod.GET,"/api/v1/enterprise/verifications/*/attestation","/api/v1/enterprise/verifications/*/attestation/demo-signed",
                   "/api/v1/enterprise/verifications/*/signature-check","/api/v1/school/verifications/*/signature-check").authenticated()
               .requestMatchers("/api/v1/freelance/**").authenticated()
               .anyRequest().denyAll())
           .exceptionHandling(ex->ex
               .authenticationEntryPoint((req,res,error)->{
                   if(DemandSecurityErrors.applies(req)) DemandSecurityErrors.write(req,res,401,"SESSION_EXPIRED","Phiên đăng nhập không hợp lệ.");
                   else res.sendError(HttpServletResponse.SC_UNAUTHORIZED);
               })
               .accessDeniedHandler((req,res,error)->{
                   var authentication=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
                   String actor=authentication!=null && authentication.getPrincipal() instanceof AppPrincipal p
                       ? p.userId() : null;
                   // Avoid storing raw URL, IDs, request body or tokens in denial logs.
                   try {audit.securityDenied(actor,"AUTHORIZATION_DENIED");}
                   catch (RuntimeException auditFailure) {
                       org.slf4j.LoggerFactory.getLogger(SecurityConfig.class)
                           .warn("Security audit write failed; access remains denied");
                   }
                   if(DemandSecurityErrors.applies(req)) {
                       boolean csrf=error instanceof org.springframework.security.web.csrf.CsrfException;
                       DemandSecurityErrors.write(req,res,403,csrf?"CSRF_INVALID":"ACCESS_DENIED",
                           csrf?"Mã bảo vệ không hợp lệ.":"Bạn không có quyền thực hiện thao tác.");
                       return;
                   }
                   res.setStatus(HttpServletResponse.SC_FORBIDDEN);
                   res.setContentType("application/json");
                   res.getWriter().write("{\"error\":\"ACCESS_DENIED\",\"message\":\"Access denied or invalid CSRF token\"}");
               }))
           .addFilterAfter(new AccountGuardFilter(users,restrictions), SecurityContextHolderFilter.class);
        return http.build();
    }
}
