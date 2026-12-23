package vn.utbridora.auth.basic;

import jakarta.servlet.FilterChain;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.utbridora.auth.audit.AuditLog;
import vn.utbridora.auth.audit.AuditRepository;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.audit.RequestIdFilter;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BasicAuditTrailTest {

    @Test
    void requestIdFilterGeneratesFreshUuidIgnoresInboundHeaderAndCleansMdc() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/health");
        request.addHeader("X-Request-ID", "forged-client-id");
        MockHttpServletResponse response = new MockHttpServletResponse();
        String[] mdcDuringChain = new String[1];

        FilterChain chain = (req, res) -> mdcDuringChain[0] = MDC.get("requestId");
        new RequestIdFilter().doFilter(request, response, chain);

        String responseId = response.getHeader("X-Request-ID");
        assertNotNull(responseId);
        assertNotEquals("forged-client-id", responseId);
        assertDoesNotThrow(() -> UUID.fromString(responseId));
        assertEquals(responseId, request.getAttribute("bridora.request_id"));
        assertEquals(responseId, mdcDuringChain[0]);
        assertNull(MDC.get("requestId"), "MDC requestId must be cleared after request finishes");
    }

    @Test
    void auditServiceValidatesUuidsAndStoresSecurityDeniedEvent() {
        AuditRepository repository = mock(AuditRepository.class);
        when(repository.save(any(AuditLog.class))).thenAnswer(inv -> inv.getArgument(0));
        AuditService service = new AuditService(repository);

        String actorId = UUID.randomUUID().toString();
        service.securityDenied(actorId, "PERMISSION_DENIED");
        verify(repository).save(argThat(log ->
            actorId.equals(log.actorId)
                && "ACCESS_DENIED".equals(log.action)
                && "DENIED".equals(log.result)
                && "PERMISSION_DENIED".equals(log.reasonCode)
                && log.requestId != null
        ));

        assertThrows(IllegalArgumentException.class, () -> service.securityDenied("not-a-uuid", "BAD_ACTOR"));
    }

    @Test
    void auditServiceEnforcesDemandAndTaxonomyMetadataAllowlists() {
        AuditRepository repository = mock(AuditRepository.class);
        when(repository.save(any(AuditLog.class))).thenAnswer(inv -> inv.getArgument(0));
        AuditService service = new AuditService(repository);

        String actorId = UUID.randomUUID().toString();
        String demandId = UUID.randomUUID().toString();
        String orgId = UUID.randomUUID().toString();

        assertDoesNotThrow(() -> service.demandChanged(actorId, demandId, orgId, "CREATE", 2L, 1L));
        assertThrows(IllegalArgumentException.class, () -> service.demandChanged(actorId, demandId, orgId, "CREATE", 1L, 2L));
        assertThrows(IllegalArgumentException.class, () -> service.taxonomyChanged(actorId, demandId, "SKILL", "CREATE", "JAVA_21", "bad-ver"));
        assertDoesNotThrow(() -> service.taxonomyChanged(actorId, demandId, "SKILL", "CREATE", "JAVA_21", "skills-v1"));
    }

    @Test
    void auditServiceRejectsUnknownWorkflowFieldsAndTranslatesFlushFailuresTo500() {
        AuditRepository repository = mock(AuditRepository.class);
        when(repository.save(any(AuditLog.class))).thenAnswer(inv -> inv.getArgument(0));
        AuditService service = new AuditService(repository);

        String actorId = UUID.randomUUID().toString();
        String resourceId = UUID.randomUUID().toString();

        assertThrows(
            IllegalArgumentException.class,
            () -> service.workflow(actorId, "MEETING_SCHEDULED", resourceId, null, Map.of("unexpectedKey", "secret"))
        );

        doThrow(new DataAccessResourceFailureException("db down")).when(repository).flush();
        OperationFailure failure = assertThrows(
            OperationFailure.class,
            () -> service.workflow(actorId, "MEETING_SCHEDULED", resourceId, null, Map.of("version", 1L, "scheduleVersion", 1L))
        );
        assertEquals(500, failure.status);
        assertEquals("AUDIT_WRITE_FAILED", failure.code);
    }
}
