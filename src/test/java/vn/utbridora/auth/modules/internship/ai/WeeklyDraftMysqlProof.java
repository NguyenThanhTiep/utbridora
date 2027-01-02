package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.ai.G2bMysqlFixture;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;

/** Selected explicitly with -Dtest, not by normal unit or production integration discovery. */
class WeeklyDraftMysqlProof {
    private static JdbcTemplate jdbc;
    private UUID c=UUID.randomUUID(),task=UUID.randomUUID(),assignment=UUID.randomUUID(),student=UUID.randomUUID();
    @BeforeAll static void schema() {
        jdbc=G2bMysqlFixture.connect();
        // Minimal read fixture with the existing physical names/types. No production schema is used.
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_cases(id VARCHAR(36) PRIMARY KEY,student_user_id VARCHAR(36))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_tasks(id VARCHAR(36) PRIMARY KEY,title VARCHAR(200),description TEXT,group_id VARCHAR(36),due_at DATETIME(6),priority VARCHAR(16),late_allowed BOOLEAN,version BIGINT)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_task_assignments(id VARCHAR(36) PRIMARY KEY,task_id VARCHAR(36),case_id VARCHAR(36),student_user_id VARCHAR(36),state VARCHAR(32),version BIGINT,current_submission_id VARCHAR(36),UNIQUE(task_id,case_id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS audit_logs(id VARCHAR(36) PRIMARY KEY,resource_id VARCHAR(36),resource_type VARCHAR(80),action VARCHAR(90),result VARCHAR(20),created_at DATETIME(6),metadata_json JSON)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_submissions(id VARCHAR(36) PRIMARY KEY,assignment_id VARCHAR(36),version_no INT,submitted_at DATETIME(6),UNIQUE(assignment_id,version_no))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS internship_submission_reviews(id VARCHAR(36) PRIMARY KEY,submission_id VARCHAR(36) UNIQUE,reviewed_version_no INT,verdict VARCHAR(32),created_at DATETIME(6))");
    }
    @BeforeEach void ownRows() {
        jdbc.update("INSERT INTO internship_cases VALUES (?,?)",c.toString(),student.toString());
        jdbc.update("INSERT INTO internship_tasks(id,title) VALUES (?,?)",task.toString(),"Synthetic long task");
        jdbc.update("INSERT INTO internship_task_assignments(id,task_id,case_id,student_user_id,state,version) VALUES (?,?,?,?,?,?)",assignment.toString(),task.toString(),c.toString(),student.toString(),"COMPLETED",5);
    }
    private AiWorkflowAssistService.WeeklyDraftResponse draft(String week) {
        var auth=new TestingAuthenticationToken(new AppPrincipal(student.toString(),"student@synthetic.test",null,1,List.of()),null,"ROLE_STUDENT");
        return new WeeklyDraftTimeline(jdbc,Clock.systemUTC()).draft(auth,c,LocalDate.parse(week));
    }
    private void audit(String action,String at,String metadata) {jdbc.update("INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?)",UUID.randomUUID().toString(),assignment.toString(),"task_assignment",action,"SUCCESS",LocalDateTime.ofInstant(Instant.parse(at),ZoneOffset.UTC),metadata);}
    @Test void actualMysqlQueryPartitionsAssignmentStartSubmissionAndReviewAcrossWeeks() {
        audit("TASK_ASSIGNED","2026-12-14T01:00:00Z","{}");
        audit("TASK_UPDATED","2026-12-15T01:00:00Z","{\"toStatus\":\"IN_PROGRESS\"}");
        String submission=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO internship_submissions VALUES (?,?,?,?)",submission,assignment.toString(),1,LocalDateTime.parse("2026-12-20T16:59:59.999999"));
        jdbc.update("INSERT INTO internship_submission_reviews VALUES (?,?,?,?,?)",UUID.randomUUID().toString(),submission,1,"ACCEPT",LocalDateTime.parse("2026-12-20T17:00:00"));
        var first=draft("2026-12-14");var second=draft("2026-12-21");
        assertEquals(3,first.eventCount());assertFalse(first.completedWork().contains("chấp nhận"));assertTrue(first.dataComplete());
        assertEquals(1,second.eventCount());assertTrue(second.completedWork().contains("chấp nhận"));
        System.out.println("G2B_F02_MYSQL selectedWeekEvents=3 neighborWeekEvents=1 historicalBoundary=PASS");
    }
    @Test void missingHistoryAndEmptyWeekStayEmptyEvenWhenCurrentStateIsCompleted() {
        var result=draft("2026-12-28");assertEquals(0,result.eventCount());assertTrue(result.completedWork().isBlank());assertFalse(result.dataComplete());
    }
    @Test void foreignStudentCannotReadAnyOfTheseEvents() {
        var intruder=new TestingAuthenticationToken(new AppPrincipal(UUID.randomUUID().toString(),"other@synthetic.test",null,1,List.of()),null,"ROLE_STUDENT");
        assertThrows(vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.class,()->new WeeklyDraftTimeline(jdbc,Clock.systemUTC()).draft(intruder,c,LocalDate.parse("2026-12-14")));
    }
}
