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

class GradeVersionSemanticBugQaTest {

    private static final long MAX_SAFE_VERSION = 9_007_199_254_740_991L;
    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String SCHOOL_1 = "22222222-2222-4222-8222-222222222222";
    private static final String ENT_1 = "33333333-3333-4333-8333-333333333333";
    private static final String TERM_1 = "44444444-4444-4444-8444-444444444444";
    private static final String OPP_1 = "55555555-5555-4555-8555-555555555555";
    private static final String KEY_1 = "66666666-6666-4666-8666-666666666666";
    private static final String PREF_1 = "77777777-7777-4777-8777-777777777777";
    private static final String COOP_1 = "88888888-8888-4888-8888-888888888888";
    private static final String DEM_1 = "99999999-9999-4999-8999-999999999999";

    private static Authentication auth(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void gradeServicePublishRejectsUnauthenticatedCallerWith401BeforeDatabaseLookup() {
        GradeAccess access = mock(GradeAccess.class);
        JdbcEvaluationStore evaluations = mock(JdbcEvaluationStore.class);
        GradeService service = new GradeService(access, evaluations, mock(JdbcTemplate.class),
            mock(OperationLedger.class), mock(AuditService.class), mock(SchoolRosterVisibilityAdapter.class));

        UUID evalId = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        when(evaluations.find(evalId, false)).thenReturn(null);

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> service.publish(null, evalId, KEY_1, new PublishEvaluation(1L, "DEC-01")));

        assertEquals(401, ex.status,
            "BUG GradeService.java:31 (change): unauthenticated publish() calls root(id,false) before authentication check, leaking 404 RESOURCE_NOT_FOUND instead of 401 SESSION_EXPIRED");
        assertEquals("SESSION_EXPIRED", ex.code);
    }

    @Test
    @SuppressWarnings("unchecked")
    void studentPreferenceSubmitAtMaxSafeVersionShouldReturn409VersionConflictNot400SchemaValidation() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        StudentOpportunityPort opportunities = mock(StudentOpportunityPort.class);
        MembershipRepository memberships = mock(MembershipRepository.class);
        AuthorizationPolicy authorization = mock(AuthorizationPolicy.class);
        StudentTermScopePort studentTerms = mock(StudentTermScopePort.class);
        SchoolDelegationAccess schoolAccess = mock(SchoolDelegationAccess.class);
        SchoolRosterVisibilityAdapter roster = mock(SchoolRosterVisibilityAdapter.class);
        OperationLedger ledger = mock(OperationLedger.class);
        AuditService audit = mock(AuditService.class);

        StudentPreferenceService service = new StudentPreferenceService(
            jdbc, opportunities, memberships, authorization, studentTerms, schoolAccess, roster, ledger, audit);

        Authentication student = auth(USER_1);
        Instant now = Instant.now();
        when(opportunities.publishedForStudent(student, OPP_1)).thenReturn(Optional.of(
            new OpportunityRef(OPP_1, SCHOOL_1, ENT_1, TERM_1, now.minusSeconds(3600), now.plusSeconds(3600), 1L)));
        when(studentTerms.schoolOfLinkedTerm(USER_1, TERM_1)).thenReturn(Optional.of(SCHOOL_1));
        when(authorization.hasOrganization(student, SCHOOL_1, Role.STUDENT, "student:preference:self:manage")).thenReturn(true);
        when(ledger.execute(any(), eq(StudentPreferenceService.PreferenceView.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        when(jdbc.queryForList(contains("SELECT preference_id FROM student_preferences"), eq(String.class), eq(USER_1), eq(OPP_1), eq(TERM_1)))
            .thenReturn(List.of(PREF_1));
        when(jdbc.query(contains("SELECT * FROM student_preferences WHERE preference_id=? FOR UPDATE"), any(RowMapper.class), eq(PREF_1)))
            .thenAnswer(inv -> {
                RowMapper<?> mapper = inv.getArgument(1);
                ResultSet rs = mock(ResultSet.class);
                when(rs.getString("preference_id")).thenReturn(PREF_1);
                when(rs.getString("student_user_id")).thenReturn(USER_1);
                when(rs.getString("school_org_id")).thenReturn(SCHOOL_1);
                when(rs.getString("term_id")).thenReturn(TERM_1);
                when(rs.getString("opportunity_id")).thenReturn(OPP_1);
                when(rs.getInt("intent_version")).thenReturn(1);
                when(rs.getLong("version")).thenReturn(MAX_SAFE_VERSION);
                when(rs.getString("status")).thenReturn("WITHDRAWN");
                when(rs.getString("message")).thenReturn("old");
                when(rs.getObject(eq("created_at"), eq(java.time.LocalDateTime.class))).thenReturn(java.time.LocalDateTime.of(2026, 12, 1, 0, 0));
                when(rs.getObject(eq("withdrawn_at"), eq(java.time.LocalDateTime.class))).thenReturn(java.time.LocalDateTime.of(2026, 12, 2, 0, 0));
                when(rs.getObject(eq("reviewed_at"), eq(java.time.LocalDateTime.class))).thenReturn(null);
                when(rs.getString("reviewed_by_user_id")).thenReturn(null);
                return List.of(mapper.mapRow(rs, 0));
            });

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> service.submit(student, KEY_1, new SubmitPreference("SUBMIT", OPP_1, "re-submit", 1)));

        assertEquals(409, ex.status,
            "BUG StudentPreferenceService.java:149: calling version(current.version()+1) at MAX_SAFE_VERSION throws 400 SCHEMA_VALIDATION instead of 409 VERSION_CONFLICT");
        assertEquals("VERSION_CONFLICT", ex.code);
    }

    @Test
    @SuppressWarnings("unchecked")
    void cooperationReopenAtDemandMaxSafeVersionShouldReturn409VersionConflictNot400SchemaValidation() {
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
        StoredDemand maxDemand = new StoredDemand(DEM_1, ENT_1, "READY", MAX_SAFE_VERSION, 1L, "hash",
            mock(DemandInput.class), Instant.now(), Instant.now(), null, COOP_1);
        when(demands.findLocked(DEM_1, ENT_1)).thenReturn(Optional.of(maxDemand));

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> service.reopen(ent, ENT_1, COOP_1, KEY_1, new CooperationService.Reopen(1L, "REOPEN_FIX")));

        assertEquals(409, ex.status,
            "BUG CooperationService.java:244 (ready): calling version(d.version()+1) at MAX_SAFE_VERSION throws 400 SCHEMA_VALIDATION instead of 409 VERSION_CONFLICT");
        assertEquals("VERSION_CONFLICT", ex.code);
    }

    @Test
    void semanticHttpClientNullTemplateShouldThrowIllegalArgumentExceptionNotNullPointerException() {
        String token = "A".repeat(40);
        String revision = "0123456789abcdef0123456789abcdef01234567";
        Throwable thrown = assertThrows(Throwable.class,
            () -> new SemanticHttpClient(URI.create("https://ai.internal"), token, revision, Duration.ofSeconds(5), null));

        assertInstanceOf(IllegalArgumentException.class, thrown,
            "BUG SemanticHttpClient.java:27: Set.of(TEMPLATE, ADVISORY_TEMPLATE).contains(null) throws NullPointerException instead of IllegalArgumentException");
    }

    @Test
    void semanticHttpClientSchemeRelativeBaseUriShouldThrowIllegalArgumentExceptionNotNullPointerException() {
        String token = "A".repeat(40);
        String revision = "0123456789abcdef0123456789abcdef01234567";
        Throwable thrown = assertThrows(Throwable.class,
            () -> new SemanticHttpClient(URI.create("//localhost:8000"), token, revision, Duration.ofSeconds(5), SemanticProtocol.TEMPLATE));

        assertInstanceOf(IllegalArgumentException.class, thrown,
            "BUG SemanticHttpClient.java:29: Set.of(\"http\",\"https\").contains(base.getScheme()) throws NullPointerException on scheme-relative URI //localhost:8000 instead of IllegalArgumentException");
    }
}
