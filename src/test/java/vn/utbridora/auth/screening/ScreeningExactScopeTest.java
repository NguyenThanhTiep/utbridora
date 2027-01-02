package vn.utbridora.auth.screening;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.audit.AuditService;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ScreeningExactScopeTest {
    final String id=UUID.randomUUID().toString(),enterprise=UUID.randomUUID().toString(),school=UUID.randomUUID().toString();
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);final ScreeningAuthority authority=mock(ScreeningAuthority.class);
    final ScreeningStore store=spy(new ScreeningStore(jdbc,authority,mock(ScreeningSourcePort.class),mock(OperationLedger.class),mock(AuditService.class)));
    final Authentication actor=mock(Authentication.class);final ScreeningOptions options=new ScreeningOptions(store,mock(CollaborationPageCursors.class),mock(ScreeningOwner.class),mock(AuthorizationPolicy.class));
    Map<String,Object> cooperation;
    @BeforeEach void setup(){cooperation=new HashMap<>(Map.of("id",id,"enterprise_org_id",enterprise,"school_org_id",school,"state","APPROVED","term_status","ACTIVE"));doReturn(cooperation).when(store).cooperation(id);}
    @Test void exactScopeReusesOwnerMandateAndCreatesNothing(){when(authority.findMandate(actor,enterprise,school,"SCREENING_MANAGE")).thenReturn(Optional.of(Map.of()));var result=options.scopeOption(actor,id);assertEquals(id,result.get("cooperationId"));assertEquals(true,result.get("canManage"));verify(jdbc,never()).update(anyString(),any(Object[].class));verifyNoInteractions(store.ledger,store.audit,store.source);}
    @Test void missingMandateIsNotFound(){assertThrows(OperationFailure.class,()->options.scopeOption(actor,id));verifyNoInteractions(jdbc,store.ledger,store.audit,store.source);}
    @Test void nonApprovedCooperationIsRejected(){cooperation.put("state","SUBMITTED");assertThrows(OperationFailure.class,()->options.scopeOption(actor,id));verifyNoInteractions(authority,jdbc,store.ledger);}
    @Test void closedTermIsRejected(){cooperation.put("term_status","CLOSED");assertThrows(OperationFailure.class,()->options.scopeOption(actor,id));verifyNoInteractions(authority,jdbc,store.ledger);}
}
