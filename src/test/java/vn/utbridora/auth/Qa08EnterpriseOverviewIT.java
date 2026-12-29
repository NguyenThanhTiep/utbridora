package vn.utbridora.auth;

import java.io.File;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.user.Role;

import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.application.CooperationService.*;

import static org.junit.jupiter.api.Assertions.*;

class Qa08EnterpriseOverviewIT extends Qa08IntegrationFixture {

    private static final String DEMANDS =
            "/enterprise/demands";

    private static final String COOPERATIONS =
            "/enterprise/cooperations";

    private static final String VERIFICATIONS =
            "/enterprise/verifications";

    private T3OperationsIT.Browser hr;
    private T3OperationsIT.Browser reviewer;

    private static String key() {
        return UUID.randomUUID().toString();
    }

    @BeforeEach
    void prepareOverview() throws Exception {

        f.jdbc.update("""
            INSERT IGNORE INTO school_delegation_permissions
                (assignment_id, permission_code)
            VALUES (?, 'cooperation:school:review')
            """, f.sd);

        catalog(f.school, f.term);

        hr = f.login(f.hr, null);
        reviewer = f.login(f.staff, null);
    }

    private void catalog(String school, String term) {

        f.jdbc.update("""
            INSERT IGNORE INTO academic_catalogs
                (term_id, school_org_id, catalog_version)
            VALUES (?, ?, 'v1')
            """, term, school);

        f.jdbc.update("""
            INSERT IGNORE INTO academic_catalog_entries
                (term_id, kind, code, name, major_codes, status)
            VALUES (?, 'MAJOR', 'IT',
                'Information Technology',
                JSON_ARRAY(), 'ACTIVE')
            """, term);
    }

    private HttpResponse<String> call(
            T3OperationsIT.Browser actor,
            String method,
            String path,
            String org,
            Object body
    ) throws Exception {

        var request = HttpRequest.newBuilder(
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
            request.header("X-CSRF-TOKEN", actor.csrf);
        }

        if (!method.equals("GET")) {
            request.header("Idempotency-Key", key());
        }

        var publisher = body == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(
                        DemandJson.write(body)
                );

        return actor.client.send(
                request.method(method, publisher).build(),
                HttpResponse.BodyHandlers.ofString()
        );
    }

    private JsonNode eoExpect(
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

    private List<JsonNode> readAll(
            T3OperationsIT.Browser actor,
            String path,
            String org
    ) throws Exception {

        List<JsonNode> rows = new ArrayList<>();

        String separator = path.contains("?")
                ? "&" : "?";

        for (int page = 0; page <= 100; page++) {

            var data = eoExpect(
                    call(
                            actor,
                            "GET",
                            path + separator
                                    + "size=1&page=" + page,
                            org,
                            null
                    ),
                    200
            );

            for (var row : data.get("content")) {
                rows.add(row);
            }

            if (page + 1 >= data.get("totalPages").asInt()) {

                assertEquals(
                        data.get("totalElements").asInt(),
                        rows.size()
                );

                return rows;
            }
        }

        throw new AssertionError(
                "Unexpected pagination limit"
        );
    }

    private List<JsonNode> readAll(String path)
            throws Exception {

        return readAll(hr, path, f.enterprise);
    }

    private Set<String> ids(
            List<JsonNode> rows,
            String field
    ) {

        Set<String> result = new HashSet<>();

        for (var row : rows) {

            assertTrue(
                    result.add(row.get(field).asString()),
                    "Duplicate record in paginated list"
            );
        }

        return result;
    }

    private long count(String sql) {

        return f.jdbc.queryForObject(
                sql,
                Long.class,
                f.enterprise
        );
    }

    private long stateCount(
            List<JsonNode> rows,
            String state
    ) {

        return rows.stream()
                .filter(row ->
                    state.equals(
                            row.get("state").asString()
                    )
                )
                .count();
    }

    private DemandInput input(
            String title,
            String school,
            String term
    ) {

        String catalogVersion = f.jdbc.queryForObject("""
            SELECT catalog_version
            FROM academic_catalogs
            WHERE term_id = ?
            """, String.class, term);

        Long taxonomyVersion = f.jdbc.queryForObject("""
            SELECT taxonomy_version
            FROM taxonomy_catalog_state
            WHERE id = 1
            """, Long.class);

        LocalDate start = f.jdbc.queryForObject("""
            SELECT start_date
            FROM terms
            WHERE id = ?
            """, LocalDate.class, term);

        LocalDate end = f.jdbc.queryForObject("""
            SELECT end_date
            FROM terms
            WHERE id = ?
            """, LocalDate.class, term);

        return new DemandInput(
                school,
                term,
                title,
                5,
                "QA08 enterprise overview demand",
                "Ho Chi Minh City",
                "Internship support",
                Instant.now().plusSeconds(86400),
                new RequiredCriteria(
                        List.of("IT"),
                        List.of(),
                        new DateRange(start, end)
                ),
                List.of(),
                catalogVersion,
                "skills-v" + taxonomyVersion
        );
    }

    private JsonNode create(
            String title,
            String school,
            String term
    ) throws Exception {

        return eoExpect(
                call(
                        hr,
                        "POST",
                        DEMANDS,
                        f.enterprise,
                        input(title, school, term)
                ),
                201
        );
    }

    private JsonNode create(String title)
            throws Exception {

        return create(
                title,
                f.school,
                f.term
        );
    }

    private JsonNode submit(String title)
            throws Exception {

        var demand = create(title);

        return eoExpect(
                call(
                        hr,
                        "POST",
                        DEMANDS + "/submit-with-cooperation",
                        f.enterprise,
                        new Submit(
                                demand.get("demandId").asString(),
                                demand.get("version").asLong()
                        )
                ),
                200
        ).get("cooperation");
    }

    private JsonNode draftCooperation(JsonNode demand)
            throws Exception {

        return eoExpect(
                call(
                        hr,
                        "POST",
                        COOPERATIONS,
                        f.enterprise,
                        new Submit(
                                demand.get("demandId").asString(),
                                demand.get("version").asLong()
                        )
                ),
                201
        );
    }

    private JsonNode decide(
            JsonNode cooperation,
            String decision
    ) throws Exception {

        String reason = switch (decision) {
            case "REJECT" -> "SCHOOL_REJECTED";
            case "REQUEST_INFO" -> "MISSING_INFORMATION";
            default -> null;
        };

        List<String> missing = decision.equals("REQUEST_INFO")
                ? List.of("description")
                : List.of();

        return eoExpect(
                call(
                        reviewer,
                        "PATCH",
                        "/school/cooperations/"
                            + cooperation.get("cooperationId").asString()
                            + "/decision",
                        f.school,
                        new Decision(
                                cooperation.get("version").asLong(),
                                decision,
                                reason,
                                "QA08-EO-" + decision,
                                missing
                        )
                ),
                200
        );
    }

    // Synthetic verification records are input fixtures
    // for overview reads, not evidence of verification workflow.
    private String seedVerification(
            String school,
            String state
    ) {

        String verificationId = key();

        var staff = f.user(
                Role.SCHOOL_STAFF,
                school
        );

        int inserted = f.jdbc.update("""
            INSERT INTO enterprise_verifications(
                id, enterprise_org_id, school_org_id,
                state, submission_no, registration_code,
                registered_name, address, contact_name,
                contact_email, contact_phone,
                evidence_file_ids_json,
                missing_fields_json,
                decision_ref,
                submitter_id, submitted_at,
                reviewer_id, reviewed_at,
                version, created_at, updated_at
            )
            SELECT
                ?, enterprise_org_id, ?,
                ?, 1, registration_code,
                registered_name, address, contact_name,
                contact_email, contact_phone,
                evidence_file_ids_json,
                IF(? = 'NEEDS_CHANGES',
                    JSON_ARRAY('address'), JSON_ARRAY()),
                'QA08-OVERVIEW-FIXTURE',
                submitter_id, UTC_TIMESTAMP(6),
                ?, UTC_TIMESTAMP(6),
                1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            FROM enterprise_verifications
            WHERE enterprise_org_id = ?
              AND school_org_id = ?
              AND state = 'APPROVED'
            """,
            verificationId,
            school,
            state,
            state,
            staff.id,
            f.enterprise,
            f.school
        );

        assertEquals(1, inserted);

        return verificationId;
    }

    private String newTerm(String school) {

        String term = key();

        f.jdbc.update("""
            INSERT INTO terms(
                id, school_org_id, term_code,
                start_date, end_date, status,
                version, created_at, updated_at
            )
            SELECT ?, ?, ?, start_date, end_date,
                   'ACTIVE', 1,
                   UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            FROM terms WHERE id = ?
            """,
            term,
            school,
            "QA08-" + key(),
            f.term
        );

        catalog(school, term);

        return term;
    }

    // EO01 - Draft demand KPI and soft deletion.
    @Test
    void EO01_draftDemandCountExcludesDeletedRecords()
            throws Exception {

        var first = create("QA08 EO01 remaining draft");
        var second = create("QA08 EO01 removed draft");

        assertEquals(
                2L,
                stateCount(readAll(DEMANDS), "DRAFT")
        );

        String removedId = second
                .get("demandId").asString();

        var deleted = eoExpect(
                call(
                        hr,
                        "PATCH",
                        DEMANDS + "/" + removedId + "/soft-delete",
                        f.enterprise,
                        new DemandLifecycle(
                                second.get("version").asLong(),
                                "QA08_UNUSED"
                        )
                ),
                200
        );

        assertFalse(
                deleted.get("softDeletedAt").isNull()
        );

        var active = readAll(DEMANDS);

        assertEquals(
                1L,
                stateCount(active, "DRAFT")
        );

        assertFalse(
                ids(active, "demandId").contains(removedId)
        );

        assertTrue(
                ids(active, "demandId")
                    .contains(first.get("demandId").asString())
        );

        assertEquals(
                count("""
                    SELECT COUNT(*) FROM demands
                    WHERE enterprise_org_id = ?
                      AND state = 'DRAFT'
                      AND soft_deleted_at IS NULL
                    """),
                stateCount(active, "DRAFT")
        );

        assertTrue(
                ids(
                    readAll(DEMANDS + "?includeDeleted=true"),
                    "demandId"
                ).contains(removedId)
        );
    }

    // EO02 - Cooperation KPI and database consistency.
    @Test
    void EO02_cooperationMetricsMatchDatabase()
            throws Exception {

        submit("QA08 EO02 submitted");

        decide(
                submit("QA08 EO02 approved"),
                "APPROVE"
        );

        decide(
                submit("QA08 EO02 revision"),
                "REQUEST_INFO"
        );

        decide(
                submit("QA08 EO02 rejected"),
                "REJECT"
        );

        var rows = readAll(
                COOPERATIONS + "?includeDecisionTime=true"
        );

        assertEquals(4, rows.size());

        for (String state : List.of(
                "SUBMITTED",
                "NEEDS_CHANGES",
                "APPROVED",
                "REJECTED"
        )) {

            long databaseCount = f.jdbc.queryForObject("""
                SELECT COUNT(*) FROM cooperations
                WHERE enterprise_org_id = ?
                  AND state = ?
                """, Long.class, f.enterprise, state);

            assertEquals(1L, databaseCount);

            assertEquals(
                    databaseCount,
                    stateCount(rows, state)
            );
        }

        assertEquals(
                2L,
                stateCount(rows, "SUBMITTED")
                    + stateCount(rows, "NEEDS_CHANGES")
        );

        for (var row : rows) {

            if (Set.of("APPROVED", "REJECTED")
                    .contains(row.get("state").asString())) {

                assertTrue(row.hasNonNull("decidedAt"));
            }
        }

        assertEquals(
                new HashSet<>(
                    f.jdbc.queryForList("""
                        SELECT id FROM cooperations
                        WHERE enterprise_org_id = ?
                        """, String.class, f.enterprise)
                ),
                ids(rows, "cooperationId")
        );
    }

    // EO03 - Verification states and school scope.
    @Test
    void EO03_verificationMetricsAndSchoolFilter()
            throws Exception {

        String secondSchool = f.org(
                Organization.Type.UNIVERSITY
        );

        String thirdSchool = f.org(
                Organization.Type.UNIVERSITY
        );

        String revisionId = seedVerification(
                secondSchool,
                "NEEDS_CHANGES"
        );

        seedVerification(
                thirdSchool,
                "REJECTED"
        );

        var rows = readAll(VERIFICATIONS);

        assertEquals(3, rows.size());

        assertEquals(1L, stateCount(rows, "APPROVED"));
        assertEquals(1L, stateCount(rows, "NEEDS_CHANGES"));
        assertEquals(1L, stateCount(rows, "REJECTED"));

        assertEquals(
                count("""
                    SELECT COUNT(*)
                    FROM enterprise_verifications
                    WHERE enterprise_org_id = ?
                      AND state = 'NEEDS_CHANGES'
                    """),
                stateCount(rows, "NEEDS_CHANGES")
        );

        var scoped = readAll(
                VERIFICATIONS
                    + "?schoolOrgId=" + secondSchool
        );

        assertEquals(
                Set.of(revisionId),
                ids(scoped, "verificationId")
        );

        assertEquals(
                "NEEDS_CHANGES",
                scoped.getFirst().get("state").asString()
        );

        assertEquals(
                secondSchool,
                scoped.getFirst()
                    .get("data")
                    .get("schoolOrgId").asString()
        );
    }

    // EO04 - School and term data isolation.
    @Test
    void EO04_schoolAndTermFiltersKeepCorrectScope()
            throws Exception {

        String secondSchool = f.org(
                Organization.Type.UNIVERSITY
        );

        String anotherTerm = newTerm(f.school);
        String foreignTerm = newTerm(secondSchool);

        String verification = seedVerification(
                secondSchool,
                "APPROVED"
        );

        var first = create(
                "QA08 EO04 original term"
        );

        var second = create(
                "QA08 EO04 other term",
                f.school,
                anotherTerm
        );

        var third = create(
                "QA08 EO04 other school",
                secondSchool,
                foreignTerm
        );

        var cooperation1 = draftCooperation(first);
        var cooperation2 = draftCooperation(second);
        var cooperation3 = draftCooperation(third);

        String scope1 = "?schoolOrgId=" + f.school
                + "&termId=" + f.term;

        String scope2 = "?schoolOrgId=" + f.school
                + "&termId=" + anotherTerm;

        String scope3 = "?schoolOrgId=" + secondSchool
                + "&termId=" + foreignTerm;

        assertEquals(
                Set.of(cooperation1.get("cooperationId").asString()),
                ids(
                    readAll(COOPERATIONS + scope1),
                    "cooperationId"
                )
        );

        assertEquals(
                Set.of(cooperation2.get("cooperationId").asString()),
                ids(
                    readAll(COOPERATIONS + scope2),
                    "cooperationId"
                )
        );

        assertEquals(
                Set.of(cooperation3.get("cooperationId").asString()),
                ids(
                    readAll(COOPERATIONS + scope3),
                    "cooperationId"
                )
        );

        assertEquals(
                Set.of(second.get("demandId").asString()),
                ids(readAll(DEMANDS + scope2), "demandId")
        );

        assertEquals(
                Set.of(third.get("demandId").asString()),
                ids(readAll(DEMANDS + scope3), "demandId")
        );

        String incompatible = "?schoolOrgId=" + secondSchool
                + "&termId=" + f.term;

        assertTrue(readAll(DEMANDS + incompatible).isEmpty());

        assertTrue(
                readAll(COOPERATIONS + incompatible).isEmpty()
        );

        // Verification belongs to a school, not a term.
        assertEquals(
                Set.of(verification),
                ids(
                    readAll(VERIFICATIONS
                        + "?schoolOrgId=" + secondSchool),
                    "verificationId"
                )
        );
    }

    // EO05 - Authorization and empty enterprise.
    @Test
    void EO05_foreignEnterpriseCannotReadOverviewData()
            throws Exception {

        create("QA08 EO05 private demand");
        submit("QA08 EO05 private cooperation");

        String foreignOrg = f.org(
                Organization.Type.ENTERPRISE
        );

        var foreignUser = f.user(
                Role.ENTERPRISE,
                foreignOrg
        );

        var foreignActor = f.login(
                foreignUser,
                null
        );

        var student = f.login(
                f.student,
                null
        );

        Map<String, String> resources = Map.of(
                DEMANDS, "demandId",
                COOPERATIONS, "cooperationId",
                VERIFICATIONS, "verificationId"
        );

        for (var resource : resources.entrySet()) {

            String path = resource.getKey();

            var before = ids(
                    readAll(path),
                    resource.getValue()
            );

            // A valid enterprise with no data sees zero rows.
            assertTrue(
                    readAll(
                        foreignActor,
                        path,
                        foreignOrg
                    ).isEmpty()
            );

            // Foreign enterprise cannot use the original scope.
            assertEquals(
                    403,
                    call(
                        foreignActor,
                        "GET",
                        path,
                        f.enterprise,
                        null
                    ).statusCode()
            );

            assertEquals(
                    403,
                    call(
                        hr,
                        "GET",
                        path,
                        foreignOrg,
                        null
                    ).statusCode()
            );

            assertEquals(
                    403,
                    call(
                        student,
                        "GET",
                        path,
                        f.enterprise,
                        null
                    ).statusCode()
            );

            assertEquals(
                    before,
                    ids(
                        readAll(path),
                        resource.getValue()
                    )
            );
        }
    }

    // EO06 - Real browser, real backend and real MySQL.
    @Test
    void EO06_browserStatisticsMatchMySQL()
            throws Exception {

        create("QA08 EO06 draft");

        submit("QA08 EO06 submitted");

        decide(
                submit("QA08 EO06 approved"),
                "APPROVE"
        );

        decide(
                submit("QA08 EO06 revision"),
                "REQUEST_INFO"
        );

        String secondSchool = f.org(
                Organization.Type.UNIVERSITY
        );

        seedVerification(
                secondSchool,
                "NEEDS_CHANGES"
        );

        long drafts = count("""
            SELECT COUNT(*) FROM demands
            WHERE enterprise_org_id = ?
              AND state = 'DRAFT'
              AND soft_deleted_at IS NULL
            """);

        long pending = count("""
            SELECT COUNT(*) FROM cooperations
            WHERE enterprise_org_id = ?
              AND state IN ('SUBMITTED', 'NEEDS_CHANGES')
            """);

        long approved = count("""
            SELECT COUNT(*) FROM cooperations
            WHERE enterprise_org_id = ?
              AND state = 'APPROVED'
            """);

        long verificationNeeds = count("""
            SELECT COUNT(*) FROM enterprise_verifications
            WHERE enterprise_org_id = ?
              AND state = 'NEEDS_CHANGES'
            """);

        long cooperationNeeds = count("""
            SELECT COUNT(*) FROM cooperations
            WHERE enterprise_org_id = ?
              AND state = 'NEEDS_CHANGES'
            """);

        long total = count("""
            SELECT COUNT(*) FROM cooperations
            WHERE enterprise_org_id = ?
            """) + count("""
            SELECT COUNT(*) FROM enterprise_verifications
            WHERE enterprise_org_id = ?
            """);

        assertEquals(2L, drafts);
        assertEquals(2L, pending);
        assertEquals(1L, approved);
        assertEquals(1L, verificationNeeds);

        var browserUser = f.user(
                Role.ENTERPRISE,
                f.enterprise
        );

        boolean windows = System.getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        String spec =
                "qa08-enterprise-overview.runtime.spec.ts";

        var builder = windows
                ? new ProcessBuilder(
                        "cmd.exe",
                        "/c",
                        "npm.cmd run test:e2e -- " + spec
                  )
                : new ProcessBuilder(
                        "npm", "run", "test:e2e",
                        "--", spec
                  );

        builder.directory(new File("web-demo"));

        var env = builder.environment();

        env.put("API_PROXY_TARGET",
                "http://localhost:" + f.port);

        env.put("QA08_EO_LIVE", "true");
        env.put("QA08_EO_EMAIL", browserUser.email);
        env.put("QA08_EO_PASSWORD", f.password);
        env.put("QA08_EO_ORG", f.enterprise);

        env.put("QA08_EO_DRAFTS",
                Long.toString(drafts));

        env.put("QA08_EO_PENDING",
                Long.toString(pending));

        env.put("QA08_EO_APPROVED",
                Long.toString(approved));

        env.put("QA08_EO_VERIFICATION",
                Long.toString(verificationNeeds));

        env.put("QA08_EO_TASKS",
                Long.toString(
                    cooperationNeeds + verificationNeeds
                ));

        env.put("QA08_EO_TOTAL",
                Long.toString(total));

        env.put(
                "E2E_REPORT_FILE",
                "../target/qa08-enterprise-overview-browser-results.xml"
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File(
                    "target/qa08-enterprise-overview-browser.log"
                )
        );

        var process = builder.start();

        if (!process.waitFor(180, TimeUnit.SECONDS)) {

            process.descendants().forEach(
                    child -> child.destroyForcibly()
            );

            process.destroyForcibly();

            fail("Browser timeout. See target browser log.");
        }

        assertEquals(
                0,
                process.exitValue(),
                "See target/qa08-enterprise-overview-browser.log"
        );
    }
}