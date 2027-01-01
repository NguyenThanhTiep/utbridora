package vn.utbridora.auth.meetings;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class GroupMeetingOwnerTimestampRegressionTest {

    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String SCHOOL_1 = "44444444-4444-4444-8444-444444444444";
    private static final String ENT_1 = "33333333-3333-4333-8333-333333333333";
    private static final String TERM_1 = "55555555-5555-4555-8555-555555555555";

    private static Authentication auth(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void mediaUntilHandlesSqlTimestampLocalDateTimeAndFutureWindowConflict() {
        GroupConversationOwner groups = mock(GroupConversationOwner.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        GroupMeetingOwner owner = new GroupMeetingOwner(groups, authority, jdbc);

        Authentication student = auth(USER_1);
        GroupConversationOwner.Access access = new GroupConversationOwner.Access(
            "group-1", "Group 1", SCHOOL_1, ENT_1, TERM_1, true, List.of(), "GROUP");

        when(jdbc.queryForObject(contains("SELECT end_date FROM terms"), eq(Date.class), eq(TERM_1)))
            .thenReturn(Date.valueOf(LocalDate.of(2028, 6, 30)));
        when(authority.assignments(student)).thenReturn(List.of());

        when(jdbc.queryForList(contains("SELECT p.end_date,p.effective_at FROM internship_cohort_cases"), eq("group-1"), eq(USER_1)))
            .thenReturn(List.of(Map.of(
                "end_date", Date.valueOf(LocalDate.of(2028, 5, 31)),
                "effective_at", Timestamp.from(Instant.now().minusSeconds(3600)))));
        assertNotNull(owner.mediaUntil(student, access));

        when(jdbc.queryForList(contains("SELECT p.end_date,p.effective_at FROM internship_cohort_cases"), eq("group-1"), eq(USER_1)))
            .thenReturn(List.of(Map.of(
                "end_date", Date.valueOf(LocalDate.of(2028, 5, 31)),
                "effective_at", LocalDateTime.ofInstant(Instant.now().minusSeconds(3600), ZoneOffset.UTC))));
        assertNotNull(owner.mediaUntil(student, access));

        when(jdbc.queryForList(contains("SELECT p.end_date,p.effective_at FROM internship_cohort_cases"), eq("group-1"), eq(USER_1)))
            .thenReturn(List.of(Map.of(
                "end_date", Date.valueOf(LocalDate.of(2028, 5, 31)),
                "effective_at", Timestamp.from(Instant.now().plusSeconds(86400)))));
        OperationFailure futureEx = assertThrows(OperationFailure.class, () -> owner.mediaUntil(student, access));
        assertEquals(409, futureEx.status);
        assertEquals("SOURCE_WINDOW_INVALID", futureEx.code);
    }
}
