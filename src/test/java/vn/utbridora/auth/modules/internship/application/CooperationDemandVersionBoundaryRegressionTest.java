package vn.utbridora.auth.modules.internship.application;

import java.net.URI;
import java.sql.ResultSet;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.cooperation.application.CooperationService;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandInput;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository.StoredDemand;
import vn.utbridora.auth.modules.internship.api.GradeDtos.PublishEvaluation;
import vn.utbridora.auth.modules.internship.infrastructure.GradeAccess;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore;
import vn.utbridora.auth.modules.matching.semantic.SemanticHttpClient;
import vn.utbridora.auth.modules.matching.semantic.SemanticProtocol;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService.SubmitPreference;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort.OpportunityRef;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import vn.utbridora.auth.student.StudentTermLinkService;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CooperationDemandVersionBoundaryRegressionTest {
    private static final long MAX=9_007_199_254_740_991L;
    private static final String USER_1="11111111-1111-4111-8111-111111111111", SCHOOL_1="22222222-2222-4222-8222-222222222222",
        ENT_1="33333333-3333-4333-8333-333333333333", TERM_1="44444444-4444-4444-8444-444444444444",
        KEY_1="66666666-6666-4666-8666-666666666666", COOP_1="88888888-8888-4888-8888-888888888888",
        DEM_1="99999999-9999-4999-8999-999999999999";
    private static Authentication auth(String userId) {
        return new TestingAuthenticationToken(new AppPrincipal(userId,"rep@example.test",null,1L,List.of()),null,"ROLE_USER");
    }
    record Fixture(CooperationService service,JdbcTemplate jdbc,DemandRepository demands,Authentication auth,AuditService audit) {
        CooperationService.Reopen request(){return new CooperationService.Reopen(1L,"REOPEN_FIX");}
        CooperationService.CooperationDto reopen(){return service.reopen(auth,ENT_1,COOP_1,KEY_1,request());}
    }
    @SuppressWarnings("unchecked")
    private static Fixture fixture(long version) {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        DemandRepository demands = mock(DemandRepository.class);
        DemandReferencePort refs = mock(DemandReferencePort.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        SchoolDelegationAccess scope = mock(SchoolDelegationAccess.class);
        OperationLedger ledger = mock(OperationLedger.class);
        AuditService audit = mock(AuditService.class);
        StudentTermLinkService studentTerms = mock(StudentTermLinkService.class);

        CooperationService service = new CooperationService(jdbc, demands, refs, core, scope, ledger, audit, studentTerms);
        Authentication ent = auth(USER_1);

        when(core.holdOrganization(ent, ENT_1, Role.ENTERPRISE, "enterprise:cooperation:submit")).thenReturn(true);
        when(jdbc.queryForList(contains("SELECT demand_id FROM cooperations"), eq(String.class), eq(COOP_1)))
            .thenReturn(List.of(DEM_1));
        when(jdbc.queryForList(contains("SELECT id FROM demands"), eq(String.class), eq(DEM_1)))
            .thenReturn(List.of(DEM_1));
        when(jdbc.query(contains("SELECT * FROM cooperations WHERE id=?"), any(RowMapper.class), eq(COOP_1)))
            .thenAnswer(inv -> {
                RowMapper<?> mapper = inv.getArgument(1);
                ResultSet rs = mock(ResultSet.class);
                when(rs.getString("id")).thenReturn(COOP_1);
                when(rs.getString("demand_id")).thenReturn(DEM_1);
                when(rs.getString("school_org_id")).thenReturn(SCHOOL_1);
                when(rs.getString("enterprise_org_id")).thenReturn(ENT_1);
                when(rs.getString("term_id")).thenReturn(TERM_1);
                when(rs.getString("state")).thenReturn("REJECTED");
                when(rs.getInt("submission_no")).thenReturn(1);
                when(rs.getLong("version")).thenReturn(1L);
                when(rs.getTimestamp("submitted_at")).thenReturn(null);
                when(rs.getString("decision_ref")).thenReturn("DEC-1");
                return List.of(mapper.mapRow(rs, 0));
            });
        when(ledger.execute(any(), eq(CooperationService.CooperationDto.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        when(demands.lifecycleUnlocked(DEM_1)).thenReturn(true);
        StoredDemand maxDemand = new StoredDemand(DEM_1, ENT_1, "READY", version, 1L, "hash",
            new DemandInput(SCHOOL_1, TERM_1, "Reopened demand", 1, "Development internship", "Remote", "Mentoring", Instant.parse("2027-01-01T00:00:00Z"), new vn.utbridora.auth.modules.cooperation.domain.DemandModels.RequiredCriteria(List.of("CS"), List.of(), new vn.utbridora.auth.modules.cooperation.domain.DemandModels.DateRange(java.time.LocalDate.of(2027,2,1),java.time.LocalDate.of(2027,5,1))), List.of(), "academic-1", "taxonomy-1"), Instant.now(), Instant.now(), null, COOP_1);
        when(demands.findLocked(DEM_1, ENT_1)).thenReturn(Optional.of(maxDemand), Optional.of(new StoredDemand(DEM_1, ENT_1, "DRAFT", version < MAX ? version + 1 : version, 1L, "hash", maxDemand.data(), Instant.now(), Instant.now(), null, COOP_1)));

        return new Fixture(service,jdbc,demands,ent,audit);
    }
    @Test void exhaustedDemandVersionProducesConflictBeforeAnyMutation() {
        for(long version:new long[]{MAX-1,MAX,MAX+1,Long.MAX_VALUE}) {
            var f=fixture(version);var error=assertThrows(OperationFailure.class,f::reopen,"stored version="+version);
            assertEquals(409,error.status);assertEquals("VERSION_CONFLICT",error.code);
            assertTrue(mockingDetails(f.jdbc()).getInvocations().stream().noneMatch(i->i.getMethod().getName().equals("update")));
            verify(f.demands(),never()).addRevision(any(),any(),any(),any());verifyNoInteractions(f.audit());
        }
    }
    @Test void lastWritableIncrementRemainsPermittedAndPersistsTheExactVersion() {
        var f=fixture(MAX-2);assertDoesNotThrow(f::reopen);
        verify(f.jdbc()).update(eq("UPDATE demands SET state=?,version=?,updated_at=UTC_TIMESTAMP(6) WHERE id=?"),eq("DRAFT"),eq(MAX-1),eq(DEM_1));
        verify(f.demands()).addRevision(any(),any(),eq(USER_1),eq("UPDATE"));
        verify(f.audit()).demandChanged(USER_1,DEM_1,ENT_1,"UPDATE",MAX-1,1L);
    }
}
