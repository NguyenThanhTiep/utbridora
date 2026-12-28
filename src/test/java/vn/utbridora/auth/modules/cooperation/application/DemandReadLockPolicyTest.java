package vn.utbridora.auth.modules.cooperation.application;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class DemandReadLockPolicyTest {
    final String org=UUID.randomUUID().toString(),id=UUID.randomUUID().toString();
    UserRepository users;AuthorizationPolicy policy;DemandRepository repository;DemandService service;UserAccount user;Authentication actor;
    @BeforeEach void setup(){
        users=mock(UserRepository.class);policy=mock(AuthorizationPolicy.class);repository=mock(DemandRepository.class);
        user=new UserAccount();user.id=id;user.status=AccountStatus.ACTIVE;user.securityVersion=7;
        actor=UsernamePasswordAuthenticationToken.authenticated(new AppPrincipal(id,"synthetic-lock@example.test","",7,List.of()),null,List.of());
        when(users.findByIdForRead(id)).thenReturn(Optional.of(user));when(users.findByIdForUpdate(id)).thenReturn(Optional.of(user));
        when(policy.hasOrganization(actor,org,Role.ENTERPRISE,"cooperation:enterprise:create")).thenReturn(true);
        service=service(true);
    }
    DemandService service(boolean enabled){return new DemandService(repository,mock(DemandReferencePort.class),policy,users,mock(AuditService.class),mock(OperationLedger.class),mock(SchoolDelegationAccess.class),enabled);}
    @Test void referencesHoldSharedAccountLock(){service.checkWorkspaceAccess(actor,org);verify(users).findByIdForRead(id);verify(users,never()).findByIdForUpdate(any());verifyNoInteractions(repository);}
    @Test void listsHoldSharedAccountLock(){service.list(actor,org,null,null,false,0,20);verify(users).findByIdForRead(id);verify(users,never()).findByIdForUpdate(any());}
    @Test void missingUserStillDenied(){when(users.findByIdForRead(id)).thenReturn(Optional.empty());assertEquals(401,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(actor,org)).status());verifyNoInteractions(policy,repository);}
    @Test void revokedSecurityVersionStillDenied(){user.securityVersion++;assertEquals(401,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(actor,org)).status());verifyNoInteractions(policy,repository);}
    @Test void inactiveUserStillDenied(){user.status=null;assertEquals(401,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(actor,org)).status());verifyNoInteractions(policy,repository);}
    @Test void unauthenticatedStillDeniedBeforeLookup(){assertEquals(401,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(null,org)).status());verifyNoInteractions(users,policy,repository);}
    @Test void untrustedPrincipalStillDenied(){var auth=UsernamePasswordAuthenticationToken.authenticated("not-an-app-principal",null,List.of());assertEquals(401,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(auth,org)).status());verifyNoInteractions(users,policy,repository);}
    @Test void organizationPermissionStillRequired(){when(policy.hasOrganization(actor,org,Role.ENTERPRISE,"cooperation:enterprise:create")).thenReturn(false);assertEquals(403,assertThrows(DemandFailure.class,()->service.checkWorkspaceAccess(actor,org)).status());verifyNoInteractions(repository);}
    @Test void featureFlagStillRequired(){assertEquals(503,assertThrows(DemandFailure.class,()->service(false).checkWorkspaceAccess(actor,org)).status());verifyNoInteractions(repository);}
    @Test void commandsStillAcquireExclusiveLockBeforePayloadValidation(){assertThrows(RuntimeException.class,()->service.create(actor,org,UUID.randomUUID().toString(),null));verify(users).findByIdForUpdate(id);verify(users,never()).findByIdForRead(any());}
}
