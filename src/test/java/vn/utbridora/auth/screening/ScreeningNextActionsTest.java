package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort;
import vn.utbridora.auth.security.AppPrincipal;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

class ScreeningNextActionsTest {
    final String coop=UUID.randomUUID().toString(),planId=UUID.randomUUID().toString(),caseId=UUID.randomUUID().toString(),proposal=UUID.randomUUID().toString(),enterprise=UUID.randomUUID().toString(),school=UUID.randomUUID().toString(),term=UUID.randomUUID().toString();
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);final ScreeningAuthority authority=mock(ScreeningAuthority.class);final ScreeningSourcePort source=mock(ScreeningSourcePort.class);final OperationLedger ledger=mock(OperationLedger.class);final AuditService audit=mock(AuditService.class);final Authentication auth=mock(Authentication.class);
    ScreeningStore store;ScreeningNextActions service;Map<String,Object> c,p,candidate,termRow;boolean root=true,author=true;Set<String> caps=new HashSet<>();
    @BeforeEach void setup(){
        when(auth.isAuthenticated()).thenReturn(true);when(auth.getPrincipal()).thenReturn(new AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",0,List.of()));
        store=spy(new ScreeningStore(jdbc,authority,source,ledger,audit));service=new ScreeningNextActions(store);caps.addAll(List.of("MANAGE","INTERVIEW","ASSESS"));
        c=new HashMap<>(Map.of("id",coop,"version",1L,"state","APPROVED","enterprise_org_id",enterprise,"school_org_id",school,"term_id",term));
        p=new HashMap<>(Map.of("id",planId,"version",2L,"cooperation_id",coop,"state","PUBLISHED","enterprise_org_id",enterprise,"school_org_id",school,"activity_closes_at",LocalDateTime.now(ZoneOffset.UTC).plusSeconds(3600),"decision_due_at",LocalDateTime.now(ZoneOffset.UTC).plusSeconds(7200)));
        candidate=new HashMap<>(Map.of("id",caseId,"version",3L,"state","SUBMITTED","plan_id",planId,"proposal_item_id",proposal));
        termRow=new HashMap<>(Map.of("status","ACTIVE","end_date",java.sql.Date.valueOf("2030-12-31")));
        doReturn(c).when(store).cooperation(coop);doReturn(p).when(store).plan(planId);doReturn(candidate).when(store).screenCase(caseId);doReturn(p).when(store).casePlan(candidate);
        doReturn(List.of(Map.of("roundNo",1,"method","INTERVIEW"))).when(store).rounds(p);doReturn(1).when(store).nextRound(auth,p,proposal);
        when(authority.findMandate(eq(auth),eq(enterprise),eq(school),anyString())).thenAnswer(i->(i.getArgument(3).equals("SCREENING_MANAGE")?root:author)?Optional.of(Map.of("id","synthetic")):Optional.empty());
        when(authority.can(eq(auth),eq(p),anyString())).thenAnswer(i->caps.contains(i.getArgument(2)));
        when(jdbc.queryForMap(contains("FROM terms"),eq(term))).thenReturn(termRow);
        when(jdbc.queryForObject(contains("FROM screening_templates"),eq(Integer.class),eq(enterprise),eq(school))).thenReturn(1);
        when(jdbc.queryForList(contains("FROM screening_plans"),eq(coop))).thenReturn(new ArrayList<>());
        when(jdbc.queryForList(contains("FROM proposal_items"),eq(coop))).thenReturn(new ArrayList<>(List.of(Map.of("id",proposal))));
        when(jdbc.queryForList(contains("FROM screening_requirements"),eq(proposal))).thenReturn(List.of(Map.of("required_plan_id",planId)));
        when(jdbc.queryForList(contains("FROM screening_cases"),eq(planId))).thenReturn(new ArrayList<>());
        when(source.require(auth,proposal)).thenReturn(validSource(Instant.now().plusSeconds(10000)));
        doReturn(validSource(Instant.now().plusSeconds(10000))).when(store).live(auth,p,candidate);doNothing().when(store).undecided(candidate);
    }
    ScreeningSourcePort.Source validSource(Instant until){return new ScreeningSourcePort.Source(coop,enterprise,school,term,UUID.randomUUID().toString(),1L,until,"synthetic-stamp");}
    ScreeningNextActions.Advice scope(){return service.advise(auth,coop,null,null);}ScreeningNextActions.Advice plan(){return service.advise(auth,coop,planId,null);}
    ScreeningNextActions.Action action(ScreeningNextActions.Advice a,String prefix){return a.actions().stream().filter(x->x.key().startsWith(prefix)).findFirst().orElseThrow();}
    @AfterEach void noBusinessWriteOrLlmDependency(){verifyNoInteractions(ledger,audit);assertTrue(mockingDetails(jdbc).getInvocations().stream().noneMatch(i->Set.of("update","batchUpdate","execute","call").contains(i.getMethod().getName())));assertTrue(mockingDetails(store).getInvocations().stream().noneMatch(i->Set.of("command","event","transition").contains(i.getMethod().getName())));assertEquals(List.of(ScreeningStore.class),Arrays.stream(ScreeningNextActions.class.getDeclaredFields()).filter(f->!java.lang.reflect.Modifier.isStatic(f.getModifiers())).map(java.lang.reflect.Field::getType).toList());}
    @Test void approvedLiveScopeCanCreateWithoutLlm(){var a=scope();assertEquals("java",a.source());assertTrue(action(a,"CREATE").allowed());assertEquals(coop,action(a,"CREATE").targetId());}
    @Test void existingDraftPointsToItsExactIdInsteadOfCreating(){when(jdbc.queryForList(contains("FROM screening_plans"),eq(coop))).thenReturn(List.of(Map.of("id",planId)));p.put("state","DRAFT");var a=scope();assertEquals(planId,action(a,"PLAN:").targetId());assertTrue(a.actions().stream().noneMatch(x->x.key().equals("CREATE")));}
    @Test void existingPublishedPlanCanBeContinuedWithoutSuggestingAnotherCreate(){when(jdbc.queryForList(contains("FROM screening_plans"),eq(coop))).thenReturn(List.of(Map.of("id",planId)));var a=scope();assertEquals("Tiếp tục kế hoạch tuyển chọn",action(a,"PLAN:").label());assertEquals(planId,action(a,"PLAN:").targetId());assertTrue(a.actions().stream().noneMatch(x->x.key().equals("CREATE")));verify(jdbc).queryForList(contains("state IN ('DRAFT','PUBLISHED')"),eq(coop));}
    @Test void missingTemplateOnlyAuthorCanOpenTemplateEditor(){when(jdbc.queryForObject(contains("FROM screening_templates"),eq(Integer.class),eq(enterprise),eq(school))).thenReturn(0);assertTrue(action(scope(),"TEMPLATE").allowed());author=false;assertFalse(action(scope(),"TEMPLATE").allowed());assertTrue(action(scope(),"CREATE").allowed());}
    @ParameterizedTest @ValueSource(strings={"DRAFT","SUBMITTED","REJECTED"}) void nonApprovedCooperationIsBlocked(String state){c.put("state",state);assertFalse(action(scope(),"SOURCE").allowed());verifyNoInteractions(source);}
    @Test void expiredTermIsBlocked(){termRow.put("end_date",java.sql.Date.valueOf("2020-01-01"));assertFalse(action(scope(),"SOURCE").allowed());}
    @Test void inactiveTermIsBlocked(){termRow.put("status","CLOSED");assertFalse(action(scope(),"SOURCE").allowed());}
    @Test void invalidScopePermissionIsDenied(){root=false;author=false;assertEquals(404,assertThrows(OperationFailure.class,this::scope).status);verifyNoInteractions(source);}
    @Test void planFromOtherCooperationNeverOpens(){p.put("cooperation_id",UUID.randomUUID().toString());assertEquals(404,assertThrows(OperationFailure.class,this::plan).status);}
    @Test void absentPlanAssignmentDoesNotGainRightsFromClient(){caps.clear();assertEquals(404,assertThrows(OperationFailure.class,this::plan).status);verifyNoInteractions(source);}
    @Test void eligibleSharedCandidateOpensExactInvitationFormOnly(){var a=action(plan(),"INVITE:");assertTrue(a.allowed());assertEquals("INVITE",a.target());assertEquals(proposal,a.targetId());assertTrue(a.missing().isEmpty());}
    @Test void unsharedCandidatesAreNotQueriedOrDisclosed(){when(jdbc.queryForList(contains("FROM proposal_items"),eq(coop))).thenReturn(List.of());var a=action(plan(),"INVITE");assertFalse(a.allowed());assertNull(a.targetId());verifyNoInteractions(source);assertTrue(a.reason().contains("SHARED"));}
    @ParameterizedTest @ValueSource(strings={"share revoked","consent expired","reservation expired"}) void canonicalSourceDenialBlocksInvitation(String detail){when(source.require(auth,proposal)).thenThrow(failure(409,"SCREENING_SOURCE_INVALID"));var a=action(plan(),"INVITE:");assertFalse(a.allowed(),detail);assertNull(a.target());assertFalse(a.missing().isEmpty());}
    @Test void pastSourceDeadlineBlocksInvitation(){when(source.require(auth,proposal)).thenReturn(validSource(Instant.now().minusSeconds(1)));assertFalse(action(plan(),"INVITE:").allowed());}
    @Test void sourceDeadlineBeforeDecisionBlocksInvitation(){when(source.require(auth,proposal)).thenReturn(validSource(Instant.now().plusSeconds(4000)));assertFalse(action(plan(),"INVITE:").allowed());}
    @Test void requiredPlanOrPreviousRoundMustStillMatch(){when(jdbc.queryForList(contains("FROM screening_requirements"),eq(proposal))).thenReturn(List.of());assertFalse(action(plan(),"INVITE:").allowed());}
    @Test void noNextRoundDoesNotSuggestInvite(){doReturn(0).when(store).nextRound(auth,p,proposal);assertFalse(action(plan(),"INVITE:").allowed());}
    @Test void assessPermissionAndLiveSourceOpenExactCase(){var a=service.advise(auth,coop,planId,caseId);assertTrue(action(a,"ASSESS:").allowed());assertEquals(caseId,action(a,"ASSESS:").targetId());}
    @Test void managerCannotAssessOrReadSourceThroughAssessmentAdvice(){caps.remove("ASSESS");var a=service.advise(auth,coop,planId,caseId);assertFalse(action(a,"ASSESS:").allowed());verify(store,never()).live(auth,p,candidate);}
    @Test void revokedConsentBlocksPendingAssessment(){doThrow(failure(409,"SCREENING_SOURCE_INVALID")).when(store).live(auth,p,candidate);assertFalse(action(service.advise(auth,coop,planId,caseId),"ASSESS:").allowed());}
    @Test void resolveRechecksConsentAndRejectsOldNavigation(){var a=plan();var target=action(a,"INVITE:");when(source.require(auth,proposal)).thenThrow(failure(409,"SCREENING_SOURCE_INVALID"));assertEquals(409,assertThrows(OperationFailure.class,()->service.resolve(auth,coop,planId,null,target.key(),a.version())).status);}
    @Test void resolveRechecksRevokedAuthority(){var a=plan();caps.clear();assertEquals(404,assertThrows(OperationFailure.class,()->service.resolve(auth,coop,planId,null,action(a,"INVITE:").key(),a.version())).status);}
    @Test void sameCurrentAdviceResolvesWithoutBusinessWrites(){var a=scope();assertEquals("CREATE",service.resolve(auth,coop,null,null,"CREATE",a.version()).target());}
    @Test void oldVersionCannotNavigate(){assertEquals(409,assertThrows(OperationFailure.class,()->service.resolve(auth,coop,null,null,"CREATE","old-version")).status);}
    @Test void unknownActionCannotNavigate(){var a=scope();assertEquals(409,assertThrows(OperationFailure.class,()->service.resolve(auth,coop,null,null,"SEND_INVITATION",a.version())).status);}
    @Test void missingWrittenTemplateBlocksInvitationBeforeSourceRead(){doReturn(List.of(Map.of("roundNo",1,"method","WRITTEN"))).when(store).rounds(p);assertFalse(action(plan(),"INVITE:").allowed());verifyNoInteractions(source);}
    @Test void unpublishedWrittenTemplateBlocksInvitation(){String id=UUID.randomUUID().toString();doReturn(List.of(Map.of("roundNo",1,"method","WRITTEN","templateId",id))).when(store).rounds(p);doReturn(Map.of("id",id,"state","DRAFT","enterprise_org_id",enterprise,"school_org_id",school)).when(store).template(id);assertFalse(action(plan(),"INVITE:").allowed());verifyNoInteractions(source);}
    @Test void deadlineElapsedBlocksInviteWithoutSourceRead(){p.put("activity_closes_at",LocalDateTime.now(ZoneOffset.UTC).minusSeconds(1));assertFalse(action(plan(),"INVITE").allowed());verifyNoInteractions(source);}
    @Test void newPlanVersionInvalidatesOldAdvice(){var a=plan();p.put("version",3L);assertEquals(409,assertThrows(OperationFailure.class,()->service.resolve(auth,coop,planId,null,action(a,"INVITE:").key(),a.version())).status);}
    @Test void caseAndPlanMustMatch(){assertEquals(404,assertThrows(OperationFailure.class,()->service.advise(auth,coop,UUID.randomUUID().toString(),caseId)).status);}
    @Test void boundedListsDeclareCoverage(){var rows=new ArrayList<Map<String,Object>>();for(int i=0;i<21;i++)rows.add(Map.of("id",planId));when(jdbc.queryForList(contains("FROM screening_plans"),eq(coop))).thenReturn(rows);assertTrue(scope().coverage().contains("20"));assertEquals(20,scope().actions().stream().filter(a->a.key().startsWith("PLAN:")).count());}
}
