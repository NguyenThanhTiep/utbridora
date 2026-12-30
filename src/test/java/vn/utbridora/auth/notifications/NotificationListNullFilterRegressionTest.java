package vn.utbridora.auth.notifications;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class NotificationListNullFilterRegressionTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final NotificationAccess access = mock(NotificationAccess.class);
    final NotificationService service = new NotificationService(jdbc, access, mock(NotificationTargets.class));
    final Authentication auth = mock(Authentication.class);

    @Test void authenticationRunsBeforeEvenInvalidStateValidation() {
        var denied = new OperationFailure(401, "UNAUTHENTICATED", "Login", null);
        when(access.self(auth)).thenThrow(denied);
        assertSame(denied, assertThrows(OperationFailure.class, () -> service.list(auth, null, null, null, null, null, null, 20)));
        verifyNoInteractions(jdbc);
    }
    @ParameterizedTest @ValueSource(strings = {"all", "read", "unread"})
    void nullOptionalFiltersPreserveEachValidReadState(String state) {
        when(access.self(auth)).thenReturn("user");
        var result = service.list(auth, state, null, null, null, null, null, 20);
        assertTrue(result.content().isEmpty());
        assertNull(result.nextCursor());
        assertEquals(0L, result.unreadCount());
        var sql = ArgumentCaptor.forClass(String.class);
        var args = ArgumentCaptor.forClass(Object[].class);
        verify(jdbc).queryForList(sql.capture(), args.capture());
        assertTrue(sql.getValue().contains("recipient_id=?"));
        assertEquals(List.of("user", 21), Arrays.asList(args.getValue()));
        if (!state.equals("all")) assertTrue(sql.getValue().contains(state.equals("read") ? "read_at IS NOT NULL" : "read_at IS NULL"));
    }
    @Test void suppliedFiltersStillBindTrimmedSearchAndCategory() {
        when(access.self(auth)).thenReturn("user");
        service.list(auth, "all", "cooperation", null, null, "  query  ", null, 10);
        var sql = ArgumentCaptor.forClass(String.class);
        var args = ArgumentCaptor.forClass(Object[].class);
        verify(jdbc).queryForList(sql.capture(), args.capture());
        assertTrue(sql.getValue().contains("category=?"));
        assertTrue(sql.getValue().contains("LOCATE(?,title)"));
        assertEquals(List.of("user", "cooperation", "query", "query", 11), Arrays.asList(args.getValue()));
    }
}
