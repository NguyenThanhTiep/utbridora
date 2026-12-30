package vn.utbridora.auth.modules.cooperation.application;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.contracts.onboarding.TermDependencyPort;
import vn.utbridora.auth.modules.student.application.AcademicCatalogManagement;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.OrganizationMandateExecution;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.operations.WorkflowValues;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TermManagementActionRegressionTest {

    private static Authentication authFor(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void updateRejectsUnknownAndNullActionsWith400WithoutClosingTerm() throws Exception {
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
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(6)).get());

        TermManagement mgmt = new TermManagement(
            jdbc, authority, mock(AcademicCatalogManagement.class), ledger,
            List.of(t1, t3), mock(OrganizationMandateExecution.class));
        JsonNode payload = WorkflowValues.JSON.readTree("{\"expectedVersion\": 2, \"expectedMandateVersion\": 1}");

        OperationFailure unknownErr = assertThrows(OperationFailure.class,
            () -> mgmt.update(authFor("dean-1"), termId, key, payload, "PAUSE_UNKNOWN"));
        assertEquals(400, unknownErr.status);
        assertEquals("SCHEMA_VALIDATION", unknownErr.code);

        OperationFailure nullErr = assertThrows(OperationFailure.class,
            () -> mgmt.update(authFor("dean-1"), termId, key, payload, null));
        assertEquals(400, nullErr.status);
        assertEquals("SCHEMA_VALIDATION", nullErr.code);

        verify(jdbc, never()).update(contains("status='CLOSED'"), anyString());
    }
}
