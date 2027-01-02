package vn.utbridora.auth.modules.cooperation.ai;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.ai.AiConnection;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.application.*;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.persistence.*;
import vn.utbridora.auth.screening.ScreeningAuthority;
import vn.utbridora.auth.screening.ScreeningNextActions;
import static vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class CooperationNextStepsTest {
    final DemandService demands=mock(DemandService.class);final DemandRepository repository=mock(DemandRepository.class);final CooperationService cooperations=mock(CooperationService.class);
    final TermRepository terms=mock(TermRepository.class);final ScreeningAuthority authority=mock(ScreeningAuthority.class);final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    @SuppressWarnings("unchecked") final ObjectProvider<ScreeningAuthority> provider=mock(ObjectProvider.class);
    final Authentication auth=mock(Authentication.class);final String org=UUID.randomUUID().toString(),school=UUID.randomUUID().toString(),term=UUID.randomUUID().toString(),id=UUID.randomUUID().toString();
    @SuppressWarnings("unchecked") final ObjectProvider<ScreeningNextActions> owners=mock(ObjectProvider.class);
    final ScreeningNextActions owner=mock(ScreeningNextActions.class);
    final CooperationNextSteps service=new CooperationNextSteps(demands,repository,cooperations,terms,provider,core,owners);
    void state(String value,boolean schoolSide){var c=new CooperationService.CooperationDto(id,UUID.randomUUID().toString(),school,org,term,value,1,2,Instant.EPOCH,null);
        when(cooperations.reviewDetail(auth,schoolSide?school:org,id,schoolSide)).thenReturn(new CooperationService.ReviewDetail(null,c,null));}
    void live(){var t=new Term();t.id=term;t.schoolOrgId=school;t.status=TermStatus.ACTIVE;t.endDate=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(30);when(terms.findById(term)).thenReturn(Optional.of(t));when(provider.getIfAvailable()).thenReturn(authority);when(authority.findMandate(auth,org,school,"SCREENING_MANAGE")).thenReturn(Optional.of(Map.of()));when(owners.getIfAvailable()).thenReturn(owner);when(owner.advise(auth,id,null,null)).thenReturn(new ScreeningNextActions.Advice("java","v",List.of(new ScreeningNextActions.Action("CREATE","Synthetic","Synthetic","Synthetic",List.of(),true,"CREATE",id)),"Synthetic"));}
    @Test void existingDraftUsesOwnerProjectionAndExactPlan(){state("APPROVED",false);live();String plan=UUID.randomUUID().toString();when(owner.advise(auth,id,null,null)).thenReturn(new ScreeningNextActions.Advice("java","v",List.of(new ScreeningNextActions.Action("PLAN:"+plan,"Synthetic","Synthetic","Synthetic",List.of(),true,"PLAN",plan)),"Synthetic"));var a=service.cooperation(auth,org,id,false,2L).actions().getFirst();assertEquals("Tiếp tục kế hoạch tuyển chọn",a.label());assertEquals(plan,a.targetId());assertEquals("/tuyen-chon?cooperationId="+id+"&planId="+plan,a.href());verify(owner).advise(auth,id,null,null);}
    @Test void ownerDenialIsNotConvertedToAdvice(){state("APPROVED",false);live();when(owner.advise(auth,id,null,null)).thenThrow(new vn.utbridora.auth.operations.OperationFailure(404,"RESOURCE_NOT_FOUND","Synthetic",null));assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->service.cooperation(auth,org,id,false,2L));}
    @Test void enterprisePendingWaitsWithoutAction(){state("SUBMITTED",false);var r=service.cooperation(auth,org,id,false,2L);assertTrue(r.actions().isEmpty());assertEquals("java",r.source());verifyNoInteractions(terms,provider,authority);}
    @Test void approvedActionExplainsCreatingThePlan(){state("APPROVED",false);live();assertEquals("Lập kế hoạch tuyển chọn",service.cooperation(auth,org,id,false,2L).actions().getFirst().label());}
    @Test void returnedDossierExplainsSupplementingRatherThanGenericOpening(){state("NEEDS_CHANGES",false);var advice=service.cooperation(auth,org,id,false,2L);assertTrue(advice.summary().contains("bổ sung"));assertEquals("Bổ sung hồ sơ hợp tác",advice.actions().getFirst().label());}
    @Test void rejectedDossierDoesNotImplyItCanBeResent(){state("REJECTED",false);var advice=service.cooperation(auth,org,id,false,2L);assertTrue(advice.summary().contains("từ chối"));assertEquals("Xem phản hồi từ chối",advice.actions().getFirst().label());}
    @Test void authorizedSchoolGetsExactReviewObject(){state("SUBMITTED",true);var r=service.cooperation(auth,school,id,true,2L);assertEquals(id,r.actions().getFirst().targetId());assertTrue(r.actions().getFirst().href().contains("recordId="+id));assertTrue(r.actions().getFirst().href().contains("orgId="+school));}
    @Test void schoolWithoutCurrentDelegationGetsNoAdvice(){when(cooperations.reviewDetail(auth,school,id,true)).thenThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic"));assertThrows(DemandFailure.class,()->service.cooperation(auth,school,id,true,2L));verifyNoInteractions(terms,provider,authority);}
    @Test void approvedLiveAuthorizedEnterpriseGetsExactScreeningScope(){state("APPROVED",false);live();var a=service.cooperation(auth,org,id,false,2L).actions().getFirst();assertEquals("/tuyen-chon?cooperationId="+id,a.href());assertEquals(id,a.targetId());}
    @Test void expiredTermDoesNotSuggestScreening(){state("APPROVED",false);live();terms.findById(term).get().endDate=LocalDate.now().minusDays(1);assertTrue(service.cooperation(auth,org,id,false,2L).actions().isEmpty());}
    @Test void anotherSchoolsTermDoesNotSuggestScreening(){state("APPROVED",false);live();terms.findById(term).get().schoolOrgId=UUID.randomUUID().toString();assertTrue(service.cooperation(auth,org,id,false,2L).actions().isEmpty());}
    @Test void closedTermDoesNotSuggestScreening(){state("APPROVED",false);live();terms.findById(term).get().status=TermStatus.CLOSED;assertTrue(service.cooperation(auth,org,id,false,2L).actions().isEmpty());}
    @Test void absentScreeningFeatureIsSafe(){state("APPROVED",false);live();when(provider.getIfAvailable()).thenReturn(null);assertTrue(service.cooperation(auth,org,id,false,2L).actions().isEmpty());}
    @Test void missingScreeningMandateHidesAction(){state("APPROVED",false);live();when(authority.findMandate(auth,org,school,"SCREENING_MANAGE")).thenReturn(Optional.empty());assertTrue(service.cooperation(auth,org,id,false,2L).actions().isEmpty());}
    @Test void schoolCannotCreateEnterpriseScreeningPlan(){state("APPROVED",true);live();assertTrue(service.cooperation(auth,school,id,true,2L).actions().isEmpty());verifyNoInteractions(authority);}
    @Test void staleCooperationVersionRejected(){state("SUBMITTED",false);assertEquals("VERSION_CONFLICT",assertThrows(DemandFailure.class,()->service.cooperation(auth,org,id,false,1L)).code());}
    @ParameterizedTest @ValueSource(strings={"DRAFT","NEEDS_CHANGES","REJECTED"})
    void enterpriseCanOpenExactExistingDossier(String state){state(state,false);var a=service.cooperation(auth,org,id,false,2L).actions().getFirst();assertEquals(id,a.targetId());assertTrue(a.href().contains("recordId="+id));verifyNoInteractions(terms,provider,authority);}
    @Test void ai06HasNoLlmOrCommandCapability(){assertTrue(Arrays.stream(CooperationNextSteps.class.getDeclaredFields()).noneMatch(f->AiConnection.class.isAssignableFrom(f.getType())));state("SUBMITTED",false);service.cooperation(auth,org,id,false,2L);verify(cooperations).reviewDetail(auth,org,id,false);verifyNoMoreInteractions(cooperations);verifyNoInteractions(demands,repository,terms,provider,authority,core);}
    @Test void editableDemandGetsOnlyAnExplicitOpenAction(){var input=new DemandInput(school,term,"Synthetic",20,"Synthetic",null,null,null,new RequiredCriteria(List.of(),List.of(),null),List.of(),"v1","skills-v1");when(repository.findForRead(id,org)).thenReturn(Optional.of(new DemandRepository.StoredDemand(id,org,"DRAFT",1,1,"hash",input,Instant.EPOCH,Instant.EPOCH,null)));when(repository.draftEditable(id)).thenReturn(true);var r=service.demand(auth,org,id,1);assertEquals("EDIT_DEMAND",r.actions().getFirst().code());assertEquals(id,r.actions().getFirst().targetId());verify(demands).checkWorkspaceAccess(auth,org);verifyNoMoreInteractions(demands);verifyNoInteractions(cooperations,terms,provider,authority);}
    @Test void demandAdviceDenialOccursBeforeContentReads(){doThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic")).when(demands).checkWorkspaceAccess(auth,org);assertThrows(DemandFailure.class,()->service.demand(auth,org,id,1));verifyNoInteractions(repository,cooperations,terms,provider,authority,core);}
    @ParameterizedTest @ValueSource(strings={"DRAFT","READY"}) void softDeletedDemandNeverGetsAnEditAction(String state){when(repository.findForRead(id,org)).thenReturn(Optional.of(new DemandRepository.StoredDemand(id,org,state,1,1,"hash",null,Instant.EPOCH,Instant.EPOCH,Instant.EPOCH)));assertTrue(service.demand(auth,org,id,1).actions().isEmpty());verifyNoInteractions(cooperations,provider,authority,owners,owner);}
    @Test void readyUnlinkedDemandDoesNotInventASubmissionOrScreeningAction(){when(repository.findForRead(id,org)).thenReturn(Optional.of(new DemandRepository.StoredDemand(id,org,"READY",1,1,"hash",null,Instant.EPOCH,Instant.EPOCH,null)));assertTrue(service.demand(auth,org,id,1).actions().isEmpty());verifyNoInteractions(cooperations,provider,authority,owners,owner);}
    @ParameterizedTest @ValueSource(strings={"DRAFT","NEEDS_CHANGES","REJECTED"}) void schoolDoesNotGetEnterpriseEditOrResubmitAction(String state){state(state,true);var r=service.cooperation(auth,school,id,true,2L);assertTrue(r.actions().isEmpty());verifyNoInteractions(provider,authority,owners,owner);}
}
