package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.ai.AiTestConnections;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class WeeklyDraftRegressionTest {
    private static final UUID CASE=UUID.fromString("00000000-0000-4000-8000-000000000001");
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final TestingAuthenticationToken student=new TestingAuthenticationToken(new AppPrincipal("synthetic-student","student@synthetic.test",null,1,List.of()),null,"ROLE_STUDENT");
    private AiWorkflowAssistService service() {
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(CASE.toString()),eq("synthetic-student"))).thenReturn(List.of(Map.of("id",CASE.toString())));
        return new AiWorkflowAssistService(jdbc,mock(AiReviewDraftAccess.class),AiTestConnections.disabled(), org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
    }
    @Test void currentCompletedStateWithoutTimestampedHistoryMustNotClaimWorkInSelectedWeek() {
        var service=service();
        when(jdbc.queryForList(contains("FROM internship_task_assignments"),eq(CASE.toString()),eq("synthetic-student")))
            .thenReturn(List.of(Map.of("title","Unproven completion","state","COMPLETED","due_at",java.sql.Timestamp.from(Instant.now().plusSeconds(86400)))));
        var draft=service.weeklyReportDraft(student,CASE);
        assertTrue(draft.completedWork().isBlank(),"A current state/deadline cannot establish activity in this week");
    }
    @Test void emptyWeekMustNotInventAchievementsOrAnAssumedStableProgress() {
        var draft=service().weeklyReportDraft(student,CASE);
        assertTrue(draft.completedWork().isBlank(),"No event means no invented achievement");
        assertTrue(draft.difficulties().isBlank(),"No event does not establish stable progress");
    }
}
