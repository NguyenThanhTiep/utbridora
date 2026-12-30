package vn.utbridora.dataflow.persistence;

import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.flywaydb.core.internal.parser.ParsingContext;
import org.flywaydb.core.internal.resource.StringResource;
import org.flywaydb.database.mysql.MySQLParser;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/** Offline structural checks. Flyway parser splitting is not validation by a MySQL server. */
class MigrationDefinitionTest {
    private static final Pattern TABLE = Pattern.compile("(?i)^(?:--[^\\r\\n]*\\R\\s*)*CREATE TABLE ([a-z_]+)\\s*\\(");
    private static final Pattern FK = Pattern.compile(
            "(?i)FOREIGN KEY\\s*\\(([^)]+)\\)\\s+REFERENCES\\s+([a-z_]+)\\s*\\(([^)]+)\\)");
    private static final Pattern UNIQUE = Pattern.compile("(?i)UNIQUE KEY [a-z0-9_]+\\s*\\(([^)]+)\\)");

    @Test
    void flywayParserFindsExactlyThreeFiveThreeCreatesInDependencyOrder() throws IOException {
        var migrations = List.of(
                parse("V1__connections_and_runs.sql"),
                parse("V2__evidence_and_snapshots.sql"),
                parse("V3__receipts_audit_sync.sql"));
        assertEquals(List.of(3, 5, 3), migrations.stream().map(List::size).toList());
        assertEquals(List.of("source_connection", "source_identity", "ingestion_batch", "source_record",
                "processing_result", "work_item", "work_evidence", "confirmed_weekly_snapshot",
                "ingest_receipt", "audit_log", "report_sync"),
                migrations.stream().flatMap(List::stream).map(MigrationDefinitionTest::tableName).toList());
    }

    @Test
    void allPhysicalForeignKeysAreScopedWithExplicitUniqueTargets() throws IOException {
        Map<String, String> created = new LinkedHashMap<>();
        int count = 0;
        for (String sql : all()) {
            String table = tableName(sql);
            assertNull(created.put(table, sql));
            assertTrue(sql.contains("ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"));
            assertTrue(sql.contains("scope_key VARCHAR(180) CHARACTER SET ascii COLLATE ascii_bin NOT NULL"));
            assertTrue(sql.contains("PRIMARY KEY (id)"));
            assertFalse(Pattern.compile("(?i)\\bON (UPDATE|DELETE)\\b").matcher(sql).find());
            var foreign = FK.matcher(sql);
            while (foreign.find()) {
                count++;
                List<String> local = columns(foreign.group(1));
                List<String> target = columns(foreign.group(3));
                assertEquals(local.size(), target.size());
                assertEquals("scope_key", local.getFirst());
                assertEquals("scope_key", target.getFirst());
                String referenced = created.get(foreign.group(2));
                assertNotNull(referenced, "foreign key must target a preceding or self table");
                assertTrue(UNIQUE.matcher(referenced).results().anyMatch(m -> columns(m.group(1)).equals(target)),
                        () -> "Missing unique target " + foreign.group());
            }
        }
        assertTrue(count >= 20);
    }

    @Test
    void businessKeysAndNullableKindsAreKeptSeparate() throws IOException {
        String all = String.join("\n", all());
        for (String required : List.of("root_case_week_key", "active_alias_key", "active_result_key",
                "uq_run_generation (scope_key, connection_id, file_generation)",
                "terminal_count = accepted_count + duplicate_count + invalid_count",
                "uq_source_occurrence (raw_file_id, ordinal)", "work_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL",
                "uq_snapshot_confirmation (scope_key, confirmation_key)", "uq_snapshot_version (scope_key, week_start, snapshot_version)",
                "completed_work IS NULL AND difficulties IS NULL", "next_plan IS NULL AND evidence_file_ids IS NULL",
                "uq_receipt_dispatch (scope_key, connection_id, run_id, chunk_seq)", "receipt_kind = 'PREPARE' AND chunk_seq = -1",
                "uq_audit_event (event_key)", "uq_sync_command_binding (scope_key, command_binding)",
                "failure_anchor = 'C' AND command_id IS NOT NULL AND refresh_id IS NULL",
                "failure_anchor = 'R' AND refresh_id IS NOT NULL AND command_id IS NULL")) {
            assertTrue(all.contains(required), required);
        }
        assertFalse(all.contains("MANIFEST_VALIDATED"));
        assertFalse(all.contains("FOREIGN KEY (scope_key, resource_ref)"));
    }

    private static List<String> all() throws IOException {
        var result = new ArrayList<String>();
        result.addAll(parse("V1__connections_and_runs.sql"));
        result.addAll(parse("V2__evidence_and_snapshots.sql"));
        result.addAll(parse("V3__receipts_audit_sync.sql"));
        return result;
    }

    private static List<String> parse(String file) throws IOException {
        try (var bytes = Objects.requireNonNull(MigrationDefinitionTest.class.getResourceAsStream("/db/migration/" + file))) {
            String sql = new String(bytes.readAllBytes(), StandardCharsets.UTF_8);
            var parser = new MySQLParser(new FluentConfiguration(), new ParsingContext());
            var statements = new ArrayList<String>();
            try (var iterator = parser.parse(new StringResource(sql))) {
                while (iterator.hasNext()) statements.add(iterator.next().getSql().strip());
            }
            return statements;
        }
    }

    private static String tableName(String sql) {
        var match = TABLE.matcher(sql);
        assertTrue(match.find(), sql);
        return match.group(1);
    }

    private static List<String> columns(String fields) {
        return List.of(fields.trim().split("\\s*,\\s*"));
    }
}
