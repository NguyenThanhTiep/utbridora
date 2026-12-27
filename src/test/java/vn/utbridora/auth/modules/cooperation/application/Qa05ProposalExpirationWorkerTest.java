package vn.utbridora.auth.modules.cooperation.application;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Qa05ProposalExpirationWorkerTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final ProposalService proposals = mock(ProposalService.class);
    final ProposalExpirationWorker worker = new ProposalExpirationWorker(jdbc, proposals);

    @Test void selectsOnlyExpiredUnplacedReservationsInBoundedBatch() {
        when(jdbc.queryForList(anyString(), eq(String.class))).thenReturn(List.of());
        worker.sweep();
        var query = ArgumentCaptor.forClass(String.class);
        verify(jdbc).queryForList(query.capture(), eq(String.class));
        assertTrue(query.getValue().contains("i.placement_id IS NULL"));
        assertTrue(query.getValue().contains("i.reservation_until<=UTC_TIMESTAMP(6)"));
        assertTrue(query.getValue().contains("'RESERVED','INVITED','ACCEPTED','SHARED','ENTERPRISE_ACCEPTED'"));
        assertTrue(query.getValue().contains("DISTINCT b.cooperation_id"));
        assertTrue(query.getValue().contains("LIMIT 50"));
        verifyNoInteractions(proposals);
    }

    @Test void oneConcurrentFailureDoesNotBlockFollowingCooperation() {
        when(jdbc.queryForList(anyString(), eq(String.class))).thenReturn(List.of("first", "second", "third"));
        when(proposals.expireReservations("second")).thenThrow(new IllegalStateException("concurrent owner"));
        assertDoesNotThrow(worker::sweep);
        var order = inOrder(proposals);
        order.verify(proposals).expireReservations("first");
        order.verify(proposals).expireReservations("second");
        order.verify(proposals).expireReservations("third");
        order.verifyNoMoreInteractions();
    }
}

