package vn.utbridora.auth.modules.internship.infrastructure;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.application.WorkspaceService;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.*;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;
class HrPreparationGroupingTest {
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);final JdbcWorkspaceSession session=mock(JdbcWorkspaceSession.class);final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);final CaseRuntime cases=mock(CaseRuntime.class);final OperationLedger ledger=mock(OperationLedger.class);final Authentication auth=mock(Authentication.class);
    final UUID E=id(1),S=id(2),T=id(3),C=id(4);final Cohort cohort=new Cohort(C,new WorkspaceScope(E,S,T),"SYN","Synthetic",1);
    final List<UUID> selected=java.util.stream.IntStream.range(100,120).mapToObj(HrPreparationGroupingTest::id).toList();
    final Map<String,Object> stored=new HashMap<>(),receipts=new HashMap<>();WorkspaceRuntime runtime;final JsonMapper json=JsonMapper.builder().build();
    static UUID id(int n){return UUID.fromString(String.format("00000000-0000-4000-8000-%012d",n));}
    @BeforeEach void setup(){
        when(auth.isAuthenticated()).thenReturn(true);when(auth.getPrincipal()).thenReturn(new AppPrincipal(id(8).toString(),"synthetic@example.test","",0,List.of()));
        when(authority.selected(auth)).thenReturn(new WorkspaceAuthority.Assignment(id(9).toString(),"HR",id(8).toString(),new WorkspaceAuthority.Scope(S.toString(),E.toString(),T.toString(),null,null),true,Instant.now().minusSeconds(1),Instant.now().plusSeconds(3600),1,id(7).toString(),"synthetic"));
        when(session.cohort(C)).thenReturn(cohort);when(jdbc.queryForList(startsWith("SELECT case_id"),eq(String.class),any(Object[].class))).thenReturn(selected.stream().map(UUID::toString).toList());
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM internship_groups"),eq(Integer.class),any(Object[].class))).thenReturn(0);
        when(cases.read(any())).thenAnswer(i->{UUID c=i.getArgument(0);return new CaseRuntime.CaseRef(c,id(2000),id(3000),S,E,T,"WAITING_START",1);});
        when(ledger.execute(any(),eq(WorkspaceRuntime.GroupingPlan.class),any(),any())).thenAnswer(i->{OperationLedger.Command c=i.getArgument(0);String k=c.operationCode()+c.key()+json.writeValueAsString(c.payload());return receipts.computeIfAbsent(k,unused->((Supplier<?>)i.getArgument(2)).get());});
        when(ledger.execute(any(),eq(GroupDto[].class),any(),any())).thenAnswer(i->{OperationLedger.Command c=i.getArgument(0);String k=c.operationCode()+c.key()+json.writeValueAsString(c.payload());return receipts.computeIfAbsent(k,unused->((Supplier<?>)i.getArgument(2)).get());});
        when(jdbc.update(anyString(),any(Object[].class))).thenAnswer(i->{String sql=i.getArgument(0);if(sql.startsWith("INSERT INTO internship_grouping_plans")){stored.put("groups_json",i.getArgument(4));stored.put("cohort_version",1L);stored.put("expires_at",i.getArgument(5));}return 1;});
        when(jdbc.queryForList(startsWith("SELECT groups_json"),any(Object[].class))).thenAnswer(i->List.of(stored));
        when(session.group(any())).thenAnswer(i->new InternshipGroup(i.getArgument(0),C,"G",List.of(),List.of(),1));
        runtime=new WorkspaceRuntime(jdbc,session,mock(WorkspaceService.class),authority,cases,mock(PlacementReadPort.class),mock(AuthorizationPolicy.class),mock(SchoolDelegationAccess.class),ledger,mock(AuditService.class),mock(PlacementIntakeService.class),mock(OperationsAccess.class));
    }
    WorkspaceRuntime.GroupingPlan preview(){return runtime.previewSelection(auth,C,id(10).toString(),selected,4,1);}
    @Test void storedPlanExactlyMatchesBalancedPreview(){var p=preview();var data=json.readValue((String)stored.get("groups_json"),WorkspaceRuntime.PlanData.class);assertEquals(List.of(5,5,5,5),p.groups().stream().map(g->g.caseIds().size()).toList());assertEquals(p.groups(),data.groups());assertEquals(20,data.caseVersions().size());verify(session,never()).addMember(any(),any(),anyLong(),anyLong());assertTrue(mockingDetails(jdbc).getInvocations().stream().noneMatch(i->i.getMethod().getName().equals("update")&&i.getArgument(0).toString().startsWith("INSERT INTO internship_groups(")));}
    @Test void subsetIsOnlySetStored(){var p=runtime.previewSelection(auth,C,id(10).toString(),selected.subList(0,7),3,1);assertEquals(List.of(3,2,2),p.groups().stream().map(g->g.caseIds().size()).toList());assertEquals(selected.subList(0,7),p.groups().stream().flatMap(g->g.caseIds().stream()).toList());}
    @Test void differentSourceScopeRejectedBeforePreviewStorage(){assertThrows(WorkspaceRuleException.class,()->runtime.previewSelection(auth,C,id(10).toString(),List.of(id(9999)),1,1));verify(jdbc,never()).update(anyString(),any(Object[].class));}
    @Test void alreadyGroupedSinceInspectionCannotPreview(){when(jdbc.queryForList(startsWith("SELECT case_id"),eq(String.class),any(Object[].class))).thenReturn(selected.subList(1,20).stream().map(UUID::toString).toList());assertThrows(WorkspaceRuleException.class,this::preview);verify(jdbc,never()).update(anyString(),any(Object[].class));}
    @Test void stateInvalidSinceInspectionCannotPreview(){doThrow(new WorkspaceRuleException(STATE_CONFLICT)).when(cases).requireMembership(auth,cohort,selected.getFirst(),1);assertThrows(WorkspaceRuleException.class,this::preview);verify(jdbc,never()).update(anyString(),any(Object[].class));}
    @Test void oldVersionCannotPreview(){assertThrows(WorkspaceRuleException.class,()->runtime.previewSelection(auth,C,id(10).toString(),selected,4,2));verify(jdbc,never()).update(anyString(),any(Object[].class));}
    @Test void deniedBeforeStorage(){doThrow(new WorkspaceRuleException(DENIED)).when(authority).requireHr(auth,cohort.scope(),null);assertThrows(WorkspaceRuleException.class,this::preview);verifyNoInteractions(ledger);}
    @Test void confirmUsesExactlyPreviewMembersAndNames(){var p=preview();var result=runtime.confirm(auth,C,id(11).toString(),p.planId(),1,List.of(new GroupName(1,"Nhóm An Toàn")));assertEquals(4,result.length);for(int i=0;i<4;i++)assertEquals(p.groups().get(i).caseIds(),result[i].caseIds());assertEquals("Nhóm An Toàn",mockingDetails(jdbc).getInvocations().stream().filter(i->i.getMethod().getName().equals("update")&&i.getArgument(0).toString().startsWith("INSERT INTO internship_groups(")).findFirst().orElseThrow().getArgument(4));verify(session,times(20)).addMember(any(),any(),eq(1L),anyLong());}
    @Test void doubleClickAndLostResponseReplayOneSet(){var p=preview();var first=runtime.confirm(auth,C,id(11).toString(),p.planId(),1,List.of());var replay=runtime.confirm(auth,C,id(11).toString(),p.planId(),1,List.of());assertArrayEquals(first,replay);verify(session,times(20)).addMember(any(),any(),eq(1L),anyLong());assertEquals(4,mockingDetails(jdbc).getInvocations().stream().filter(i->i.getMethod().getName().equals("update")&&i.getArgument(0).toString().startsWith("INSERT INTO internship_groups(")).count());}
    @Test void expiredPreviewNoGroupsWritten(){var p=preview();stored.put("expires_at",LocalDateTime.now(ZoneOffset.UTC).minusSeconds(1));assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->runtime.confirm(auth,C,id(11).toString(),p.planId(),1,List.of()));verify(session,never()).addMember(any(),any(),anyLong(),anyLong());}
    @Test void revokedBeforeConfirmNoGroupsWritten(){var p=preview();doThrow(new WorkspaceRuleException(DENIED)).when(authority).requireHr(auth,cohort.scope(),null);assertThrows(WorkspaceRuleException.class,()->runtime.confirm(auth,C,id(11).toString(),p.planId(),1,List.of()));verify(session,never()).addMember(any(),any(),anyLong(),anyLong());}
    @Test void sourceCaseVersionRecheckedInConfirm(){var p=preview();doThrow(new WorkspaceRuleException(VERSION_CONFLICT)).when(cases).requireMembership(auth,cohort,selected.getFirst(),1);assertThrows(WorkspaceRuleException.class,()->runtime.confirm(auth,C,id(11).toString(),p.planId(),1,List.of()));verify(session,never()).addMember(any(),any(),anyLong(),anyLong());}
    @Test void confirmAndSelectionPreviewRemainTransactional()throws Exception{assertNotNull(WorkspaceRuntime.class.getMethod("confirm",Authentication.class,UUID.class,String.class,UUID.class,long.class,List.class).getAnnotation(org.springframework.transaction.annotation.Transactional.class));assertNotNull(WorkspaceRuntime.class.getMethod("previewSelection",Authentication.class,UUID.class,String.class,List.class,int.class,long.class).getAnnotation(org.springframework.transaction.annotation.Transactional.class));}
}
