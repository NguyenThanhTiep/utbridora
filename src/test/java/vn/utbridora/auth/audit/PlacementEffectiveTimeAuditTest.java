package vn.utbridora.auth.audit;

import java.util.Set;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PlacementEffectiveTimeAuditTest {
    @Test
    void effectiveTimeAuditHasAnAllowlistedPlacementSchema() {
        assertEquals(new WorkflowAuditRegistry.Spec("placement", Set.of(
                "termId", "previousEffectiveAt", "effectiveAt", "placementVersion", "operationId")),
                WorkflowAuditRegistry.ACTIONS.get("PLACEMENT_EFFECTIVE_TIME_CHANGED"));
        assertEquals(AuditAction.PLACEMENT_EFFECTIVE_TIME_CHANGED,
                AuditAction.valueOf("PLACEMENT_EFFECTIVE_TIME_CHANGED"));
    }
}
