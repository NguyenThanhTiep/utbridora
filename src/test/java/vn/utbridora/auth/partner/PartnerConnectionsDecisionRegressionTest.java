package vn.utbridora.auth.partner;

import java.time.*;
import java.util.*;
import java.util.function.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PartnerConnectionsDecisionRegressionTest {
    static final String USER="11111111-1111-4111-8111-111111111111", SCHOOL="22222222-2222-4222-8222-222222222222",
        ENTERPRISE="33333333-3333-4333-8333-333333333333", ID="44444444-4444-4444-8444-444444444444",
        KEY="55555555-5555-4555-8555-555555555555";
    static final Instant NOW=Instant.parse("2026-12-15T12:00:00Z");
    static class Fixture {
        final JdbcTemplate jdbc=mock(JdbcTemplate.class);
        final AuditService audit=mock(AuditService.class);
        final NetworkNotices notices=mock(NetworkNotices.class);
        final Authentication auth=new TestingAuthenticationToken(new AppPrincipal(USER,"rep@example.test",null,1L,List.of()),null,"ROLE_USER");
        final PartnerConnections service;
        final Map<String,Object> row=new LinkedHashMap<>();
        @SuppressWarnings("unchecked") Fixture() {
            PartnerAuthority authority=mock(PartnerAuthority.class);
            ConnectionReadiness readiness=mock(ConnectionReadiness.class);
            OperationLedger ledger=mock(OperationLedger.class);
            when(ledger.execute(any(),eq(Map.class),any(Supplier.class),any(Function.class)))
                .thenAnswer(i->((Supplier<?>)i.getArgument(2)).get());
            service=spy(new PartnerConnections(jdbc,authority,readiness,ledger,audit,Clock.fixed(NOW,ZoneOffset.UTC),notices));
            when(readiness.enabled()).thenReturn(true);when(authority.current(auth)).thenReturn(USER);
            row.putAll(Map.of("id",ID,"school_id",SCHOOL,"enterprise_id",ENTERPRISE,"sender_id",SCHOOL,
                "receiver_id",ENTERPRISE,"state","PENDING","version",1L,"submission_no",1,"data_json","{}","policy_version","NET-CONNECTION-1"));
            row.put("created_at",LocalDateTime.ofInstant(NOW.minusSeconds(3600),ZoneOffset.UTC));
            row.put("expires_at",LocalDateTime.ofInstant(NOW.plusSeconds(86400),ZoneOffset.UTC));
            row.put("last_reason",null);row.put("previous_request_id",null);
            when(jdbc.queryForList(contains("FROM network_connections WHERE id=?"),eq(ID))).thenAnswer(i->List.of(row));
            doAnswer(i->{if(((String)i.getArgument(0)).startsWith("UPDATE network_connections SET state="))row.put("state",i.getArgument(1));return 1;})
                .when(jdbc).update(anyString(),any(Object[].class));
            doNothing().when(service).event(anyMap(),anyString(),any(),any(),any());
            doNothing().when(service).notify(anyMap(),anyString(),anyString());
        }
        Map<String,Object> input(String value, boolean present) {
            var data=new LinkedHashMap<String,Object>();data.put("expectedVersion",1);data.put("reason","Reviewed response");
            if(present)data.put("decision",value);return data;
        }
        Map<String,Object> respond(String decision, boolean present) {
            return service.command(auth,ENTERPRISE,ID,KEY,"RESPONSE",PartnerJson.tree(input(decision,present)));
        }
        boolean cooldownWritten() {return mockingDetails(jdbc).getInvocations().stream().anyMatch(i->i.getMethod().getName().equals("update")&&i.getArgument(0).toString().contains("declined_until"));}
        void rejectedWithoutWrites(String decision, boolean present) {
            OperationFailure failure=assertThrows(OperationFailure.class,()->respond(decision,present));
            assertEquals(400,failure.status);assertEquals("SCHEMA_VALIDATION",failure.code);
            assertEquals("PENDING",row.get("state"));assertFalse(cooldownWritten());
            assertTrue(mockingDetails(jdbc).getInvocations().stream().noneMatch(i->i.getMethod().getName().equals("update")&&i.getArgument(0).toString().startsWith("UPDATE network_connections SET state=")));
            verifyNoInteractions(audit,notices);verify(service,never()).event(anyMap(),anyString(),any(),any(),any());
            verify(service,never()).notify(anyMap(),anyString(),anyString());
        }
    }
    @ParameterizedTest @NullAndEmptySource @ValueSource(strings={"HOLD","accept"," DECLINE","DECLINE ","UNKNOWN"})
    void malformedDecisionNeverTransitionsOrAppliesCooldown(String decision) {new Fixture().rejectedWithoutWrites(decision,true);}
    @Test void missingDecisionDoesNotBecomeAnImplicitDecline() {new Fixture().rejectedWithoutWrites(null,false);}
    @ParameterizedTest @ValueSource(strings={"ACCEPT","REQUEST_INFO","DECLINE"})
    void validDecisionsStillTransitionAndOnlyDeclineAppliesCooldown(String decision) {
        var f=new Fixture();var expected=Map.of("ACCEPT","ACCEPTED","REQUEST_INFO","NEEDS_INFORMATION","DECLINE","DECLINED").get(decision);
        assertEquals(expected,f.respond(decision,true).get("state"));
        assertEquals(decision.equals("DECLINE"),f.cooldownWritten());
        verify(f.service).event(anyMap(),eq(decision.equals("ACCEPT")?"ACCEPTED":decision),eq(USER),eq(ENTERPRISE),eq("Reviewed response"));
        verify(f.service).notify(anyMap(),eq(SCHOOL),anyString());
    }
}
