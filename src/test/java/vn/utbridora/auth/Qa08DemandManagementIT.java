package vn.utbridora.auth;

import java.io.File;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.TimeUnit;

import javax.xml.parsers.DocumentBuilderFactory;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.application.CooperationService.*;

import static org.junit.jupiter.api.Assertions.*;

class Qa08DemandManagementIT extends Qa08IntegrationFixture {

    private static final String BASE =
            "/enterprise/demands";

    private static final String SKILL =
            "QA08_DM_SKILL";

    private T3OperationsIT.Browser hr;
    private T3OperationsIT.Browser reviewer;

    private String academicVersion;
    private String taxonomyVersion;

    private LocalDate startDate;
    private LocalDate endDate;
    private Instant deadline;

    private static String key() {
        return UUID.randomUUID().toString();
    }

    @BeforeEach
    void prepareDemandManagement() throws Exception {

        // Prepare the real school review permission.
        f.jdbc.update("""
            INSERT IGNORE INTO school_delegation_permissions
                (assignment_id, permission_code)
            VALUES (?, 'cooperation:school:review')
            """, f.sd);

        // Prepare an academic catalog in the isolated database.
        f.jdbc.update("""
            INSERT IGNORE INTO academic_catalogs
                (term_id, school_org_id, catalog_version)
            VALUES (?, ?, 'v1')
            """, f.term, f.school);

        f.jdbc.update("""
            INSERT IGNORE INTO academic_catalog_entries
                (term_id, kind, code, name, major_codes, status)
            VALUES (?, 'MAJOR', 'IT',
                    'Information Technology',
                    JSON_ARRAY(), 'ACTIVE')
            """, f.term);

        // Synthetic canonical skill used by actual validation.
        f.jdbc.update("""
            INSERT IGNORE INTO skill_categories(
                id, category_code, name, normalized_name,
                status, version, created_at, updated_at
            )
            VALUES (
                ?, 'QA08_DM_CATEGORY',
                'QA08 Demand Category',
                'qa08 demand category',
                'ACTIVE', 1,
                UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            )
            """, key());

        String categoryId = f.jdbc.queryForObject("""
            SELECT id
            FROM skill_categories
            WHERE category_code = 'QA08_DM_CATEGORY'
            """, String.class);

        f.jdbc.update("""
            INSERT IGNORE INTO skills(
                id, skill_code, name, normalized_name,
                category_id, status, version,
                created_at, updated_at
            )
            VALUES (
                ?, 'QA08_DM_SKILL',
                'QA08 Demand Skill',
                'qa08 demand skill',
                ?, 'ACTIVE', 1,
                UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            )
            """, key(), categoryId);

        academicVersion = f.jdbc.queryForObject("""
            SELECT catalog_version
            FROM academic_catalogs
            WHERE term_id = ?
            """, String.class, f.term);

        taxonomyVersion = "skills-v"
            + f.jdbc.queryForObject("""
                SELECT taxonomy_version
                FROM taxonomy_catalog_state
                WHERE id = 1
                """, Long.class);

        startDate = LocalDate.parse(
                f.jdbc.queryForObject("""
                    SELECT CAST(start_date AS CHAR)
                    FROM terms WHERE id = ?
                    """, String.class, f.term)
        );

        endDate = LocalDate.parse(
                f.jdbc.queryForObject("""
                    SELECT CAST(end_date AS CHAR)
                    FROM terms WHERE id = ?
                    """, String.class, f.term)
        );

        deadline = Instant.now()
                .plusSeconds(86400)
                .truncatedTo(ChronoUnit.SECONDS);

        hr = f.login(f.hr, null);
        reviewer = f.login(f.staff, null);
    }

    // Real HTTP call using session cookies and CSRF.
    private HttpResponse<String> request(
            T3OperationsIT.Browser actor,
            String method,
            String path,
            String org,
            Object body,
            String operation
    ) throws Exception {

        var builder = HttpRequest.newBuilder(
                URI.create(
                    "http://localhost:"
                    + f.port
                    + "/api/v1"
                    + path
                ))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .header("X-Organization-Id", org);

        if (actor.csrf != null) {
            builder.header("X-CSRF-TOKEN", actor.csrf);
        }

        if (operation != null) {
            builder.header("Idempotency-Key", operation);
        }

        var publisher = body == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(
                        DemandJson.write(body)
                );

        return actor.client.send(
                builder.method(method, publisher).build(),
                HttpResponse.BodyHandlers.ofString()
        );
    }

    private HttpResponse<String> send(
            String method,
            String path,
            Object body,
            String operation
    ) throws Exception {

        return request(
                hr, method, path,
                f.enterprise, body, operation
        );
    }

    private JsonNode expectJson(
            HttpResponse<String> response,
            int status
    ) throws Exception {

        assertEquals(
                status,
                response.statusCode(),
                response.body()
        );

        return f.json.readTree(response.body());
    }

    private DemandDto expectDemand(
            HttpResponse<String> response,
            int status
    ) throws Exception {

        expectJson(response, status);

        return DemandJson.read(
                response.body(),
                DemandDto.class
        );
    }

    private void reject(
            HttpResponse<String> response,
            int status,
            String code
    ) throws Exception {

        var error = expectJson(response, status);

        assertEquals(
                code,
                error.get("errorCode").asString(),
                response.body()
        );
    }

    private DemandInput input(
            String title,
            int quantity,
            List<String> majors,
            List<SkillCriterion> skills,
            String academic,
            String taxonomy
    ) {

        return new DemandInput(
                f.school,
                f.term,
                title,
                quantity,
                "QA08 internship recruitment",
                "Ho Chi Minh City",
                "Internship support",
                deadline,
                new RequiredCriteria(
                        majors,
                        skills,
                        new DateRange(startDate, endDate)
                ),
                List.of(),
                academic,
                taxonomy
        );
    }

    private DemandInput input(
            String title,
            int quantity
    ) {

        return input(
                title,
                quantity,
                List.of("IT"),
                List.of(
                    new SkillCriterion(SKILL, 2, null)
                ),
                academicVersion,
                taxonomyVersion
        );
    }

    private DemandDto create(
            DemandInput data,
            String operation
    ) throws Exception {

        return expectDemand(
                send("POST", BASE, data, operation),
                201
        );
    }

    private DemandDto create(
            String title,
            int quantity
    ) throws Exception {

        return create(input(title, quantity), key());
    }

    private DemandDto update(
            DemandDto current,
            DemandInput data
    ) throws Exception {

        return expectDemand(
                send(
                        "PATCH",
                        BASE + "/" + current.demandId(),
                        new UpdateDemand(
                            current.version(),
                            data
                        ),
                        key()
                ),
                200
        );
    }

    private long totalDemands() {

        return f.jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM demands
            WHERE enterprise_org_id = ?
            """, Long.class, f.enterprise);
    }

    private long revisionCount(String id) {

        return f.jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM demand_revisions
            WHERE demand_id = ?
            """, Long.class, id);
    }

    private long auditCount(
            String id,
            String reason
    ) {

        return f.jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM audit_logs
            WHERE resource_id = ?
              AND action = 'DEMAND_CHANGED'
              AND reason_code = ?
            """, Long.class, id, reason);
    }

    private String revision(
            String id,
            long version
    ) {

        return f.jdbc.queryForObject("""
            SELECT data_json
            FROM demand_revisions
            WHERE demand_id = ?
              AND version = ?
            """, String.class, id, version);
    }

    private String criteriaHash(
            String id,
            long version
    ) {

        return f.jdbc.queryForObject("""
            SELECT criteria_hash
            FROM demand_revisions
            WHERE demand_id = ?
              AND version = ?
            """, String.class, id, version);
    }

    private List<Object> snapshot(String id) {

        return List.of(

            f.jdbc.queryForMap("""
                SELECT state, version, criteria_version,
                       criteria_hash, data_json,
                       soft_deleted_at, cooperation_id
                FROM demands
                WHERE id = ?
                """, id),

            f.jdbc.queryForList("""
                SELECT version, criteria_version,
                       data_json, snapshot_json
                FROM demand_revisions
                WHERE demand_id = ?
                ORDER BY version
                """, id),

            f.jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM audit_logs
                WHERE resource_id = ?
                  AND action = 'DEMAND_CHANGED'
                """, Long.class, id)
        );
    }

    private void assertStored(DemandDto demand) {

        String id = demand.demandId();

        assertEquals(
                demand.state(),
                f.jdbc.queryForObject("""
                    SELECT state FROM demands
                    WHERE id = ?
                    """, String.class, id)
        );

        assertEquals(
                demand.version(),
                f.jdbc.queryForObject("""
                    SELECT version FROM demands
                    WHERE id = ?
                    """, Long.class, id).longValue()
        );

        assertEquals(
                demand.criteriaVersion(),
                f.jdbc.queryForObject("""
                    SELECT criteria_version FROM demands
                    WHERE id = ?
                    """, Long.class, id).longValue()
        );

        var storedData = DemandJson.read(
                f.jdbc.queryForObject("""
                    SELECT data_json
                    FROM demands
                    WHERE id = ?
                    """, String.class, id),
                DemandInput.class
        );

        assertEquals(demand.data(), storedData);
    }

    private boolean inList(
            String id,
            boolean includeDeleted
    ) throws Exception {

        var result = expectJson(
                send(
                    "GET",
                    BASE + "?size=100&includeDeleted="
                        + includeDeleted,
                    null,
                    null
                ),
                200
        );

        for (var item : result.get("content")) {

            if (id.equals(
                    item.get("demandId").asString()
            )) {
                return true;
            }
        }

        return false;
    }

    // DM01 - Create demand with idempotency protection.
    @Test
    void DM01_createDemandExactlyOnce()
            throws Exception {

        long before = totalDemands();

        var data = input("QA08 DM01 demand", 5);

        String operation = key();

        var first = create(data, operation);
        var replay = create(data, operation);

        assertEquals(first, replay);

        assertEquals("DRAFT", first.state());
        assertEquals(1L, first.version());
        assertEquals(1L, first.criteriaVersion());
        assertEquals("VALID", first.validationState());

        assertEquals(
                before + 1,
                totalDemands()
        );

        String id = first.demandId();

        assertStored(first);

        assertEquals(1L, revisionCount(id));

        assertEquals(
                1L,
                auditCount(id, "DEMAND_CREATE")
        );

        var snapshot = snapshot(id);

        // Same key with different payload must fail.
        reject(
                send(
                    "POST",
                    BASE,
                    input("QA08 DM01 changed", 6),
                    operation
                ),
                409,
                "IDEMPOTENCY_KEY_REUSED"
        );

        assertEquals(snapshot, snapshot(id));
        assertEquals(before + 1, totalDemands());

        assertTrue(inList(id, false));
    }

    // DM02 - Quantity boundaries and catalog validation.
    @Test
    void DM02_validateBusinessInputBoundaries()
            throws Exception {

        long before = totalDemands();

        // Quantity lower and upper invalid boundaries.
        for (int quantity : List.of(0, 5001)) {

            reject(
                    send(
                        "POST",
                        BASE,
                        input("QA08 invalid quantity", quantity),
                        key()
                    ),
                    422,
                    "INVALID_CRITERIA"
            );
        }

        // Duplicate major code.
        reject(
                send(
                    "POST",
                    BASE,
                    input(
                        "QA08 duplicate major",
                        5,
                        List.of("IT", "IT"),
                        List.of(),
                        academicVersion,
                        taxonomyVersion
                    ),
                    key()
                ),
                422,
                "INVALID_CRITERIA"
        );

        // Unknown major.
        reject(
                send(
                    "POST",
                    BASE,
                    input(
                        "QA08 unknown major",
                        5,
                        List.of("QA08_UNKNOWN_MAJOR"),
                        List.of(),
                        academicVersion,
                        taxonomyVersion
                    ),
                    key()
                ),
                422,
                "INVALID_CATALOG_REFERENCE"
        );

        // Invalid canonical skill.
        reject(
                send(
                    "POST",
                    BASE,
                    input(
                        "QA08 unknown skill",
                        5,
                        List.of("IT"),
                        List.of(
                            new SkillCriterion(
                                "QA08_UNKNOWN_SKILL",
                                2,
                                null
                            )
                        ),
                        academicVersion,
                        taxonomyVersion
                    ),
                    key()
                ),
                422,
                "INVALID_SKILL_CODE"
        );

        // Invalid skill level.
        for (int level : List.of(0, 6)) {

            reject(
                    send(
                        "POST",
                        BASE,
                        input(
                            "QA08 invalid skill level",
                            5,
                            List.of("IT"),
                            List.of(
                                new SkillCriterion(
                                    SKILL, level, null
                                )
                            ),
                            academicVersion,
                            taxonomyVersion
                        ),
                        key()
                    ),
                    422,
                    "INVALID_CRITERIA"
            );
        }

        // Stale academic catalog.
        reject(
                send(
                    "POST",
                    BASE,
                    input(
                        "QA08 stale catalog",
                        5,
                        List.of("IT"),
                        List.of(),
                        "qa08-stale-version",
                        taxonomyVersion
                    ),
                    key()
                ),
                409,
                "CATALOG_CHANGED"
        );

        // All rejected requests must preserve the DB.
        assertEquals(before, totalDemands());

        // Positive controls: valid quantity boundaries.
        var minimum = create("QA08 minimum quantity", 1);
        var maximum = create("QA08 maximum quantity", 5000);

        assertEquals(
                1,
                minimum.data().quantity().intValue()
        );

        assertEquals(
                5000,
                maximum.data().quantity().intValue()
        );

        assertEquals(before + 2, totalDemands());

        assertStored(minimum);
        assertStored(maximum);
    }

    // DM03 - Metadata and criteria version history.
    @Test
    void DM03_versionAndCriteriaHistoryAreCorrect()
            throws Exception {

        var original = create("QA08 DM03 original", 5);

        String id = original.demandId();

        String revision1 = revision(id, 1L);
        String hash1 = criteriaHash(id, 1L);

        // Update only the title.
        var renamed = update(
                original,
                input("QA08 DM03 renamed", 5)
        );

        assertEquals(2L, renamed.version());
        assertEquals(1L, renamed.criteriaVersion());

        assertEquals(
                hash1,
                criteriaHash(id, 2L)
        );

        String revision2 = revision(id, 2L);

        // Changing quantity changes matching criteria.
        var changed = update(
                renamed,
                input("QA08 DM03 renamed", 8)
        );

        assertEquals(3L, changed.version());
        assertEquals(2L, changed.criteriaVersion());

        assertNotEquals(
                hash1,
                criteriaHash(id, 3L)
        );

        assertEquals(
                revision1,
                revision(id, 1L)
        );

        assertEquals(
                revision2,
                revision(id, 2L)
        );

        assertEquals(3L, revisionCount(id));

        assertEquals(
                2L,
                auditCount(id, "DEMAND_UPDATE")
        );

        var before = snapshot(id);

        // Stale expectedVersion must not overwrite data.
        reject(
                send(
                    "PATCH",
                    BASE + "/" + id,
                    new UpdateDemand(
                        1L,
                        input("QA08 stale edit", 99)
                    ),
                    key()
                ),
                409,
                "VERSION_CONFLICT"
        );

        assertEquals(before, snapshot(id));

        assertStored(changed);
    }

    // DM04 - Soft-delete and restore with same identity.
    @Test
    void DM04_softDeleteAndRestorePreserveHistory()
            throws Exception {

        var original = create("QA08 DM04 lifecycle", 5);

        String id = original.demandId();

        String originalRevision = revision(id, 1L);

        var deleteBody = new DemandLifecycle(
                original.version(),
                "ENTERPRISE_DELETED"
        );

        String operation = key();

        var deleted = expectDemand(
                send(
                    "PATCH",
                    BASE + "/" + id + "/soft-delete",
                    deleteBody,
                    operation
                ),
                200
        );

        var replay = expectDemand(
                send(
                    "PATCH",
                    BASE + "/" + id + "/soft-delete",
                    deleteBody,
                    operation
                ),
                200
        );

        assertEquals(deleted, replay);

        assertNotNull(deleted.softDeletedAt());

        assertEquals(id, deleted.demandId());
        assertEquals(2L, deleted.version());
        assertEquals(1L, deleted.criteriaVersion());

        assertFalse(inList(id, false));
        assertTrue(inList(id, true));

        assertEquals(
                1L,
                auditCount(id, "DEMAND_SOFT_DELETE")
        );

        var before = snapshot(id);

        // Deleted demand cannot be updated.
        reject(
                send(
                    "PATCH",
                    BASE + "/" + id,
                    new UpdateDemand(
                        deleted.version(),
                        input("QA08 invalid edit", 10)
                    ),
                    key()
                ),
                409,
                "DEMAND_LOCKED"
        );

        assertEquals(before, snapshot(id));

        var restored = expectDemand(
                send(
                    "PATCH",
                    BASE + "/" + id + "/restore",
                    new DemandLifecycle(
                        deleted.version(),
                        "ENTERPRISE_RESTORED"
                    ),
                    key()
                ),
                200
        );

        assertEquals(id, restored.demandId());
        assertEquals("DRAFT", restored.state());
        assertEquals(3L, restored.version());
        assertEquals(1L, restored.criteriaVersion());

        assertNull(restored.softDeletedAt());

        assertTrue(inList(id, false));

        assertEquals(original.data(), restored.data());

        assertEquals(
                originalRevision,
                revision(id, 1L)
        );

        assertEquals(3L, revisionCount(id));

        assertEquals(
                1L,
                auditCount(id, "DEMAND_RESTORE")
        );

        assertStored(restored);
    }

    // DM05 - Cooperation lock and access control.
    @Test
    void DM05_activeCooperationLocksDemandChanges()
            throws Exception {

        var draft = create("QA08 DM05 cooperation", 5);

        String id = draft.demandId();

        var submission = expectJson(
                send(
                    "POST",
                    BASE + "/submit-with-cooperation",
                    new Submit(
                        id,
                        draft.version()
                    ),
                    key()
                ),
                200
        );

        var cooperation = submission.get("cooperation");

        String cooperationId = cooperation
                .get("cooperationId").asString();

        assertEquals(
                "SUBMITTED",
                cooperation.get("state").asString()
        );

        var ready = DemandJson.read(
                submission.get("demand").toString(),
                DemandDto.class
        );

        assertEquals("READY", ready.state());

        var before = snapshot(id);

        for (String action : List.of(
                "reopen", "soft-delete"
        )) {

            reject(
                    send(
                        "PATCH",
                        BASE + "/" + id + "/" + action,
                        new DemandLifecycle(
                            ready.version(),
                            "QA08_LOCK_CHECK"
                        ),
                        key()
                    ),
                    409,
                    "DEMAND_LOCKED"
            );
        }

        reject(
                send(
                    "PATCH",
                    BASE + "/" + id,
                    new UpdateDemand(
                        ready.version(),
                        input("QA08 blocked edit", 50)
                    ),
                    key()
                ),
                409,
                "DEMAND_LOCKED"
        );

        // Another enterprise has no access to this demand.
        String foreignOrg = f.org(
                Organization.Type.ENTERPRISE
        );

        var foreignUser = f.user(
                Role.ENTERPRISE,
                foreignOrg
        );

        var foreign = f.login(foreignUser, null);

        reject(
                request(
                    foreign,
                    "PATCH",
                    BASE + "/" + id,
                    foreignOrg,
                    new UpdateDemand(
                        ready.version(),
                        input("QA08 foreign edit", 20)
                    ),
                    key()
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        assertEquals(before, snapshot(id));

        // Reject cooperation through the real school API.
        var rejected = expectJson(
                request(
                    reviewer,
                    "PATCH",
                    "/school/cooperations/"
                        + cooperationId
                        + "/decision",
                    f.school,
                    new Decision(
                        cooperation.get("version").asLong(),
                        "REJECT",
                        "SCHOOL_REJECTED",
                        "QA08-DM05-REJECT",
                        List.of()
                    ),
                    key()
                ),
                200
        );

        assertEquals(
                "REJECTED",
                rejected.get("state").asString()
        );

        // Reopening is now permitted.
        var reopened = expectDemand(
                send(
                    "PATCH",
                    BASE + "/" + id + "/reopen",
                    new DemandLifecycle(
                        ready.version(),
                        "ENTERPRISE_REOPENED"
                    ),
                    key()
                ),
                200
        );

        assertEquals("DRAFT", reopened.state());

        assertEquals(
                ready.version() + 1,
                reopened.version()
        );

        assertEquals(
                ready.criteriaVersion(),
                reopened.criteriaVersion()
        );

        var revised = update(
                reopened,
                input("QA08 DM05 revised", 8)
        );

        assertEquals(
                reopened.criteriaVersion() + 1,
                revised.criteriaVersion()
        );

        assertStored(revised);

        assertEquals(
                1L,
                auditCount(id, "DEMAND_REOPEN")
        );

        assertEquals(
                1L,
                f.jdbc.queryForObject("""
                    SELECT COUNT(*)
                    FROM cooperation_history
                    WHERE cooperation_id = ?
                      AND operation = 'REJECT'
                    """, Long.class,
                    cooperationId).longValue()
        );
    }

    // DM06 - Actual browser CRUD against real MySQL.
    @Test
    void DM06_browserManagementMatchesDatabase()
            throws Exception {

        var browserUser = f.user(
                Role.ENTERPRISE,
                f.enterprise
        );

        boolean windows = System.getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        String spec =
                "qa08-demand-management.runtime.spec.ts";

        var builder = windows
                ? new ProcessBuilder(
                    "cmd.exe",
                    "/c",
                    "npm.cmd run test:e2e -- " + spec
                  )
                : new ProcessBuilder(
                    "npm", "run", "test:e2e", "--", spec
                  );

        builder.directory(new File("web-demo"));

        var env = builder.environment();

        env.put(
                "API_PROXY_TARGET",
                "http://localhost:" + f.port
        );

        env.put("QA08_DM_LIVE", "true");
        env.put("QA08_DM_EMAIL", browserUser.email);
        env.put("QA08_DM_PASSWORD", f.password);
        env.put("QA08_DM_ORG", f.enterprise);
        env.put("QA08_DM_SCHOOL", f.school);
        env.put("QA08_DM_TERM", f.term);

        env.put(
                "QA08_DM_START",
                startDate.toString()
        );

        env.put(
                "QA08_DM_END",
                endDate.toString()
        );

        env.put("QA08_DM_ACADEMIC", academicVersion);
        env.put("QA08_DM_TAXONOMY", taxonomyVersion);

        String report =
                "target/qa08-demand-management-browser-results.xml";

        Files.deleteIfExists(Path.of(report));

        env.put(
                "E2E_REPORT_FILE",
                "../" + report
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File(
                    "target/qa08-demand-management-browser.log"
                )
        );

        var process = builder.start();

        if (!process.waitFor(180, TimeUnit.SECONDS)) {

            process.descendants().forEach(
                    child -> child.destroyForcibly()
            );

            process.destroyForcibly();

            fail("Browser timed out");
        }

        assertEquals(
                0,
                process.exitValue(),
                "See target/qa08-demand-management-browser.log"
        );

        // Prevent a skipped browser test from passing.
        assertTrue(Files.exists(Path.of(report)));

        var xmlFactory = DocumentBuilderFactory.newInstance();

        xmlFactory.setFeature(
            "http://apache.org/xml/features/disallow-doctype-decl",
            true
        );

        var xml = xmlFactory.newDocumentBuilder()
                .parse(new File(report));

        assertEquals(
                1,
                xml.getElementsByTagName("testcase").getLength()
        );

        assertEquals(
                0,
                xml.getElementsByTagName("skipped").getLength()
        );

        assertEquals(
                0,
                xml.getElementsByTagName("failure").getLength()
        );

        assertEquals(
                0,
                xml.getElementsByTagName("error").getLength()
        );

        // Check final persisted data after browser actions.
        String id = f.jdbc.queryForObject("""
            SELECT id
            FROM demands
            WHERE enterprise_org_id = ?
              AND JSON_UNQUOTE(
                  JSON_EXTRACT(data_json, '$.title')
              ) = 'QA08 DM06 updated demand'
            """, String.class, f.enterprise);

        assertNotNull(id);

        assertEquals(
                "DRAFT",
                f.jdbc.queryForObject("""
                    SELECT state FROM demands
                    WHERE id = ?
                    """, String.class, id)
        );

        assertEquals(
                4L,
                f.jdbc.queryForObject("""
                    SELECT version FROM demands
                    WHERE id = ?
                    """, Long.class, id).longValue()
        );

        assertEquals(
                2L,
                f.jdbc.queryForObject("""
                    SELECT criteria_version FROM demands
                    WHERE id = ?
                    """, Long.class, id).longValue()
        );

        assertEquals(
                1L,
                f.jdbc.queryForObject("""
                    SELECT COUNT(*) FROM demands
                    WHERE id = ?
                      AND soft_deleted_at IS NULL
                    """, Long.class, id).longValue()
        );

        var data = DemandJson.read(
                f.jdbc.queryForObject("""
                    SELECT data_json FROM demands
                    WHERE id = ?
                    """, String.class, id),
                DemandInput.class
        );

        assertEquals(
                4,
                data.quantity().intValue()
        );

        assertEquals(4L, revisionCount(id));

        for (String reason : List.of(
                "DEMAND_CREATE",
                "DEMAND_UPDATE",
                "DEMAND_SOFT_DELETE",
                "DEMAND_RESTORE"
        )) {

            assertEquals(
                    1L,
                    auditCount(id, reason)
            );
        }

        assertTrue(inList(id, false));
    }
}