package vn.utbridora.auth.modules.cooperation.integration;

import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.MySQLContainer;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class Qa31ApprovedRelationshipIT {
    private static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
        .withPassword(UUID.randomUUID().toString());
    private static JdbcTemplate jdbc;
    private static JdbcPlacementRead reader;
    private static TransactionTemplate transaction;

    @BeforeAll
    static void createSchema() {
        MYSQL.start();
        var data = new DriverManagerDataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword());
        jdbc = new JdbcTemplate(data);
        transaction = new TransactionTemplate(new DataSourceTransactionManager(data));
        jdbc.execute("""
            CREATE TABLE cooperations (id BIGINT AUTO_INCREMENT PRIMARY KEY,
            school_org_id VARCHAR(36), enterprise_org_id VARCHAR(36), term_id VARCHAR(36), state VARCHAR(32))
            """);
        jdbc.execute("""
            CREATE TABLE placements (id BIGINT AUTO_INCREMENT PRIMARY KEY,
            school_org_id VARCHAR(36), enterprise_org_id VARCHAR(36), term_id VARCHAR(36), state VARCHAR(32),
            approved_at DATETIME(6))
            """);
        reader = new JdbcPlacementRead(jdbc);
    }

    @AfterAll
    static void closeDatabase() {
        MYSQL.stop();
    }

    @BeforeEach
    void clearSeed() {
        jdbc.update("DELETE FROM cooperations");
        jdbc.update("DELETE FROM placements");
    }

    @Test
    void AR01_approvedCooperationEstablishesRelationship() {
        cooperation("school", "enterprise", "term", "APPROVED");
        assertTrue(hasRelationship());
    }

    @Test
    void AR02_nonApprovedCooperationDoesNotEstablishRelationship() {
        cooperation("school", "enterprise", "term", "DRAFT");
        cooperation("school", "enterprise", "term", "CANCELLED");
        assertFalse(hasRelationship());
    }

    @Test
    void AR03_eachEligiblePlacementStateIsSufficient() {
        for (var state : new String[] {"APPROVED", "ACTIVE", "COMPLETED"}) {
            jdbc.update("DELETE FROM placements");
            placement("school", "enterprise", "term", state, true);
            assertTrue(hasRelationship(), state);
        }
    }

    @Test
    void AR04_cancelledOrUnapprovedPlacementsAreInsufficient() {
        placement("school", "enterprise", "term", "APPROVED", false);
        assertFalse(hasRelationship(), "APPROVED without approved_at");
        jdbc.update("DELETE FROM placements");
        placement("school", "enterprise", "term", "CANCELLED", true);
        assertFalse(hasRelationship(), "CANCELLED with approved_at");
    }

    @Test
    void AR05_rejectsRelationshipsOutsideEachScopeDimension() {
        for (var scope : new String[][] {
            {"other", "enterprise", "term"},
            {"school", "other", "term"},
            {"school", "enterprise", "other"}
        }) {
            cooperation(scope[0], scope[1], scope[2], "APPROVED");
            assertFalse(hasRelationship(), "Cooperation outside " + String.join("/", scope));
            jdbc.update("DELETE FROM cooperations");

            placement(scope[0], scope[1], scope[2], "APPROVED", true);
            assertFalse(hasRelationship(), "Placement outside " + String.join("/", scope));
            jdbc.update("DELETE FROM placements");
        }
    }

    private boolean hasRelationship() {
        return Boolean.TRUE.equals(transaction.execute(s -> reader.hasApprovedRelationship("school","enterprise","term")));
    }

    private void cooperation(String school, String enterprise, String term, String state) {
        jdbc.update("INSERT INTO cooperations(school_org_id,enterprise_org_id,term_id,state) VALUES (?,?,?,?)",
                    school, enterprise, term, state);
    }

    private void placement(String school, String enterprise, String term, String state, boolean approved) {
        jdbc.update("""
            INSERT INTO placements(school_org_id,enterprise_org_id,term_id,state,approved_at)
            VALUES (?,?,?,?,IF(?,UTC_TIMESTAMP(6),NULL))
            """, school, enterprise, term, state, approved);
    }
}
