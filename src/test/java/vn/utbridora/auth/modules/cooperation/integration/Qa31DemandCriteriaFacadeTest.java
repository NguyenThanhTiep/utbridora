package vn.utbridora.auth.modules.cooperation.integration;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandCriteriaSnapshot;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.FieldError;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.modules.cooperation.integration.DemandCriteriaFacade.DomainError;
import vn.utbridora.auth.modules.cooperation.integration.DemandCriteriaFacade.ReadRequest;
import vn.utbridora.auth.modules.cooperation.integration.DemandCriteriaFacade.Success;
import vn.utbridora.auth.modules.cooperation.integration.DemandCriteriaPort.Purpose;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class Qa31DemandCriteriaFacadeTest {
    private final DemandCriteriaPort port = mock(DemandCriteriaPort.class);
    private final DemandCriteriaFacade facade = new DemandCriteriaFacade(port);
    private final ActorContext actor = ActorContext.fromAuthenticatedWorkflow(
        new UsernamePasswordAuthenticationToken(
            new AppPrincipal("00000000-0000-4000-8000-000000000001","test@example.invalid",null,1,List.of()),
            null,List.of()), "00000000-0000-4000-8000-000000000002");
    private final ReadRequest request = new ReadRequest("demand", 7L, Purpose.NOMINATE);

    @Test
    void DF01_missingActorSkipsProvider() {
        assertEquals(new DomainError("SESSION_EXPIRED", List.of(), null), facade.read(null, request));
        verifyNoInteractions(port);
    }

    @Test
    void DF02_missingRequestOrPurposeSkipsProvider() {
        var expected = new DomainError("SCHEMA_VALIDATION", List.of(), null);
        assertEquals(expected, facade.read(actor, null));
        assertEquals(expected, facade.read(actor, new ReadRequest("demand", 7L, null)));
        verifyNoInteractions(port);
    }

    @Test
    void DF03_passesExactContextAndKeepsSnapshot() {
        var snapshot = mock(DemandCriteriaSnapshot.class);
        when(port.read(actor.authentication(), actor.organizationId(), "demand", 7L, Purpose.NOMINATE))
            .thenReturn(snapshot);
        assertSame(snapshot, ((Success) facade.read(actor, request)).value());
        verify(port).read(actor.authentication(), actor.organizationId(), "demand", 7L, Purpose.NOMINATE);
        verifyNoMoreInteractions(port);
    }

    @Test
    void DF04_preservesFieldErrorsWithoutRetryHint() {
        var fields = List.of(new FieldError("criteria", "INVALID_VALUE", "synthetic detail"));
        when(port.read(actor.authentication(), actor.organizationId(), "demand", 7L, Purpose.NOMINATE))
            .thenThrow(new DemandFailure(422, "INVALID_CRITERIA", "invalid", fields));
        assertEquals(new DomainError("INVALID_CRITERIA", fields, null), facade.read(actor, request));
    }

    @Test
    void DF05_mapsInProgressToOneSecondRetry() {
        when(port.read(actor.authentication(), actor.organizationId(), "demand", 7L, Purpose.NOMINATE))
            .thenThrow(new DemandFailure(409, "REQUEST_IN_PROGRESS", "in progress"));
        assertEquals(new DomainError("REQUEST_IN_PROGRESS", List.of(), 1), facade.read(actor, request));
    }
}
