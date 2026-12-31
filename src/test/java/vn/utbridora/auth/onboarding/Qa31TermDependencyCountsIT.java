package vn.utbridora.auth.onboarding;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import vn.utbridora.auth.modules.internship.application.OnboardingTermDependencies;

import static org.junit.jupiter.api.Assertions.assertEquals;

class Qa31TermDependencyCountsIT {
    private static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
        .withPassword(UUID.randomUUID().toString());
    private static JdbcTemplate jdbc;
    private static ImportTermDependencies imports;
    private static OnboardingTermDependencies cases;

    @BeforeAll
    static void createSchema() {
        MYSQL.start();
        jdbc = new JdbcTemplate(new DriverManagerDataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword()));
        jdbc.execute("CREATE TABLE student_import_jobs (term_id VARCHAR(36), state VARCHAR(32), preview_expires_at DATETIME(6))");
        jdbc.execute("CREATE TABLE internship_cases (term_id VARCHAR(36), state VARCHAR(32))");
        imports = new ImportTermDependencies(jdbc);
        cases = new OnboardingTermDependencies(jdbc);
    }

    @AfterAll
    static void closeDatabase() {
        MYSQL.stop();
    }

    @BeforeEach
    void clearSeed() {
        jdbc.update("DELETE FROM student_import_jobs");
        jdbc.update("DELETE FROM internship_cases");
    }

    @Test
    void TD01_emptyTermReturnsZeroByOwner() {
        assertEquals("T1_IMPORT", imports.owner());
        assertEquals("T3", cases.owner());
        assertEquals(Map.of("imports", 0L), imports.counts("A"));
        assertEquals(Map.of("cases", 0L), cases.counts("A"));
    }

    @Test
    void TD02_countsOnlyActiveImportJobs() {
        assertImportState("VALIDATING", 1L);
        assertImportState("PROCESSING", 1L);
        assertImportState("COMPLETED", 0L);
    }

    @Test
    void TD03_onlyLivePreviewBlocksClosure() {
        jdbc.update("""
            INSERT INTO student_import_jobs VALUES
            ('A','PREVIEW_READY',UTC_TIMESTAMP(6)+INTERVAL 1 HOUR),
            ('A','PREVIEW_READY',UTC_TIMESTAMP(6)-INTERVAL 1 HOUR),
            ('A','PREVIEW_READY',NULL)
            """);
        assertEquals(Map.of("imports", 1L), imports.counts("A"));
    }

    @Test
    void TD04_countsAreScopedToRequestedTerm() {
        job("B", "PROCESSING");
        studentCase("B", "IN_PROGRESS");
        assertEquals(Map.of("imports", 0L), imports.counts("A"));
        assertEquals(Map.of("cases", 0L), cases.counts("A"));
        assertEquals(Map.of("imports", 1L), imports.counts("B"));
        assertEquals(Map.of("cases", 1L), cases.counts("B"));
    }

    @Test
    void TD05_countsOnlyOpenInternshipCases() {
        assertCaseState("WAITING_START", 1L);
        assertCaseState("IN_PROGRESS", 1L);
        assertCaseState("COMPLETED", 0L);
        assertCaseState("TERMINATED", 0L);
        assertCaseState("CANCELLED", 0L);
    }

    private void assertImportState(String state, long expected) {
        jdbc.update("DELETE FROM student_import_jobs");
        job("A", state);
        assertEquals(Map.of("imports", expected), imports.counts("A"), state);
    }

    private void assertCaseState(String state, long expected) {
        jdbc.update("DELETE FROM internship_cases");
        studentCase("A", state);
        assertEquals(Map.of("cases", expected), cases.counts("A"), state);
    }

    private void job(String term, String state) {
        jdbc.update("INSERT INTO student_import_jobs VALUES (?, ?, NULL)", term, state);
    }

    private void studentCase(String term, String state) {
        jdbc.update("INSERT INTO internship_cases VALUES (?, ?)", term, state);
    }
}
