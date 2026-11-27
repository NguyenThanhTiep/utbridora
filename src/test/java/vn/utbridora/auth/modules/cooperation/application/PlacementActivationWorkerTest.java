package vn.utbridora.auth.modules.cooperation.application;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class PlacementActivationWorkerTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PlacementService placements = mock(PlacementService.class);
    private final PlacementActivationWorker worker = new PlacementActivationWorker(jdbc, placements);

    @Test
    void leavesPlacementServiceIdleWhenNoApprovedPlacementIsDue() {
        when(jdbc.queryForList(anyString())).thenReturn(List.of());

        worker.activatePending();

        verifyNoInteractions(placements);
    }

    @Test
    void defersFailedPlacementAndContinuesWithNextDuePlacement() {
        String first = "00000000-0000-4000-8000-000000000061";
        String second = "00000000-0000-4000-8000-000000000062";
        when(jdbc.queryForList(anyString())).thenReturn(List.of(
            Map.of("id", first, "version", 7),
            Map.of("id", second, "version", 9L)));
        doThrow(new IllegalStateException("State changed before activation"))
            .when(placements).activateDue(first, 7L);

        worker.activatePending();

        var attempts = inOrder(placements);
        attempts.verify(placements).activateDue(first, 7L);
        attempts.verify(placements).activateDue(second, 9L);
        verifyNoMoreInteractions(placements);
    }
}
