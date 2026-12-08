package vn.utbridora.auth.audit;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PlacementEffectiveTimeAuditTest {
    @Test
    void effectiveTimeChangeDoesNotAddAnUnapprovedAuditAction() {
        assertFalse(WorkflowAuditRegistry.ACTIONS.containsKey("PLACEMENT_EFFECTIVE_TIME_CHANGED"));
        assertThrows(IllegalArgumentException.class,
                () -> AuditAction.valueOf("PLACEMENT_EFFECTIVE_TIME_CHANGED"));
    }
}
