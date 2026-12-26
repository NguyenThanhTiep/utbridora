package vn.utbridora.auth.screening;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.authorization.AccountSecurityPort;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ScreeningUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";
    private static final String U3 = "33333333-3333-4333-8333-333333333333";

    @Test
    void screeningOptionsLabelAllBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ScreeningStore store = new ScreeningStore(jdbc, mock(ScreeningAuthority.class),
            mock(vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort.class),
            mock(vn.utbridora.auth.operations.OperationLedger.class), mock(vn.utbridora.auth.audit.AuditService.class));
        var options = new ScreeningOptions(store, mock(CollaborationPageCursors.class),
            mock(ScreeningOwner.class), mock(AuthorizationPolicy.class), mock(ScreeningCases.class));

        when(jdbc.queryForObject(contains("CONCAT(e.name"), eq(String.class), any(), any())).thenReturn("Ent · School");

        Map<String, Object> withCoop = new HashMap<>();
        withCoop.put("school_org_id", U1);
        withCoop.put("enterprise_org_id", U2);
        withCoop.put("cooperation_id", U3);
        assertEquals("Ent · School · Đợt 33333333", options.label(withCoop));

        Map<String, Object> shortId = new HashMap<>();
        shortId.put("school_org_id", U1);
        shortId.put("enterprise_org_id", U2);
        shortId.put("id", "ABC");
        assertEquals("Ent · School · Đợt ABC", options.label(shortId));

        Map<String, Object> nullRef = new HashMap<>();
        nullRef.put("school_org_id", U1);
        nullRef.put("enterprise_org_id", U2);
        nullRef.put("id", null);
        assertEquals("Ent · School", options.label(nullRef));
    }

    @Test
    void screeningPlansAttachAllBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ScreeningStore store = spy(new ScreeningStore(jdbc, mock(ScreeningAuthority.class),
            mock(vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort.class),
            mock(vn.utbridora.auth.operations.OperationLedger.class), mock(vn.utbridora.auth.audit.AuditService.class)));
        doNothing().when(store).event(any(), any(), any(), any(), anyLong(), any(), any());
        doNothing().when(store).transition(any(), any(), any(), any(), any(), any());
        var plans = new ScreeningPlans(store, mock(AccountSecurityPort.class));

        // plan == null -> NPE
        assertThrows(NullPointerException.class, () -> plans.attach(null, 1L, U1));

        // empty requirements -> insert + ATTACHED
        when(jdbc.queryForList(contains("FROM screening_requirements"), eq(U1))).thenReturn(List.of());
        plans.attach(U2, 1L, U1);
        verify(jdbc).update(startsWith("INSERT INTO screening_requirements"), eq(U1), eq(U2), eq(1L), eq(U2));

        // existing same plan -> no-op
        when(jdbc.queryForList(contains("FROM screening_requirements"), eq(U1)))
            .thenReturn(List.of(Map.of("required_plan_id", U2, "version", 1L)));
        plans.attach(U2, 1L, U1);

        // existing different plan, old case null -> update + REPLACED
        Map<String, Object> diffNoCase = new HashMap<>();
        diffNoCase.put("required_plan_id", U3);
        diffNoCase.put("current_case_id", null);
        diffNoCase.put("version", 2L);
        when(jdbc.queryForList(contains("FROM screening_requirements"), eq(U1))).thenReturn(List.of(diffNoCase));
        plans.attach(U2, 1L, U1);

        // existing different plan, old case already CANCELLED -> no transition
        Map<String, Object> diffCancelled = new HashMap<>(diffNoCase);
        diffCancelled.put("current_case_id", U3);
        when(jdbc.queryForList(contains("FROM screening_requirements"), eq(U1))).thenReturn(List.of(diffCancelled));
        doReturn(Map.of("state", "CANCELLED"), Map.of("state", "INVITED")).when(store).screenCase(U3);
        plans.attach(U2, 1L, U1);
        verify(store, never()).transition(any(), any(), any(), any(), any(), any());

        // existing different plan, old case active -> transition + update
        plans.attach(U2, 1L, U1);
        verify(store, times(1)).transition(isNull(), any(), eq("CANCELLED"), eq("PLAN_REPLACED"), eq("PLAN_REPLACED"), eq(U2));
    }
}
