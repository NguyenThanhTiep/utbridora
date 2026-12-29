package vn.utbridora.auth.modules.cooperation.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.onboarding.TermDependencyPort;
import vn.utbridora.auth.files.FileBindingChecks;
import vn.utbridora.auth.modules.cooperation.api.CooperationDtos.DecisionType;
import vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationDecision;
import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.domain.EnterpriseVerification;
import vn.utbridora.auth.modules.cooperation.domain.VerificationState;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationHistoryRepository;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationRepository;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationTaxCheckStore;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.Found;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.TaxpayerStatus;
import vn.utbridora.auth.modules.student.application.AcademicCatalogManagement;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.OrganizationMandateExecution;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.organization.OrganizationRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.StudentTermLinkService;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

class CooperationTaxVerificationBugQaTest {

    private static Authentication authFor(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void taxAssessmentEngineDoesNotReturnMatchedActiveWhenCompanyNameAndAddressAreNull() {
        TaxAuthorityLookupPort lookup = mock(TaxAuthorityLookupPort.class);
        Instant now = Instant.parse("2026-12-30T08:00:00Z");
        when(lookup.lookup("0100109106")).thenReturn(new Found(
                "0100109106", "CONG TY CO PHAN CONG NGHE ABC", "123 Le Loi, Q1, TP.HCM",
                "Cuc Thue TP.HCM", TaxpayerStatus.ACTIVE, "Dang hoat dong", "mock-provider", now));

        TaxAssessmentEngine engine = new TaxAssessmentEngine(lookup, Clock.fixed(now, ZoneOffset.UTC));
        TaxAssessmentView view = engine.assess("0100109106", null, null);

        assertNotEquals(TaxAssessmentView.Verdict.MATCHED_ACTIVE, view.verdict(),
                "Tax assessment with null company name and address must not falsely claim MATCHED_ACTIVE");
    }

    @Test
    void verificationServiceDecideHandlesNullMissingFieldsWith422NotNpe() {
        VerificationRepository records = mock(VerificationRepository.class);
        UserRepository users = mock(UserRepository.class);
        OperationLedger ledger = mock(OperationLedger.class);
        String schoolId = UUID.randomUUID().toString();
        String verId = UUID.randomUUID().toString();
        String key = UUID.randomUUID().toString();
        String reviewerId = UUID.randomUUID().toString();

        UserAccount user = new UserAccount();
        user.id = reviewerId;
        user.status = AccountStatus.ACTIVE;
        user.securityVersion = 1L;
        when(users.findByIdForUpdate(reviewerId)).thenReturn(Optional.of(user));

        EnterpriseVerification row = new EnterpriseVerification();
        row.id = verId;
        row.schoolOrgId = schoolId;
        row.enterpriseOrgId = UUID.randomUUID().toString();
        row.state = VerificationState.SUBMITTED;
        row.version = 1L;
        when(records.findByIdForUpdate(verId)).thenReturn(Optional.of(row));
        when(ledger.execute(any(), eq(vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationView.class), any(), any()))
                .thenAnswer(inv -> {
                    Supplier<?> fn = inv.getArgument(2);
                    return fn.get();
                });

        VerificationService service = new VerificationService(
                records, mock(VerificationHistoryRepository.class), mock(OrganizationRepository.class),
                users, mock(AuthorizationPolicy.class), mock(SchoolDelegationAccess.class),
                ledger, mock(FileBindingChecks.class), mock(AuditService.class), mock(VerificationTaxCheckStore.class));

        VerificationDecision decisionWithNullFields = new VerificationDecision(
                1L, DecisionType.REQUEST_INFO, "MISSING_DOCS", "REF-1", null);

        OperationFailure ex = assertThrows(OperationFailure.class,
                () -> service.decide(authFor(reviewerId), schoolId, verId, key, decisionWithNullFields),
                "decide() with null missingFields must throw OperationFailure(422), not NullPointerException");
        assertEquals(422, ex.status);
    }

    @Test
    void demandServiceReadForSchoolChecksAuthBeforeLookupOracleAndRejectsNegativeExpectedVersion() {
        DemandRepository repo = mock(DemandRepository.class);
        SchoolDelegationAccess schoolAccess = mock(SchoolDelegationAccess.class);
        when(repo.findForSchool(anyString())).thenReturn(Optional.empty());

        DemandService service = new DemandService(
                repo, mock(DemandReferencePort.class), mock(AuthorizationPolicy.class),
                mock(UserRepository.class), mock(AuditService.class), mock(OperationLedger.class),
                schoolAccess, true);

        DemandFailure ex = assertThrows(DemandFailure.class,
                () -> service.readForSchool(null, UUID.randomUUID().toString(), -5L),
                "Unauthenticated readForSchool must fail with 401 before leaking 404 demand existence oracle");
        assertEquals(401, ex.status(), "Expected 401 unauthorized before 404 lookup oracle");
        verifyNoInteractions(repo);
    }

    @Test
    @SuppressWarnings("unchecked")
    void cooperationServiceListPropagates503Or401InsteadOfSwallowingAllOperationFailures() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        SchoolDelegationAccess scope = mock(SchoolDelegationAccess.class);
        String schoolId = UUID.randomUUID().toString();
        String coopId = UUID.randomUUID().toString();
        String termId = UUID.randomUUID().toString();
        Authentication auth = authFor("staff-1");

        // Initial top-level check succeeds, per-row term check throws 503 DEPENDENCY_UNAVAILABLE
        doNothing().when(scope).require(auth, schoolId, null, "cooperation:school:review");
        doThrow(new OperationFailure(503, "DEPENDENCY_UNAVAILABLE", "db down", null))
                .when(scope).require(auth, schoolId, termId, "cooperation:school:review");

        when(jdbc.queryForList(contains("SELECT id FROM cooperations"), eq(String.class), any(Object[].class)))
                .thenReturn(List.of(coopId));
        CooperationService.CooperationDto dto = new CooperationService.CooperationDto(
                coopId, UUID.randomUUID().toString(), schoolId, UUID.randomUUID().toString(),
                termId, "SUBMITTED", 1, 1L, Instant.now(), null);
        when(jdbc.query(contains("FROM cooperations WHERE id=?"), any(RowMapper.class), eq(coopId)))
                .thenReturn(List.of(dto));

        CooperationService service = new CooperationService(
                jdbc, mock(DemandRepository.class), mock(DemandReferencePort.class),
                mock(AuthorizationPolicy.class), scope, mock(OperationLedger.class),
                mock(AuditService.class), mock(StudentTermLinkService.class));

        OperationFailure ex = assertThrows(OperationFailure.class,
                () -> service.list(auth, schoolId, true, null, null, 0, 20, null),
                "CooperationService.list must propagate 503/401 OperationFailure instead of silently hiding rows");
        assertEquals(503, ex.status);
    }

    @Test
    void termManagementUpdateRejectsUnknownActionInsteadOfSilentlyClosingTerm() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);
        TermDependencyPort t1 = mock(TermDependencyPort.class);
        TermDependencyPort t3 = mock(TermDependencyPort.class);
        when(t1.owner()).thenReturn("T1_IMPORT");
        when(t1.counts(anyString())).thenReturn(Map.of());
        when(t3.owner()).thenReturn("T3");
        when(t3.counts(anyString())).thenReturn(Map.of());

        String termId = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String key = UUID.randomUUID().toString();
        Map<String, Object> activeTerm = Map.of(
                "id", termId, "school_org_id", schoolId, "term_code", "2026-2027-HK1",
                "start_date", "2026-09-01", "end_date", "2027-01-31", "status", "ACTIVE", "version", 2L);
        when(jdbc.queryForList(contains("FROM terms WHERE id=?"), eq(termId))).thenReturn(List.of(activeTerm));
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(termId))).thenReturn(0L);
        when(authority.command(eq(ledger), anyString(), eq(schoolId), anyString(), eq(key), any(), any()))
                .thenAnswer(inv -> {
                    Supplier<?> fn = inv.getArgument(6);
                    return fn.get();
                });

        TermManagement mgmt = new TermManagement(
                jdbc, authority, mock(AcademicCatalogManagement.class), ledger,
                List.of(t1, t3), mock(OrganizationMandateExecution.class));
        JsonNode payload = WorkflowValues.JSON.readTree("{\"expectedVersion\": 2, \"expectedMandateVersion\": 1}");

        OperationFailure ex = assertThrows(OperationFailure.class,
                () -> mgmt.update(authFor("dean-1"), termId, key, payload, "PAUSE_UNKNOWN"),
                "Unknown action in TermManagement.update must be rejected with 400 instead of silently closing the ACTIVE term");
        assertEquals(400, ex.status);
        verify(jdbc, never()).update(contains("status='CLOSED'"), anyString());
    }
}
