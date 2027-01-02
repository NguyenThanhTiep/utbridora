package vn.utbridora.auth;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.MySQLContainer;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AdvisoryAuthority;
import vn.utbridora.auth.modules.cooperation.application.DemandSemanticSnapshots;
import vn.utbridora.auth.modules.cooperation.integration.DemandSemanticSnapshotPort;
import vn.utbridora.auth.modules.matching.advisory.AdvisoryRepository;
import vn.utbridora.auth.modules.matching.advisory.AdvisoryRetention;
import vn.utbridora.auth.modules.matching.application.MatchingService;
import vn.utbridora.auth.modules.student.application.StudentSemanticSnapshots;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

class Qa01AdvisoryRetentionAtomicityIT {
    @Test
    void ALX01_rollsBackSnapshotDeletionAndRetriesOnNextTick() {
        try (var mysql = new MySQLContainer<>("mysql:8.4")
            .withDatabaseName("qa_advisory_retention").withPassword(id())) {
            mysql.start();
            var ds = new DriverManagerDataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword());
            Flyway.configure().dataSource(ds).load().migrate();
            var jdbc = new JdbcTemplate(ds);
            var manager = new DataSourceTransactionManager(ds);
            var store = new AdvisoryRepository(jdbc);
            var data = seed(jdbc, store, new TransactionTemplate(manager));
            var realStudents = new StudentSemanticSnapshots(jdbc, null, null, null, null, null, null);
            var realDemands = new DemandSemanticSnapshots(jdbc, null, null, null);
            var demands = mock(DemandSemanticSnapshotPort.class);
            doThrow(new IllegalStateException("Synthetic purge failure"))
                .doAnswer(call -> {
                    realDemands.purge(call.getArgument(0));
                    return null;
                }).when(demands).purge(anyString());
            var worker = new AdvisoryRetention(store, realStudents, demands, mock(AuditService.class), manager);

            worker.tick();

            assertEquals("EXPIRED", store.load(data.id(), false).state());
            assertFalse(jdbc.queryForObject(
                "SELECT sources_purged FROM matching_advisory_jobs WHERE id=?", Boolean.class, data.id()));
            assertEquals(1, count(jdbc, "SELECT COUNT(*) FROM student_semantic_sets WHERE id=?", data.studentSet()));
            assertEquals(1, count(jdbc, "SELECT COUNT(*) FROM student_semantic_snapshots WHERE set_id=?", data.studentSet()));
            assertEquals(1, count(jdbc, "SELECT COUNT(*) FROM demand_semantic_snapshots WHERE id=?", data.demandSnapshot()));

            worker.tick();

            assertTrue(jdbc.queryForObject(
                "SELECT sources_purged FROM matching_advisory_jobs WHERE id=?", Boolean.class, data.id()));
            assertEquals(0, count(jdbc, "SELECT COUNT(*) FROM student_semantic_sets WHERE id=?", data.studentSet()));
            assertEquals(0, count(jdbc, "SELECT COUNT(*) FROM student_semantic_snapshots WHERE set_id=?", data.studentSet()));
            assertEquals(0, count(jdbc, "SELECT COUNT(*) FROM demand_semantic_snapshots WHERE id=?", data.demandSnapshot()));
            verify(demands, times(2)).purge(data.demandSnapshot());
        }
    }

    private static vn.utbridora.auth.modules.matching.advisory.AdvisoryModels.Data seed(
        JdbcTemplate jdbc, AdvisoryRepository store, TransactionTemplate tx) {
        String school = id(), enterprise = id(), term = id(), demand = id(), dataset = id(), runId = id();
        jdbc.update("""
            INSERT INTO organizations(id,name,type,status,created_at) VALUES
            (?,'QA school','UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6)),
            (?,'QA enterprise','ENTERPRISE','VERIFIED',UTC_TIMESTAMP(6))
            """, school, enterprise);
        jdbc.update("""
            INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at)
            VALUES(?,?,'QA-RETENTION','2026-01-01','2030-01-01','ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """, term, school);
        jdbc.update("""
            INSERT INTO demands(id,enterprise_org_id,school_org_id,term_id,state,validation_state,version,
            criteria_version,criteria_hash,data_json,created_at,updated_at)
            VALUES(?,?,?,?,'DRAFT','INVALID',1,1,?,'{}',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """, demand, enterprise, school, term, "a".repeat(64));
        jdbc.update("INSERT INTO student_snapshot_sets(id,school_org_id,term_id,data_json) VALUES(?,?,?,'{}')",
            dataset, school, term);
        var now = Instant.now();
        var run = new MatchingService.MatchRunRef(runId, demand, 1, 1, "a".repeat(64), dataset,
            "b".repeat(64), "strict-v1", "tax-v1", "preferred-v1", "COMPLETED", now, now, null);
        jdbc.update("INSERT INTO match_runs(id,demand_id,school_org_id,enterprise_org_id,term_id,dataset_id,data_json) VALUES(?,?,?,?,?,?,?)",
            runId, demand, school, enterprise, term, dataset,
            JSON.writeValueAsString(new MatchingService.StoredRun(run, school, enterprise, term)));
        var stamp = new AdvisoryAuthority.Stamp(id(), 1, school, term, List.of(), List.of(), now.plusSeconds(3600));
        var data = AIAdvisoryRepositoryIT.data(id(), run, stamp, school, term);
        tx.executeWithoutResult(status -> store.insert(data));
        jdbc.update("UPDATE matching_advisory_jobs SET expires_at=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE id=?", data.id());
        jdbc.update("INSERT INTO student_semantic_sets VALUES (?,'{}',UTC_TIMESTAMP(6)-INTERVAL 1 SECOND)", data.studentSet());
        jdbc.update("INSERT INTO student_semantic_snapshots VALUES (?,?,?,'{}')", id(), data.studentSet(), id());
        jdbc.update("INSERT INTO demand_semantic_snapshots VALUES (?,'{}','{}',UTC_TIMESTAMP(6)-INTERVAL 1 SECOND)", data.demandSnapshot());
        return data;
    }

    private static int count(JdbcTemplate jdbc, String sql, String value) {
        return jdbc.queryForObject(sql, Integer.class, value);
    }

    private static String id() {
        return UUID.randomUUID().toString();
    }
}
