package vn.utbridora.auth.partner;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.files.FileReadPort;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PartnerProfilesWebsiteUriRegressionTest {

    private static final Instant NOW = Instant.parse("2026-12-31T09:00:00Z");
    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String ORG_1 = "22222222-2222-4222-8222-222222222222";
    private static final String KEY_1 = "88888888-8888-4888-8888-888888888888";
    private static final String PROFILE_1 = "99999999-9999-4999-8999-999999999999";

    @Test
    @SuppressWarnings("unchecked")
    void malformedWebsiteContactReturns422OperationFailure() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);
        when(ledger.execute(any(), eq(Map.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());

        PartnerProfiles profiles = new PartnerProfiles(
            jdbc, authority, mock(DirectoryReadBudget.class), mock(FileReadPort.class),
            ledger, mock(AuditService.class), Clock.fixed(NOW, ZoneOffset.UTC));
        ReflectionTestUtils.setField(profiles, "enabled", true);
        ReflectionTestUtils.setField(profiles, "references", mock(PartnerReferences.class));

        TestingAuthenticationToken rep = new TestingAuthenticationToken(
            new AppPrincipal(USER_1, USER_1 + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        rep.setAuthenticated(true);
        when(authority.current((Authentication) rep)).thenReturn(USER_1);
        when(jdbc.queryForList(contains("FROM partner_profiles WHERE organization_id=?"), eq(ORG_1)))
            .thenReturn(List.of(Map.of("id", PROFILE_1, "organization_id", ORG_1, "draft_version", 1L)));

        Map<String, Object> draftData = new LinkedHashMap<>(PartnerProfiles.blankDraft());
        draftData.put("contacts", List.of(Map.of("kind", "WEBSITE", "value", "https://bad host/path", "label", "Main Site")));
        JsonNode input = PartnerJson.tree(Map.of("expectedVersion", 1, "data", draftData));

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> profiles.save(rep, ORG_1, KEY_1, input));
        assertEquals(422, ex.status);
    }
}
