package vn.utbridora.auth.modules.cooperation.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.student.StudentTermLinkService;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CooperationServiceListPropagationRegressionTest {

    @Test
    @SuppressWarnings("unchecked")
    void listPropagates503And401FromScopeCheckInsteadOfHidingRows() {
        String schoolId = UUID.randomUUID().toString();
        String termId = UUID.randomUUID().toString();
        String coopId = UUID.randomUUID().toString();
        String demandId = UUID.randomUUID().toString();
        String entId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(contains("SELECT id FROM cooperations"), eq(String.class), any(), any(), any(), any(), any(), any(), any()))
            .thenReturn(List.of(coopId));
        var dto = new CooperationService.CooperationDto(
            coopId, demandId, schoolId, entId, termId, "SUBMITTED", 1, 1L, Instant.now(), null);
        when(jdbc.query(contains("SELECT * FROM cooperations WHERE id=?"), any(RowMapper.class), eq(coopId)))
            .thenReturn(List.of(dto));

        SchoolDelegationAccess scope = mock(SchoolDelegationAccess.class);
        Authentication auth = mock(Authentication.class);
        doNothing().when(scope).require(auth, schoolId, termId, "cooperation:school:review");

        CooperationService service = new CooperationService(
            jdbc, mock(DemandRepository.class), mock(DemandReferencePort.class),
            mock(AuthorizationPolicy.class), scope, mock(OperationLedger.class),
            mock(AuditService.class), mock(StudentTermLinkService.class));

        // 503 during per-row check must propagate
        doThrow(new OperationFailure(503, "DEPENDENCY_UNAVAILABLE", "down", null))
            .when(scope).require(auth, schoolId, termId, "cooperation:school:review");
        // Allow initial header check to pass, fail per-row check
        doNothing().doThrow(new OperationFailure(503, "DEPENDENCY_UNAVAILABLE", "down", null))
            .when(scope).require(auth, schoolId, termId, "cooperation:school:review");

        OperationFailure err503 = assertThrows(OperationFailure.class,
            () -> service.list(auth, schoolId, true, termId, null, 0, 20));
        assertEquals(503, err503.status);

        // 401 during per-row check must propagate
        doNothing().doThrow(new OperationFailure(401, "SESSION_EXPIRED", "expired", null))
            .when(scope).require(auth, schoolId, termId, "cooperation:school:review");

        OperationFailure err401 = assertThrows(OperationFailure.class,
            () -> service.list(auth, schoolId, true, termId, null, 0, 20));
        assertEquals(401, err401.status);
    }
}
