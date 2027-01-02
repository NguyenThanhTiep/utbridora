package vn.utbridora.auth.modules.internship.infrastructure;

import java.sql.ResultSet;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.context.request.*;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.cooperation.port.OrganizationSchoolVerificationPort;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Executes the real selected grant/parent-chain/current-group/handover implementation.
 * JDBC and owner ports contain synthetic fixtures only; no policy methods are stubbed. */
class WorkspaceAuthorityReviewScopeTest {
    private static final UUID ENTERPRISE=id(1), SCHOOL=id(2), TERM=id(3), OLD_GROUP=id(4), NEW_GROUP=id(5),
            CASE_A=id(6), CASE_B=id(7), TASK=id(8), STUDENT=id(9);
    private static final String COORD=id(10).toString(), HR=id(11).toString(), MENTOR=id(12).toString(),
            HISTORICAL_HR=id(13).toString(), COORD_USER=id(20).toString(), HR_USER=id(21).toString(),
            MENTOR_USER=id(22).toString(), STAFF_USER=id(23).toString(), DELEGATION=id(24).toString();
    private static final LocalDateTime GRANT_FROM=LocalDate.now(ZoneOffset.UTC).minusDays(1).atStartOfDay(), GRANT_UNTIL=GRANT_FROM.plusDays(60);
    private final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    private final SchoolDelegationAccess delegations=mock(SchoolDelegationAccess.class);
    private final TermReferencePort terms=mock(TermReferencePort.class);
    private final OrganizationSchoolVerificationPort verification=mock(OrganizationSchoolVerificationPort.class);
    private final Map<String,Map<String,Object>> grants=new HashMap<>();
    private UUID currentGroup=OLD_GROUP;
    private boolean handover, identityCurrent=true;
    private String handoverHr=HR;
    private final Authentication actor=auth(MENTOR_USER);
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class,call->{
        String method=call.getMethod().getName();
        if(method.equals("query")) {
            String grantId=call.getArgument(2);var row=grants.get(grantId);
            if(row==null)return List.of();
            var rs=mock(ResultSet.class,read->{String key=read.getArgument(0);
                return switch(read.getMethod().getName()) {
                    case "getString" -> row.get(key)==null?null:row.get(key).toString();
                    case "getBoolean" -> Boolean.TRUE.equals(row.get(key));
                    case "getLong" -> 1L;
                    case "getObject" -> row.get(key);
                    default -> RETURNS_DEFAULTS.answer(read);
                };});
            RowMapper<?> mapper=call.getArgument(1);return List.of(mapper.mapRow(rs,0));
        }
        if(method.equals("queryForList")) {
            String sql=call.getArgument(0);
            if(sql.contains("internship_mentor_handovers"))return handover?List.of(handoverHr):List.of();
            if(sql.contains("internship_cohort_cases"))return currentGroup.toString().equals(call.getArgument(3))?List.of(CASE_A.toString()):List.of();
            throw new AssertionError("Unexpected list query");
        }
        if(method.equals("queryForObject")) {
            String sql=call.getArgument(0);
            if(sql.contains("internship_cohort_cases"))return currentGroup.toString().equals(call.getArgument(2))?1:0;
            return 1;
        }
        if(Set.of("update","batchUpdate","execute").contains(method))throw new AssertionError("Authority must not write data");
        return RETURNS_DEFAULTS.answer(call);
    });
    private final WorkspaceAuthority authority=new WorkspaceAuthority(jdbc,core,delegations,terms,verification);

    @BeforeEach void setup() {
        grants.put(COORD,grant(COORD,"COORDINATOR",COORD_USER,null,STAFF_USER,null,null));
        grants.get(COORD).put("school_delegation_id",DELEGATION);
        grants.put(HR,grant(HR,"HR",HR_USER,COORD,COORD_USER,null,null));
        grants.put(HISTORICAL_HR,grant(HISTORICAL_HR,"HR",HR_USER,COORD,COORD_USER,null,null));
        grants.put(MENTOR,grant(MENTOR,"MENTOR",MENTOR_USER,HR,HR_USER,OLD_GROUP,CASE_A));
        when(core.isSelf(any(),anyString())).thenAnswer(call->identityCurrent);
        when(core.currentSubject(anyString())).thenAnswer(call->Optional.of(auth(call.getArgument(0))));
        when(core.holdOrganization(any(),anyString(),any(),anyString())).thenReturn(true);
        when(delegations.currentAssignment(anyString(),anyString(),anyString(),anyString(),anyString())).thenReturn(true);
        when(verification.get(any(),eq(ENTERPRISE.toString()),eq(SCHOOL.toString()))).thenReturn(new OrganizationSchoolVerificationPort.Success(
                new OrganizationSchoolVerificationPort.SchoolVerificationView(ENTERPRISE.toString(),SCHOOL.toString(),id(30).toString(),"APPROVED",1L,Instant.now().minusSeconds(100),true)));
        var request=new MockHttpServletRequest();request.addHeader("X-Context-Assignment-Id",MENTOR);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        TransactionSynchronizationManager.setActualTransactionActive(true);
    }
    @AfterEach void cleanup(){RequestContextHolder.resetRequestAttributes();TransactionSynchronizationManager.clear();}

    @Test void currentGroupAndCaseUseTheSameRuleForTaskAndContentFreeScope() {
        assertTrue(allowed(CASE_A));assertEquals(authority.canReadTask(actor,scope(),task(),CASE_A),allowed(CASE_A));
    }
    @Test void anotherCaseInTheSameGroupIsNotCoveredByACaseScopedGrant(){assertFalse(allowed(CASE_B));}
    @Test void groupWideGrantCoversAnotherCurrentCase(){grants.get(MENTOR).put("case_id",null);assertTrue(allowed(CASE_B));}
    @Test void movingTheCaseRevokesTheOldGroupMentor(){currentGroup=NEW_GROUP;grants.get(MENTOR).put("case_id",null);assertFalse(allowed(CASE_A));}
    @Test void newGroupMentorNeedsExplicitHandoverForTheHistoricalTask(){moveMentor();assertFalse(allowed(CASE_A));}
    @Test void validExplicitHandoverSurvivesTheTaskOriginalGroup(){moveMentor();handover=true;assertTrue(allowed(CASE_A));assertTrue(authority.canReadTask(actor,scope(),task(),CASE_A));}
    @Test void aRevokedHistoricalHandoverGrantCannotAuthorizeTheTask(){moveMentor();handover=true;handoverHr=HISTORICAL_HR;grants.get(HISTORICAL_HR).put("active",false);assertFalse(allowed(CASE_A));}
    @Test void expiredMentorDoesNotReachTheTask(){grants.get(MENTOR).put("valid_until",LocalDateTime.now(ZoneOffset.UTC).minusSeconds(1));assertFalse(allowed(CASE_A));}
    @ParameterizedTest @ValueSource(strings={"HR","COORDINATOR"})
    void revokedParentChainDoesNotReachTheTask(String kind){grants.get(kind.equals("HR")?HR:COORD).put("active",false);assertFalse(allowed(CASE_A));}
    @Test void staleIdentityDoesNotReachTheTask(){identityCurrent=false;assertFalse(allowed(CASE_A));}
    @Test void aDifferentEnterpriseScopeCannotReuseTheGrant(){assertFalse(authority.canReadTaskGroup(actor,new WorkspaceScope(id(999),SCHOOL,TERM),OLD_GROUP,CASE_A));}

    private void moveMentor(){currentGroup=NEW_GROUP;grants.get(MENTOR).put("group_id",NEW_GROUP.toString());}
    private boolean allowed(UUID caseId){return authority.canReadTaskGroup(actor,scope(),OLD_GROUP,caseId);}
    private WorkspaceScope scope(){return new WorkspaceScope(ENTERPRISE,SCHOOL,TERM);}
    private InternshipTask task(){return new InternshipTask(new TaskDto(TASK,OLD_GROUP,"Synthetic task","Synthetic description",Instant.now().plusSeconds(60),TaskPriority.NORMAL,false,1L,
            List.of(new AssignmentDto(id(40),CASE_A,STUDENT,AssignmentState.SUBMITTED,3L,id(41)))));}
    private static Map<String,Object> grant(String id,String kind,String user,String parent,String grantor,UUID group,UUID caseId){
        var row=new HashMap<String,Object>();row.put("id",id);row.put("kind",kind);row.put("user_id",user);row.put("parent_assignment_id",parent);row.put("granted_by",grantor);
        row.put("enterprise_org_id",ENTERPRISE.toString());row.put("school_org_id",SCHOOL.toString());row.put("term_id",TERM.toString());
        row.put("group_id",group==null?null:group.toString());row.put("case_id",caseId==null?null:caseId.toString());row.put("active",true);row.put("invitation_accepted",true);
        // Equal intervals keep every child within its parent grant.
        row.put("valid_from",GRANT_FROM);row.put("valid_until",GRANT_UNTIL);
        row.put("decision_ref","SYNTHETIC");return row;
    }
    private static Authentication auth(String user){return new TestingAuthenticationToken(new AppPrincipal(user,"fixture@synthetic.test",null,1,List.of()),null,"ROLE_ENTERPRISE");}
    private static UUID id(long value){return new UUID(0,value);}
}
