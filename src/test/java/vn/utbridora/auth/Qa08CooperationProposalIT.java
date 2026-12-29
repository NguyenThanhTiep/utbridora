package vn.utbridora.auth;

import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.application.CooperationService.*;

import static org.junit.jupiter.api.Assertions.*;

class Qa08CooperationProposalIT extends Qa08IntegrationFixture {

    private static final String DEMANDS =
            "/enterprise/demands";

    private static final String ENTERPRISE =
            "/enterprise/cooperations";

    private static final String SCHOOL =
            "/school/cooperations";

    private T3OperationsIT.Browser hr;
    private T3OperationsIT.Browser reviewer;

    private static String key() {
        return UUID.randomUUID().toString();
    }

    @BeforeEach
    void prepareCooperation() throws Exception {

        // Grant the required school review permission.
        f.jdbc.update("""
            INSERT IGNORE INTO school_delegation_permissions
                (assignment_id, permission_code)
            VALUES (?, 'cooperation:school:review')
            """, f.sd);

        // Prepare the real academic catalog.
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

        hr = f.login(f.hr, null);
        reviewer = f.login(f.staff, null);
    }

    // Send real HTTP requests with authentication,
    // organization scope and CSRF protection.
    private HttpResponse<String> request(
            T3OperationsIT.Browser actor,
            String method,
            String path,
            String org,
            Object body,
            String operationKey
    ) throws Exception {

        var builder = HttpRequest.newBuilder(
                URI.create(
                    "http://localhost:" + f.port + "/api/v1" + path
                ))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .header("X-Organization-Id", org);

        if (actor.csrf != null) {
            builder.header("X-CSRF-TOKEN", actor.csrf);
        }

        if (operationKey != null) {
            builder.header("Idempotency-Key", operationKey);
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

    private JsonNode cpExpect(
            HttpResponse<String> response,
            int expectedStatus
    ) throws Exception {

        assertEquals(
                expectedStatus,
                response.statusCode(),
                response.body()
        );

        return f.json.readTree(response.body());
    }

    private void cpReject(
            HttpResponse<String> response,
            int status,
            String errorCode
    ) throws Exception {

        var data = cpExpect(response, status);

        assertEquals(
                errorCode,
                data.get("errorCode").asString(),
                response.body()
        );
    }

    private DemandInput input(String title, int quantity) {

        String catalogVersion = f.jdbc.queryForObject("""
            SELECT catalog_version
            FROM academic_catalogs
            WHERE term_id = ?
            """, String.class, f.term);

        Long taxonomyVersion = f.jdbc.queryForObject("""
            SELECT taxonomy_version
            FROM taxonomy_catalog_state
            WHERE id = 1
            """, Long.class);

        return new DemandInput(
                f.school,
                f.term,
                title,
                quantity,
                "QA08 cooperation internship demand",
                "Ho Chi Minh City",
                "Internship support",
                Instant.now().plusSeconds(86400),
                new RequiredCriteria(
                        List.of("IT"),
                        List.of(),
                        new DateRange(
                                LocalDate.parse("2027-02-01"),
                                LocalDate.parse("2027-05-01")
                        )
                ),
                List.of(),
                catalogVersion,
                "skills-v" + taxonomyVersion
        );
    }

    private JsonNode createDemand(String title)
            throws Exception {

        return cpExpect(
                request(
                        hr,
                        "POST",
                        DEMANDS,
                        f.enterprise,
                        input(title, 5),
                        key()
                ),
                201
        );
    }

    private JsonNode submitDemand(
            JsonNode demand,
            String operationKey
    ) throws Exception {

        return cpExpect(
                request(
                        hr,
                        "POST",
                        DEMANDS + "/submit-with-cooperation",
                        f.enterprise,
                        new Submit(
                                demand.get("demandId").asString(),
                                demand.get("version").asLong()
                        ),
                        operationKey
                ),
                200
        );
    }

    private JsonNode submitted(String title)
            throws Exception {

        return submitDemand(
                createDemand(title),
                key()
        ).get("cooperation");
    }

    private HttpResponse<String> decide(
            JsonNode cooperation,
            String decision,
            String reason,
            String reference,
            List<String> missingFields,
            String operationKey
    ) throws Exception {

        String id = cooperation
                .get("cooperationId").asString();

        return request(
                reviewer,
                "PATCH",
                SCHOOL + "/" + id + "/decision",
                f.school,
                new Decision(
                        cooperation.get("version").asLong(),
                        decision,
                        reason,
                        reference,
                        missingFields
                ),
                operationKey
        );
    }

    private long historyCount(
            String cooperationId,
            String operation
    ) {

        return f.jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM cooperation_history
            WHERE cooperation_id = ?
              AND operation = ?
            """, Long.class, cooperationId, operation);
    }

    private void assertDatabaseState(
            String id,
            String state,
            long version
    ) {

        assertEquals(
                state,
                f.jdbc.queryForObject("""
                    SELECT state
                    FROM cooperations
                    WHERE id = ?
                    """, String.class, id)
        );

        assertEquals(
                version,
                f.jdbc.queryForObject("""
                    SELECT version
                    FROM cooperations
                    WHERE id = ?
                    """, Long.class, id).longValue()
        );
    }

    private List<Object> snapshot(String id) {

        return List.of(

            f.jdbc.queryForMap("""
                SELECT state, version, submission_no, decision_ref
                FROM cooperations
                WHERE id = ?
                """, id),

            f.jdbc.queryForMap("""
                SELECT d.state, d.version, d.criteria_version
                FROM demands d
                JOIN cooperations c ON c.demand_id = d.id
                WHERE c.id = ?
                """, id),

            f.jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM cooperation_history
                WHERE cooperation_id = ?
                """, Long.class, id)
        );
    }

    private JsonNode history(String id)
            throws Exception {

        return cpExpect(
                request(
                        reviewer,
                        "GET",
                        SCHOOL + "/" + id + "/submission-history",
                        f.school,
                        null,
                        null
                ),
                200
        );
    }

    // CP01 - Submit cooperation and prevent duplication.
    @Test
    void CP01_submitCooperationOnlyOnce() throws Exception {

        var demand = createDemand("QA08 CP01 demand");

        String operationKey = key();

        var first = submitDemand(demand, operationKey);
        var replay = submitDemand(demand, operationKey);

        var cooperation = first.get("cooperation");

        String id = cooperation
                .get("cooperationId").asString();

        String demandId = demand
                .get("demandId").asString();

        assertEquals(
                id,
                replay.get("cooperation")
                        .get("cooperationId").asString()
        );

        assertEquals(
                "SUBMITTED",
                cooperation.get("state").asString()
        );

        assertEquals(
                1,
                cooperation.get("submissionNo").asInt()
        );

        assertEquals(
                "READY",
                first.get("demand").get("state").asString()
        );

        assertDatabaseState(
                id,
                "SUBMITTED",
                cooperation.get("version").asLong()
        );

        assertEquals(
                1L,
                f.jdbc.queryForObject("""
                    SELECT COUNT(*)
                    FROM cooperations
                    WHERE demand_id = ?
                    """, Long.class, demandId).longValue()
        );

        assertEquals(1L, historyCount(id, "SUBMIT"));

        assertEquals(
                "READY",
                f.jdbc.queryForObject("""
                    SELECT state
                    FROM demands
                    WHERE id = ?
                    """, String.class, demandId)
        );
    }

    // CP02 - Approve cooperation and persist one decision.
    @Test
    void CP02_schoolApprovesCooperation() throws Exception {

        var cooperation = submitted("QA08 CP02 approval");

        String id = cooperation
                .get("cooperationId").asString();

        long version = cooperation
                .get("version").asLong();

        String operationKey = key();

        var approved = cpExpect(
                decide(
                        cooperation,
                        "APPROVE",
                        null,
                        "QA08-APPROVED",
                        List.of(),
                        operationKey
                ),
                200
        );

        assertEquals(
                "APPROVED",
                approved.get("state").asString()
        );

        assertEquals(
                version + 1,
                approved.get("version").asLong()
        );

        // Replay the same approval request.
        cpExpect(
                decide(
                        cooperation,
                        "APPROVE",
                        null,
                        "QA08-APPROVED",
                        List.of(),
                        operationKey
                ),
                200
        );

        assertDatabaseState(id, "APPROVED", version + 1);

        assertEquals(1L, historyCount(id, "APPROVE"));

        var detail = cpExpect(
                request(
                        hr,
                        "GET",
                        ENTERPRISE + "/" + id,
                        f.enterprise,
                        null,
                        null
                ),
                200
        );

        assertEquals(
                "APPROVED",
                detail.get("cooperation")
                        .get("state").asString()
        );

        var result = history(id).get("content").get(0);

        assertEquals(
                "APPROVE",
                result.get("decision").asString()
        );

        assertEquals(
                "QA08-APPROVED",
                result.get("decisionRef").asString()
        );
    }

    // CP03 - Reject cooperation and prevent invalid review.
    @Test
    void CP03_schoolRejectsCooperation() throws Exception {

        var cooperation = submitted("QA08 CP03 rejection");

        String id = cooperation
                .get("cooperationId").asString();

        var rejected = cpExpect(
                decide(
                        cooperation,
                        "REJECT",
                        "SCHOOL_REJECTED",
                        "QA08-REJECTED",
                        List.of(),
                        key()
                ),
                200
        );

        assertEquals(
                "REJECTED",
                rejected.get("state").asString()
        );

        assertDatabaseState(
                id,
                "REJECTED",
                cooperation.get("version").asLong() + 1
        );

        var result = history(id).get("content").get(0);

        assertEquals(
                "REJECT",
                result.get("decision").asString()
        );

        assertEquals(
                "SCHOOL_REJECTED",
                result.get("reasonCode").asString()
        );

        assertEquals(1L, historyCount(id, "REJECT"));

        var before = snapshot(id);

        cpReject(
                decide(
                        rejected,
                        "APPROVE",
                        null,
                        "QA08-INVALID-APPROVAL",
                        List.of(),
                        key()
                ),
                409,
                "STATE_CONFLICT"
        );

        assertEquals(before, snapshot(id));

        assertEquals(0L, historyCount(id, "APPROVE"));
    }

    // CP04 - Request changes, revise and resubmit.
    @Test
    void CP04_revisionPreservesSubmissionHistory()
            throws Exception {

        var cooperation = submitted("QA08 CP04 original");

        String id = cooperation
                .get("cooperationId").asString();

        String demandId = cooperation
                .get("demandId").asString();

        var changes = cpExpect(
                decide(
                        cooperation,
                        "REQUEST_INFO",
                        "MISSING_INFORMATION",
                        "QA08-REQUEST-INFO",
                        List.of("description"),
                        key()
                ),
                200
        );

        assertEquals(
                "NEEDS_CHANGES",
                changes.get("state").asString()
        );

        assertEquals(
                "DRAFT",
                f.jdbc.queryForObject("""
                    SELECT state FROM demands WHERE id = ?
                    """, String.class, demandId)
        );

        Long demandVersion = f.jdbc.queryForObject("""
            SELECT version FROM demands WHERE id = ?
            """, Long.class, demandId);

        var edited = cpExpect(
                request(
                        hr,
                        "PATCH",
                        DEMANDS + "/" + demandId,
                        f.enterprise,
                        new UpdateDemand(
                                demandVersion,
                                input("QA08 CP04 revised", 8)
                        ),
                        key()
                ),
                200
        );

        // The school must still see the previous submission.
        var previousDetail = cpExpect(
                request(
                        reviewer,
                        "GET",
                        SCHOOL + "/" + id,
                        f.school,
                        null,
                        null
                ),
                200
        );

        assertEquals(
                "QA08 CP04 original",
                previousDetail.get("demand")
                        .get("data").get("title").asString()
        );

        var resubmitted = cpExpect(
                request(
                        hr,
                        "PATCH",
                        ENTERPRISE + "/" + id + "/submit",
                        f.enterprise,
                        new Resubmit(
                                changes.get("version").asLong(),
                                edited.get("version").asLong()
                        ),
                        key()
                ),
                200
        );

        assertEquals(
                "SUBMITTED",
                resubmitted.get("state").asString()
        );

        assertEquals(
                2,
                resubmitted.get("submissionNo").asInt()
        );

        var report = history(id);

        assertEquals(
                2,
                report.get("totalElements").asInt()
        );

        var current = report.get("content").get(0);
        var original = report.get("content").get(1);

        assertEquals(2, current.get("submissionNo").asInt());
        assertEquals(8, current.get("quantitySnapshot").asInt());

        assertEquals(1, original.get("submissionNo").asInt());
        assertEquals(5, original.get("quantitySnapshot").asInt());

        assertEquals(
                "REQUEST_INFO",
                original.get("decision").asString()
        );

        assertEquals(2L, historyCount(id, "SUBMIT"));
        assertEquals(1L, historyCount(id, "REQUEST_INFO"));

        var currentDetail = cpExpect(
                request(
                        reviewer,
                        "GET",
                        SCHOOL + "/" + id,
                        f.school,
                        null,
                        null
                ),
                200
        );

        assertEquals(
                "QA08 CP04 revised",
                currentDetail.get("demand")
                        .get("data").get("title").asString()
        );

        assertDatabaseState(
                id,
                "SUBMITTED",
                resubmitted.get("version").asLong()
        );
    }

    // CP05 - Reject stale versions and unauthorized actors.
    @Test
    void CP05_invalidRequestsCannotChangeDatabase()
            throws Exception {

        var cooperation = submitted("QA08 CP05 authorization");

        String id = cooperation
                .get("cooperationId").asString();

        long version = cooperation
                .get("version").asLong();

        var before = snapshot(id);

        // Stale optimistic-lock version.
        cpReject(
                request(
                        reviewer,
                        "PATCH",
                        SCHOOL + "/" + id + "/decision",
                        f.school,
                        new Decision(
                                version - 1,
                                "APPROVE",
                                null,
                                "QA08-STALE",
                                List.of()
                        ),
                        key()
                ),
                409,
                "VERSION_CONFLICT"
        );

        assertEquals(before, snapshot(id));

        // A student must not approve cooperation.
        var student = f.login(f.student, null);

        cpReject(
                request(
                        student,
                        "PATCH",
                        SCHOOL + "/" + id + "/decision",
                        f.school,
                        new Decision(
                                version,
                                "APPROVE",
                                null,
                                "QA08-UNAUTHORIZED",
                                List.of()
                        ),
                        key()
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        assertEquals(before, snapshot(id));

        assertDatabaseState(id, "SUBMITTED", version);

        assertEquals(0L, historyCount(id, "APPROVE"));
    }

    // CP06 - Filter cooperation state and verify pagination.
    @Test
    void CP06_listFilterAndPagination() throws Exception {

        var first = submitted("QA08 CP06 approved");
        var second = submitted("QA08 CP06 rejected");

        String firstId = first.get("cooperationId").asString();
        String secondId = second.get("cooperationId").asString();

        cpExpect(
                decide(
                        first,
                        "APPROVE",
                        null,
                        "QA08-LIST-APPROVE",
                        List.of(),
                        key()
                ),
                200
        );

        cpExpect(
                decide(
                        second,
                        "REJECT",
                        "SCHOOL_REJECTED",
                        "QA08-LIST-REJECT",
                        List.of(),
                        key()
                ),
                200
        );

        for (var entry : Map.of(
                "APPROVED", firstId,
                "REJECTED", secondId
        ).entrySet()) {

            var data = cpExpect(
                    request(
                            hr,
                            "GET",
                            ENTERPRISE
                                + "?termId=" + f.term
                                + "&state=" + entry.getKey()
                                + "&page=0&size=10",
                            f.enterprise,
                            null,
                            null
                    ),
                    200
            );

            assertEquals(
                    1,
                    data.get("totalElements").asInt()
            );

            assertEquals(
                    entry.getValue(),
                    data.get("content").get(0)
                            .get("cooperationId").asString()
            );
        }

        Set<String> found = new HashSet<>();

        // Check two separate school list pages.
        for (int page = 0; page < 2; page++) {

            var data = cpExpect(
                    request(
                            reviewer,
                            "GET",
                            SCHOOL
                                + "?termId=" + f.term
                                + "&page=" + page
                                + "&size=1",
                            f.school,
                            null,
                            null
                    ),
                    200
            );

            assertEquals(
                    2,
                    data.get("totalElements").asInt()
            );

            assertEquals(
                    2,
                    data.get("totalPages").asInt()
            );

            assertEquals(
                    1,
                    data.get("content").size()
            );

            assertTrue(
                    found.add(
                        data.get("content").get(0)
                            .get("cooperationId").asString()
                    )
            );
        }

        assertEquals(Set.of(firstId, secondId), found);

        cpReject(
                request(
                        hr,
                        "GET",
                        ENTERPRISE + "?page=-1&size=10",
                        f.enterprise,
                        null,
                        null
                ),
                400,
                "INVALID_PAGINATION"
        );
    }
}