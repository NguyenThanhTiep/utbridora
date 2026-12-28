package vn.utbridora.auth.modules.cooperation.ai;

import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.auth.ai.AiTestConnections;
import vn.utbridora.auth.modules.cooperation.application.DemandService;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import static vn.utbridora.auth.modules.cooperation.ai.DemandDraftModels.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class DemandDraftAccessTest {
    final DemandService demands=mock(DemandService.class);final DemandRepository repository=mock(DemandRepository.class);
    final DemandReferencePort references=mock(DemandReferencePort.class);final DemandDraftAccess.DemandReferenceServiceAdapter catalogs=mock(DemandDraftAccess.DemandReferenceServiceAdapter.class);
    final String org=UUID.randomUUID().toString(),school=UUID.randomUUID().toString(),term=UUID.randomUUID().toString(),id=UUID.randomUUID().toString();
    final Scope scope=new Scope(school,term,"academic-v1","skills-v1",null,null);
    final org.springframework.security.core.Authentication auth=UsernamePasswordAuthenticationToken.authenticated(new AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",0,List.of()),null,List.of());
    final DemandDraftAccess access=new DemandDraftAccess(demands,repository,references,catalogs);
    @BeforeEach void setUp(){when(catalogs.read(auth,org,scope)).thenReturn(new DemandDraftAccess.DemandReferenceServiceAdapter.Choices(List.of(),List.of(),true,"term-v1"));}
    @Test void canonicalAuthorityPrecedesReferencesAndPrompt(){doThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic")).when(demands).checkWorkspaceAccess(auth,org);assertThrows(DemandFailure.class,()->access.load(auth,org,scope));verifyNoInteractions(repository,references,catalogs);}
    @Test void selectedTermAndCatalogVersionsAreValidatedByOwner(){access.load(auth,org,scope);verify(references).validate(eq(org),argThat(d->d.schoolOrgId().equals(school)&&d.termId().equals(term)&&d.academicCatalogVersion().equals("academic-v1")&&d.taxonomyVersion().equals("skills-v1")));}
    @ParameterizedTest @ValueSource(strings={"CATALOG_CHANGED","INVALID_CATALOG_REFERENCE","DEPENDENCY_UNAVAILABLE"})
    void referenceRejectionStopsPreview(String code){doThrow(new DemandFailure(409,code,"synthetic")).when(references).validate(any(),any());assertEquals(code,assertThrows(DemandFailure.class,()->access.load(auth,org,scope)).code());verifyNoInteractions(catalogs);}
    @Test void wrongOrganizationNeverReadsDraft(){doThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic")).when(demands).checkWorkspaceAccess(auth,"other");assertThrows(DemandFailure.class,()->access.load(auth,"other",scope));verifyNoInteractions(repository,references,catalogs);}
    Scope editing(){return new Scope(school,term,"academic-v1","skills-v1",id,4L);}
    void stored(String state,long version,String selectedTerm){var data=new DemandInput(school,selectedTerm,"Synthetic",20,"Synthetic",null,null,Instant.parse("2027-12-01T00:00:00Z"),new RequiredCriteria(List.of(),List.of(),null),List.of(),"academic-v1","skills-v1");when(repository.findLocked(id,org)).thenReturn(Optional.of(new DemandRepository.StoredDemand(id,org,state,version,1,"hash",data,Instant.EPOCH,Instant.EPOCH,null)));when(repository.draftEditable(id)).thenReturn(true);}
    @Test void staleDemandVersionIsRejected(){stored("DRAFT",5,term);assertEquals("VERSION_CONFLICT",assertThrows(DemandFailure.class,()->access.load(auth,org,editing())).code());verifyNoInteractions(references,catalogs);}
    @Test void changedTermCannotReusePreview(){stored("DRAFT",4,UUID.randomUUID().toString());assertEquals("SCOPE_MISMATCH",assertThrows(DemandFailure.class,()->access.load(auth,org,editing())).code());}
    @Test void lockedDraftCannotBePreviewed(){stored("READY",4,term);assertEquals("DEMAND_LOCKED",assertThrows(DemandFailure.class,()->access.load(auth,org,editing())).code());}
    @Test void draftOfAnotherOrgIsNotFound(){when(repository.findLocked(id,org)).thenReturn(Optional.empty());assertEquals(404,assertThrows(DemandFailure.class,()->access.load(auth,org,editing())).status());}
    @Test void contextTokenCannotGrantPermission(){doThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic")).when(demands).checkWorkspaceAccess(auth,org);assertEquals(403,assertThrows(DemandFailure.class,()->access.check(auth,org,new ContextCheck(scope,"forged"))).status());}
    @Test void contextCheckRejectsOldCatalog(){assertEquals("CATALOG_CHANGED",assertThrows(DemandFailure.class,()->access.check(auth,org,new ContextCheck(scope,"old"))).code());}
    @Test void termVersionChangeInvalidatesContextEvenWhenCatalogVersionsAreStable(){var old=access.load(auth,org,scope);when(catalogs.read(auth,org,scope)).thenReturn(new DemandDraftAccess.DemandReferenceServiceAdapter.Choices(List.of(),List.of(),true,"term-v2"));assertEquals("CATALOG_CHANGED",assertThrows(DemandFailure.class,()->access.check(auth,org,new ContextCheck(scope,old.contextVersion()))).code());}
    @Test void previewAndApplyCheckHaveOnlyReadDependencies(){var s=new DemandDraftService(access,AiTestConnections.disabled());var r=s.preview(auth,org,new Request(scope,DemandDraftFactsTest.EXAMPLE));access.check(auth,org,new ContextCheck(scope,r.contextVersion()));
        assertTrue(mockingDetails(demands).getInvocations().stream().allMatch(i->i.getMethod().getName().equals("checkWorkspaceAccess")));
        verifyNoInteractions(repository);assertEquals(3,mockingDetails(references).getInvocations().size());
    }
    @Test void springTransactionsEndBeforeFakeProviderHttp() {
        var manager=new org.springframework.transaction.support.AbstractPlatformTransactionManager(){
            protected Object doGetTransaction(){return new Object();}
            protected void doBegin(Object transaction,org.springframework.transaction.TransactionDefinition definition){}
            protected void doCommit(org.springframework.transaction.support.DefaultTransactionStatus status){}
            protected void doRollback(org.springframework.transaction.support.DefaultTransactionStatus status){}
        };
        var factory=new org.springframework.aop.framework.ProxyFactory(access);factory.setProxyTargetClass(true);
        factory.addAdvice(new org.springframework.transaction.interceptor.TransactionInterceptor(manager,new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()));
        var proxy=(DemandDraftAccess)factory.getProxy();
        doAnswer(i->{assertTrue(TransactionSynchronizationManager.isActualTransactionActive());return null;}).when(references).validate(any(),any());
        var conn=AiTestConnections.create(AiTestConnections.environment(),(request,bytes)->{
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            return DemandDraftServiceTest.wire(request,"{\"title\":\"Backend Java\"}");
        });
        assertEquals("gemini",new DemandDraftService(proxy,conn).preview(auth,org,new Request(scope,DemandDraftFactsTest.EXAMPLE)).mode());
        assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
    }
}
