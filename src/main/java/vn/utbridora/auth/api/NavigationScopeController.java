package vn.utbridora.auth.api;

import java.time.Instant;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.authorization.EffectivePermissionService;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

/** Self-only menu hints. Business endpoints remain responsible for every authorization decision. */
@RestController
@RequestMapping("/api/v1/auth/me/navigation-school-scopes")
public class NavigationScopeController {
    public record Capability(String schoolOrgId, String termId, String permissionCode,
                             Instant validFrom, Instant validUntil) {}
    private final EffectivePermissionService permissions;
    private final SchoolDelegationAccess delegations;
    public NavigationScopeController(EffectivePermissionService permissions, SchoolDelegationAccess delegations) {
        this.permissions=permissions; this.delegations=delegations;
    }
    @GetMapping
    @Transactional(readOnly=true)
    public List<Capability> schoolScopes(Authentication actor) {
        String user=((AppPrincipal)actor.getPrincipal()).userId();
        var result=new ArrayList<Capability>();
        for(var grant:permissions.forUser(user)) {
            if(grant.role()!=Role.SCHOOL_STAFF || grant.organizationId()==null) continue;
            for(String permission:grant.permissions()) {
                for(var scope:delegations.currentScopes(actor,permission)) {
                    if(scope.schoolOrgId().equals(grant.organizationId())) result.add(new Capability(
                        scope.schoolOrgId(),scope.termId(),permission,scope.validFrom(),scope.validUntil()));
                }
            }
        }
        return result.stream().distinct().sorted(Comparator.comparing(Capability::schoolOrgId)
            .thenComparing(Capability::termId).thenComparing(Capability::permissionCode)
            .thenComparing(Capability::validUntil)).toList();
    }
}
