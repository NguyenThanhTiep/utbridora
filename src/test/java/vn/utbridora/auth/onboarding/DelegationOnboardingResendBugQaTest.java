package vn.utbridora.auth.onboarding;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.authorization.SchoolDelegationManagement;
import vn.utbridora.auth.authorization.SchoolDelegationService;
import vn.utbridora.auth.authorization.SchoolMandateDelegation;
import vn.utbridora.auth.files.FileStorage;
import vn.utbridora.auth.modules.student.application.AcademicCatalogService;
import vn.utbridora.auth.modules.student.port.StudentRosterProvisionPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.tokens.InvitationClaims;

class DelegationOnboardingResendBugQaTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static Authentication authOf(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new AppPrincipal(userId, "staff@utbridora.vn", "Staff Actor", 1L, List.of()),
            null,
            List.of()
        );
    }

    @Test
    void bug01_schoolMandateDelegationIssueMustAuthorizeBeforeProbingMissingTerm() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        when(jdbc.queryForList(eq("SELECT * FROM terms WHERE id=?"), anyString())).thenReturn(List.of());
        when(authority.mandate(any(), any(), eq("school:delegation:root_issue"), any()))
            .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "Không có quyền.", null));

        var delegation = new SchoolMandateDelegation(
            jdbc, authority, mock(OperationLedger.class), mock(SchoolDelegationService.class));
        var payload = JSON.readTree("{\"expectedMandateVersion\":1,\"subjectUserId\":\"" + UUID.randomUUID() + "\"}");

        var ex = assertThrows(OperationFailure.class, () -> delegation.issue(
            null,
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            payload
        ), "issue() must reject unauthenticated/unauthorized caller before querying terms table to prevent term existence oracle");
        assertTrue(ex.status == 401 || ex.status == 403,
            "Expected 401/403 authorization failure before term lookup, got HTTP " + ex.status + " (" + ex.code + ")");
    }

    @Test
    void unauthenticatedDelegationMustNotReadTermEvenWhenIdIsValid() {
        var jdbc = mock(JdbcTemplate.class);
        var authority = mock(OrganizationAuthority.class);
        var delegation = new SchoolMandateDelegation(
            jdbc, authority, mock(OperationLedger.class), mock(SchoolDelegationService.class));
        var caller = UsernamePasswordAuthenticationToken.unauthenticated("guest", null);
        var payload = JSON.readTree("{\"expectedMandateVersion\":1}");

        var error = assertThrows(OperationFailure.class, () -> delegation.issue(
            caller, UUID.randomUUID().toString(), UUID.randomUUID().toString(), payload));
        assertEquals(401, error.status);
        assertEquals("SESSION_EXPIRED", error.code);
        verifyNoInteractions(jdbc, authority);
    }

    @Test
    void bug02_schoolMandateDelegationIssueShouldMapInactiveTermTo409StateConflictNotEmptyResultException() {
        String termId = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String actorId = UUID.randomUUID().toString();
        String subjectId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        when(jdbc.queryForList(eq("SELECT * FROM terms WHERE id=?"), eq(termId)))
            .thenReturn(List.of(Map.of("id", termId, "school_org_id", schoolId)));
        when(authority.mandate(any(), eq(schoolId), eq("school:delegation:root_issue"), eq(1L)))
            .thenReturn(Map.of("id", UUID.randomUUID().toString(), "version", 1L));
        when(jdbc.queryForList(eq("SELECT id FROM users WHERE id=? FOR UPDATE"), eq(subjectId)))
            .thenReturn(List.of(Map.of("id", subjectId)));
        when(jdbc.queryForMap(eq("SELECT * FROM terms WHERE id=? AND status='ACTIVE' FOR SHARE"), eq(termId)))
            .thenThrow(new EmptyResultDataAccessException(1));

        var delegation = new SchoolMandateDelegation(
            jdbc, authority, mock(OperationLedger.class), mock(SchoolDelegationService.class));
        var payload = JSON.readTree("{\"expectedMandateVersion\":1,\"subjectUserId\":\"" + subjectId + "\"}");

        var ex = assertThrows(OperationFailure.class, () -> delegation.issue(
            authOf(actorId), termId, UUID.randomUUID().toString(), payload
        ), "issue() must map inactive term query failure to OperationFailure(409, STATE_CONFLICT), not uncaught EmptyResultDataAccessException");
        assertEquals(409, ex.status);
    }

    @Test
    void bug03_schoolDelegationManagementDetailMustRejectUnauthenticatedCallerBeforeServiceRead() {
        SchoolDelegationService service = mock(SchoolDelegationService.class);
        String missingDelegationId = UUID.randomUUID().toString();
        when(service.read(missingDelegationId))
            .thenThrow(new OperationFailure(404, "RESOURCE_NOT_FOUND", "Không tìm thấy.", null));

        var management = new SchoolDelegationManagement(
            mock(JdbcTemplate.class),
            mock(AuthorizationPolicy.class),
            mock(SchoolDelegationAccess.class),
            service
        );

        var ex = assertThrows(OperationFailure.class,
            () -> management.detail(null, false, missingDelegationId),
            "detail() with admin=false must validate authentication before calling service.read(id)");
        assertEquals(401, ex.status);
        verify(service, never()).read(anyString());
    }

    @Test
    void bug04_organizationJsonValidateUriShouldRejectSchemeRelativeUriWithIllegalArgumentNotNpe() {
        var schema = JSON.readTree("{\"type\":\"string\",\"format\":\"uri\"}");
        var schemeRelative = JSON.readTree("\"//example.com/resource\"");

        assertThrows(IllegalArgumentException.class,
            () -> OrganizationJson.validate(schemeRelative, schema),
            "OrganizationJson.validate() must reject scheme-relative URI '//example.com/resource' with IllegalArgumentException, not NullPointerException");
    }

    @Test
    @SuppressWarnings("unchecked")
    void bug05_studentActivationResendShouldReturn404InsteadOfEmptyResultWhenLockedRowDisappears() {
        String jobId = UUID.randomUUID().toString();
        String rowId = UUID.randomUUID().toString();
        String key = UUID.randomUUID().toString();
        String schoolId = UUID.randomUUID().toString();
        String actorId = UUID.randomUUID().toString();
        String claimId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        InvitationClaims claims = mock(InvitationClaims.class);
        OperationLedger ledger = mock(OperationLedger.class);
        StudentImportService importService = mock(StudentImportService.class);

        var job = new StudentImportService.Job(
            jobId, schoolId, UUID.randomUUID().toString(), actorId, actorId, 1L,
            UUID.randomUUID().toString(), 1L, "COMPLETED", 1L, "a".repeat(64),
            "v1", 1L, Instant.parse("2027-01-01T00:00:00Z"), 1, 1,
            null, 0L, null, null, null
        );
        when(importService.authorized(any(), eq(jobId))).thenReturn(job);
        when(jdbc.queryForList(eq("SELECT claim_id FROM student_import_rows WHERE id=? AND job_id=?"), eq(rowId), eq(jobId)))
            .thenReturn(List.of(Map.of("claim_id", claimId)));
        when(ledger.execute(any(), eq(StudentImportContracts.ResendAccepted.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        when(claims.lock(claimId)).thenReturn(new InvitationClaims.Claim(
            claimId, "sv@utbridora.vn", "ROSTER", schoolId, "r1", null, null, null,
            "PENDING", 1L, 1L, "tok-1", null
        ));
        when(jdbc.queryForList(eq("SELECT status FROM users WHERE email=? FOR UPDATE"), eq(String.class), eq("sv@utbridora.vn")))
            .thenReturn(List.of("PENDING_ACTIVATION"));
        when(jdbc.queryForMap(eq("SELECT row_state,version FROM student_import_rows WHERE id=? AND job_id=? FOR UPDATE"), eq(rowId), eq(jobId)))
            .thenThrow(new EmptyResultDataAccessException(1));

        var runtime = new StudentImportRuntime(
            jdbc,
            mock(SchoolDelegationAccess.class),
            mock(AuthorizationPolicy.class),
            mock(TermReferencePort.class),
            mock(AcademicCatalogService.class),
            mock(StudentRosterProvisionPort.class),
            claims,
            ledger,
            mock(AuditService.class),
            Clock.fixed(Instant.parse("2026-12-31T15:00:00Z"), ZoneOffset.UTC),
            mock(FileStorage.class)
        );

        var resend = new StudentActivationResend(importService, runtime);
        var ex = assertThrows(OperationFailure.class, () -> resend.resend(
            authOf(actorId), jobId, rowId, key, new StudentImportContracts.ResendActivation(1L, 1L)
        ), "resend() must map missing FOR UPDATE import row to OperationFailure(404), not uncaught EmptyResultDataAccessException");
        assertEquals(404, ex.status);
        assertEquals("RESOURCE_NOT_FOUND", ex.code);
    }
}
