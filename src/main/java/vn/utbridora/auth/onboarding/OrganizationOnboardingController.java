package vn.utbridora.auth.onboarding;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.input;
import static vn.utbridora.auth.onboarding.OnboardingLimits.Limit;

@RestController
@RequestMapping("/api/v1")
public class OrganizationOnboardingController {
    private final OnboardingIdentity identities;private final OnboardingLimits limits;private final OrganizationApplications apps;private final OrganizationChecks checks;
    public OrganizationOnboardingController(OnboardingIdentity identities,OnboardingLimits limits,OrganizationApplications apps,OrganizationChecks checks) {this.identities=identities;this.limits=limits;this.apps=apps;this.checks=checks;}
    @PostMapping("/onboarding/registrations") @ResponseStatus(HttpStatus.ACCEPTED)
    public Object register(@RequestBody String body,HttpServletRequest request) {return issue(body,request,false);}
    @PostMapping("/onboarding/email-verifications/resend") @ResponseStatus(HttpStatus.ACCEPTED)
    public Object resend(@RequestBody String body,HttpServletRequest request) {return issue(body,request,true);}
    private Object issue(String body,HttpServletRequest request,boolean resend) {
        String email=input(body,resend?"ResendInput":"RegisterInput").get("email").asString();
        limits.consume(List.of(new Limit("org-register-ip:"+request.getRemoteAddr(),5,3600),new Limit("org-register-email:"+email,3,86400)));
        return identities.issue(email,null,resend);
    }
    @PostMapping("/onboarding/email-verifications/start") @ResponseStatus(HttpStatus.ACCEPTED)
    public Object start(Authentication auth,@RequestHeader("Idempotency-Key") String key,@RequestBody String body,HttpServletRequest request) {
        input(body,"EmptyInput");
        if(auth==null || !(auth.getPrincipal() instanceof vn.utbridora.auth.security.AppPrincipal p))throw vn.utbridora.auth.operations.WorkflowValues.failure(401,"SESSION_EXPIRED");
        limits.consume(List.of(new Limit("org-register-ip:"+request.getRemoteAddr(),5,3600),new Limit("org-register-email:"+p.getUsername(),3,86400)));
        return identities.start(auth,key);
    }
    @PostMapping("/onboarding/email-verifications/accept")
    public Object accept(Authentication auth,@RequestBody String body,HttpServletRequest request) {
        var in=input(body,"VerifyEmailInput");limits.consume(List.of(new Limit("org-accept:"+request.getRemoteAddr(),10,60)));return identities.accept(in,auth);
    }
    @GetMapping("/onboarding/status") public Object status(Authentication auth) {return identities.status(auth);}
    @PostMapping("/organization-applications") @ResponseStatus(HttpStatus.CREATED)
    public Object create(Authentication auth,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {return apps.create(auth,key,input(body,"CreateApplicationInput"));}
    @GetMapping("/organization-applications")
    public Object list(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {return apps.list(auth,page,size);}
    @GetMapping("/organization-applications/{id}") public Object detail(Authentication auth,@PathVariable String id) {return apps.detail(auth,id);}
    @PatchMapping("/organization-applications/{id}")
    public Object update(Authentication auth,@PathVariable String id,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {return apps.update(auth,id,key,input(body,"UpdateApplicationInput"));}
    @PostMapping("/organization-applications/{id}/submit")
    public Object submit(Authentication auth,@PathVariable String id,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {return apps.transition(auth,id,key,input(body,"VersionInput"),true);}
    @PostMapping("/organization-applications/{id}/withdraw")
    public Object withdraw(Authentication auth,@PathVariable String id,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {return apps.transition(auth,id,key,input(body,"VersionInput"),false);}
    @GetMapping("/organization-applications/{id}/history")
    public Object history(Authentication auth,@PathVariable String id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {return apps.history(auth,id,page,size,false);}
    @GetMapping("/organization-applications/{id}/submissions")
    public Object submissions(Authentication auth,@PathVariable String id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {return apps.history(auth,id,page,size,true);}
    @GetMapping("/organization-applications/{id}/notifications")
    public Object notifications(Authentication auth,@PathVariable String id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {return apps.notifications(auth,id,page,size);}
    @PostMapping("/organization-applications/{id}/tax-lookups") @ResponseStatus(HttpStatus.ACCEPTED)
    public Object lookup(Authentication auth,@PathVariable String id,@RequestHeader("Idempotency-Key") String key,@RequestBody String body) {return checks.request(auth,id,key,input(body,"NetCheckRequest"));}
    @GetMapping("/organization-applications/{id}/checks/current") public Object currentCheck(Authentication auth,@PathVariable String id) {return checks.current(auth,id);}
    @GetMapping("/organization-applications/{id}/check-attempts")
    public Object attempts(Authentication auth,@PathVariable String id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {return checks.attempts(auth,id,page,size);}
}
