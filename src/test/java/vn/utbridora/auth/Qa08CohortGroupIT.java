package vn.utbridora.auth;

import java.io.File;
import java.util.*;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.BatchCases;
import vn.utbridora.auth.support.QuietSql;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.bootstrap.admin.email=",
        "app.bootstrap.admin.password=",
        "app.t5.placement-delivery.enabled=false",
        "app.t5.placement-activation.enabled=false",
        "app.t3.week3.http.enabled=true",
        "app.t3.case-closure-delivery.enabled=false",
        "app.notification-center.enabled=false",
        "app.onboarding.mail.worker-enabled=false"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08CohortGroupIT {

    @Autowired
    ApplicationContext context;

    @LocalServerPort
    int port;

    private T3OperationsIT f;
    private T3OperationsIT.Browser hr;
    private String firstCase;

    private static final String BASE = "/t3/cohorts";

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        T3OperationsIT.db(registry);
    }

    @BeforeAll
    void initialize() {
        QuietSql.apply();

        f = new T3OperationsIT();

        context.getAutowireCapableBeanFactory()
                .autowireBean(f);

        f.port = port;
        f.hash();
    }

    @BeforeEach
    void prepareFixture() throws Exception {
        f.fixture();
        f.schoolCapabilities();

        firstCase = f.readyCase();

        hr = f.login(f.hr, f.hrGrant);
    }

    private String id() {
        return T3OperationsIT.id();
    }

    private long number(String sql, Object... args) {
        return Objects.requireNonNull(
                f.jdbc.queryForObject(
                        sql, Long.class, args
                )
        );
    }

    private long cohortVersion(String cohort) {
        return number(
                "SELECT version FROM internship_cohorts WHERE id=?",
                cohort
        );
    }

    private long groupVersion(String group) {
        return number(
                "SELECT version FROM internship_groups WHERE id=?",
                group
        );
    }

    private long memberCount(String cohort) {
        return number(
                "SELECT COUNT(*) FROM internship_cohort_cases WHERE cohort_id=?",
                cohort
        );
    }

    private long groupCount(String cohort) {
        return number(
                "SELECT COUNT(*) FROM internship_groups WHERE cohort_id=?",
                cohort
        );
    }

    private long historyCount(String cohort) {
        return number(
                "SELECT COUNT(*) FROM internship_group_history WHERE cohort_id=?",
                cohort
        );
    }

    private JsonNode request(
            T3OperationsIT.Browser actor,
            String method,
            String path,
            Object body,
            String key,
            int status
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                    actor.call(
                        method,
                        path,
                        body,
                        key,
                        !"GET".equals(method)
                    ),
                    status
                )
        );
    }

    private JsonNode get(
            T3OperationsIT.Browser actor,
            String path
    ) throws Exception {
        return request(
                actor, "GET", path,
                null, null, 200
        );
    }

    private JsonNode post(
            String path,
            Object body,
            int status
    ) throws Exception {
        return request(
                hr, "POST", path,
                body, id(), status
        );
    }

    private String createCohort() throws Exception {

        var result = post(
                BASE,
                Map.of(
                    "termId", f.term,
                    "code", "QA08-" + id(),
                    "name", "QA08 Internship Cohort"
                ),
                201
        );

        return result.get("cohortId").asString();
    }

    private String extraPlacement() {

        var student = f.user(
                Role.STUDENT,
                f.school
        );

        String placement = f.placement(student.id);

        f.consume(f.publish(placement));

        return placement;
    }

    private BatchCases batch(
            long version,
            List<String> placements
    ) {
        return new BatchCases(
                version,
                placements.stream()
                          .map(UUID::fromString)
                          .toList(),
                null,
                null
        );
    }

    private JsonNode intake(
            String cohort,
            long version,
            List<String> placements
    ) throws Exception {

        return post(
                BASE + "/" + cohort + "/members:batch",
                batch(version, placements),
                200
        );
    }

    private JsonNode preview(
            String cohort,
            int size,
            long version
    ) throws Exception {

        return post(
                BASE + "/" + cohort + "/groups:auto",
                Map.of(
                    "mode", "PREVIEW",
                    "groupSize", size,
                    "expectedCohortVersion", version
                ),
                200
        );
    }

    private Map<String, Object> confirmBody(
            JsonNode plan,
            long version
    ) {
        return Map.of(
                "mode", "CONFIRM",
                "planId", plan.get("planId").asString(),
                "expectedCohortVersion", version
        );
    }

    private JsonNode confirm(
            String cohort,
            JsonNode plan,
            long version
    ) throws Exception {

        return post(
                BASE + "/" + cohort + "/groups:auto",
                confirmBody(plan, version),
                200
        );
    }

    private String outcome(
            JsonNode result,
            String placementId
    ) {
        for (var item : result.get("items")) {
            if (placementId.equals(
                    item.get("placementId").asString()
            )) {
                return item.get("outcome").asString();
            }
        }

        throw new AssertionError(
                "Missing placement result: " + placementId
        );
    }

    private List<String> values(
            JsonNode array,
            String field
    ) {
        var result = new ArrayList<String>();

        for (var item : array) {
            result.add(item.get(field).asString());
        }

        return result;
    }

    // CG01: Create cohort, enforce unique code
    // and replay the same idempotent request.

    @Test
    void CG01_createCohortAndRejectDuplicateCode()
            throws Exception {

        String code = "QA08-" + id();
        String key = id();

        var body = Map.of(
                "termId", f.term,
                "code", code,
                "name", "QA08 Cohort"
        );

        var first = request(
                hr, "POST", BASE,
                body, key, 201
        );

        String cohort = first.get("cohortId").asString();

        assertEquals(
                f.enterprise,
                first.get("enterpriseOrgId").asString()
        );

        assertEquals(
                f.school,
                first.get("schoolOrgId").asString()
        );

        assertEquals(
                f.term,
                first.get("termId").asString()
        );

        assertEquals(1L, cohortVersion(cohort));

        var replay = request(
                hr, "POST", BASE,
                body, key, 201
        );

        assertEquals(first, replay);

        var duplicate = request(
                hr, "POST", BASE,
                body, id(), 409
        );

        assertEquals(
                "DUPLICATE_COHORT",
                duplicate.get("errorCode").asString()
        );

        assertEquals(
                1L,
                number("""
                    SELECT COUNT(*)
                    FROM internship_cohorts
                    WHERE enterprise_org_id=?
                      AND school_org_id=?
                      AND term_id=?
                      AND code=?
                    """,
                    f.enterprise,
                    f.school,
                    f.term,
                    code
                )
        );

        var list = get(
                hr,
                BASE + "?termId=" + f.term
        );

        assertTrue(
                values(
                    list.get("content"),
                    "cohortId"
                ).contains(cohort)
        );

        var unauthorized = f.login(f.student, null);

        var denied = unauthorized.call(
                "POST", BASE, body, id(), true
        );

        assertEquals(403, denied.statusCode());

        assertEquals(0L, memberCount(cohort));
    }

    // CG02: Accept valid placements and prevent
    // duplicate enrollment across cohorts.

    @Test
    void CG02_intakeDoesNotDuplicateMembership()
            throws Exception {

        String cohort = createCohort();
        String otherCohort = createCohort();

        String unavailable = id();
        String key = id();

        String path =
                BASE + "/" + cohort + "/members:batch";

        var body = batch(
                1L,
                List.of(f.placement, unavailable)
        );

        long beforeCaseVersion =
                f.caseVersion(firstCase);

        var result = request(
                hr, "POST", path,
                body, key, 200
        );

        assertEquals(
                "ADDED",
                outcome(result, f.placement)
        );

        assertEquals(
                "INVALID",
                outcome(result, unavailable)
        );

        assertEquals(1L, memberCount(cohort));
        assertEquals(2L, cohortVersion(cohort));

        assertEquals(
                beforeCaseVersion + 1,
                f.caseVersion(firstCase)
        );

        var replay = request(
                hr, "POST", path,
                body, key, 200
        );

        assertEquals(result, replay);

        assertEquals(1L, memberCount(cohort));
        assertEquals(2L, cohortVersion(cohort));

        var alreadyPresent = intake(
                cohort,
                2L,
                List.of(f.placement)
        );

        assertEquals(
                "ALREADY_PRESENT",
                outcome(alreadyPresent, f.placement)
        );

        var elsewhere = intake(
                otherCohort,
                1L,
                List.of(f.placement)
        );

        assertEquals(
                "INVALID",
                outcome(elsewhere, f.placement)
        );

        assertEquals(
                0L,
                memberCount(otherCohort)
        );

        assertEquals(
                1L,
                number("""
                    SELECT COUNT(*)
                    FROM internship_cohort_cases
                    WHERE case_id=?
                    """,
                    firstCase
                )
        );

        assertEquals(
                beforeCaseVersion + 1,
                f.caseVersion(firstCase)
        );
    }

    // CG03: Preview is non-mutating for membership.
    // Confirm groups of 2 and 1 without duplicates.

    @Test
    void CG03_previewAndConfirmPreserveAllStudents()
            throws Exception {

        String cohort = createCohort();

        String second = extraPlacement();
        String third = extraPlacement();

        intake(
                cohort,
                1L,
                List.of(f.placement, second, third)
        );

        Set<String> expectedCases = Set.of(
                firstCase,
                f.caseId(second),
                f.caseId(third)
        );

        var plan = preview(cohort, 2, 2L);

        assertEquals(
                2,
                plan.get("groups").size()
        );

        assertEquals(
                2,
                plan.get("groups")
                    .get(0).get("caseIds").size()
        );

        assertEquals(
                1,
                plan.get("groups")
                    .get(1).get("caseIds").size()
        );

        assertEquals(0L, groupCount(cohort));
        assertEquals(0L, historyCount(cohort));

        assertEquals(
                3L,
                number("""
                    SELECT COUNT(*)
                    FROM internship_cohort_cases
                    WHERE cohort_id=?
                      AND group_id IS NULL
                    """,
                    cohort
                )
        );

        assertEquals(2L, cohortVersion(cohort));

        String key = id();

        var body = new HashMap<>(
                confirmBody(plan, 2L)
        );

        body.put(
                "groupNames",
                List.of(
                    Map.of(
                        "ordinal", 1,
                        "name", "QA08 Group A"
                    ),
                    Map.of(
                        "ordinal", 2,
                        "name", "QA08 Group B"
                    )
                )
        );

        String path =
                BASE + "/" + cohort + "/groups:auto";

        var result = request(
                hr, "POST", path,
                body, key, 200
        );

        assertEquals(2, result.size());
        assertEquals(2L, groupCount(cohort));
        assertEquals(3L, historyCount(cohort));
        assertEquals(3L, cohortVersion(cohort));

        Set<String> actualCases = new HashSet<>();

        for (var group : result) {
            for (var member : group.get("caseIds")) {
                assertTrue(
                    actualCases.add(member.asString()),
                    "Duplicated case in grouping result"
                );
            }
        }

        assertEquals(expectedCases, actualCases);

        var storedCases = f.jdbc.queryForList(
                """
                SELECT case_id
                FROM internship_cohort_cases
                WHERE cohort_id=?
                  AND group_id IS NOT NULL
                """,
                String.class,
                cohort
        );

        assertEquals(
                expectedCases,
                new HashSet<>(storedCases)
        );

        assertEquals(
                Set.of("QA08 Group A", "QA08 Group B"),
                new HashSet<>(
                    f.jdbc.queryForList(
                        """
                        SELECT name
                        FROM internship_groups
                        WHERE cohort_id=?
                        """,
                        String.class,
                        cohort
                    )
                )
        );

        var replay = request(
                hr, "POST", path,
                body, key, 200
        );

        assertEquals(result, replay);
        assertEquals(2L, groupCount(cohort));
        assertEquals(3L, historyCount(cohort));
    }

    // CG04: A changed cohort must invalidate
    // the previous grouping plan.

    @Test
    void CG04_stalePlanCannotCreateGroups()
            throws Exception {

        String cohort = createCohort();

        intake(
                cohort,
                1L,
                List.of(f.placement)
        );

        var oldPlan = preview(cohort, 2, 2L);

        String second = extraPlacement();

        intake(
                cohort,
                2L,
                List.of(second)
        );

        assertEquals(3L, cohortVersion(cohort));

        long firstVersion =
                f.caseVersion(firstCase);

        long secondVersion =
                f.caseVersion(f.caseId(second));

        var conflict = request(
                hr,
                "POST",
                BASE + "/" + cohort + "/groups:auto",
                confirmBody(oldPlan, 2L),
                id(),
                409
        );

        assertEquals(
                "VERSION_CONFLICT",
                conflict.get("errorCode").asString()
        );

        assertEquals(0L, groupCount(cohort));
        assertEquals(0L, historyCount(cohort));
        assertEquals(2L, memberCount(cohort));
        assertEquals(3L, cohortVersion(cohort));

        assertEquals(
                firstVersion,
                f.caseVersion(firstCase)
        );

        assertEquals(
                secondVersion,
                f.caseVersion(f.caseId(second))
        );

        for (int invalid : List.of(0, 1001)) {

            request(
                hr,
                "POST",
                BASE + "/" + cohort + "/groups:auto",
                Map.of(
                    "mode", "PREVIEW",
                    "groupSize", invalid,
                    "expectedCohortVersion", 3
                ),
                id(),
                400
            );
        }

        var newPlan = preview(cohort, 2, 3L);

        var groups = confirm(cohort, newPlan, 3L);

        assertEquals(1, groups.size());
        assertEquals(2, groups.get(0).get("caseIds").size());

        assertEquals(1L, groupCount(cohort));
        assertEquals(2L, historyCount(cohort));
    }

    // CG05: Rename, reject duplicate assignment,
    // move a case and retain the exact history.

    @Test
    void CG05_moveMemberAndPreserveHistory()
            throws Exception {

        String cohort = createCohort();
        String second = extraPlacement();

        intake(
                cohort,
                1L,
                List.of(f.placement, second)
        );

        var groups = confirm(
                cohort,
                preview(cohort, 1, 2L),
                2L
        );

        String source = groups.get(0)
                .get("groupId").asString();

        String target = groups.get(1)
                .get("groupId").asString();

        String movedCase = groups.get(0)
                .get("caseIds")
                .get(0).asString();

        long oldNameVersion = groupVersion(source);

        post(
                "/t3/groups/" + source + "/name",
                Map.of(
                    "expectedVersion", oldNameVersion,
                    "name", "QA08 Renamed Group"
                ),
                200
        );

        assertEquals(
                "QA08 Renamed Group",
                f.jdbc.queryForObject(
                    "SELECT name FROM internship_groups WHERE id=?",
                    String.class,
                    source
                )
        );

        assertEquals(
                oldNameVersion + 1,
                groupVersion(source)
        );

        request(
                hr,
                "POST",
                "/t3/groups/" + source + "/name",
                Map.of(
                    "expectedVersion", oldNameVersion,
                    "name", "Stale name"
                ),
                id(),
                409
        );

        assertEquals(
                "QA08 Renamed Group",
                f.jdbc.queryForObject(
                    "SELECT name FROM internship_groups WHERE id=?",
                    String.class,
                    source
                )
        );

        long cv = f.caseVersion(movedCase);
        long sv = groupVersion(source);
        long tv = groupVersion(target);

        long beforeHistory = historyCount(cohort);

        var duplicate = request(
                hr,
                "POST",
                "/t3/groups/" + target + "/members",
                Map.of(
                    "caseId", movedCase,
                    "expectedCaseVersion", cv,
                    "expectedGroupVersion", tv
                ),
                id(),
                409
        );

        assertEquals(
                "GROUP_MEMBERSHIP_CONFLICT",
                duplicate.get("errorCode").asString()
        );

        assertEquals(
                beforeHistory,
                historyCount(cohort)
        );

        assertEquals(sv, groupVersion(source));
        assertEquals(tv, groupVersion(target));

        var move = Map.of(
                "caseId", movedCase,
                "toGroupId", target,
                "expectedCaseVersion", cv,
                "expectedFromGroupVersion", sv,
                "expectedToGroupVersion", tv,
                "reasonCode", "GROUP_REBALANCE"
        );

        String path =
                "/t3/groups/" + source + "/members:move";

        String key = id();

        var moved = request(
                hr, "POST", path,
                move, key, 200
        );

        assertEquals(
                target,
                moved.get("toGroupId").asString()
        );

        assertEquals(
                target,
                f.jdbc.queryForObject(
                    """
                    SELECT group_id
                    FROM internship_cohort_cases
                    WHERE case_id=?
                    """,
                    String.class,
                    movedCase
                )
        );

        assertEquals(cv + 1, f.caseVersion(movedCase));
        assertEquals(sv + 1, groupVersion(source));
        assertEquals(tv + 1, groupVersion(target));

        assertEquals(
                beforeHistory + 1,
                historyCount(cohort)
        );

        assertEquals(
                1L,
                number("""
                    SELECT COUNT(*)
                    FROM internship_group_history
                    WHERE cohort_id=?
                      AND case_id=?
                      AND from_group_id=?
                      AND to_group_id=?
                      AND reason_code='GROUP_REBALANCE'
                    """,
                    cohort,
                    movedCase,
                    source,
                    target
                )
        );

        var replay = request(
                hr, "POST", path,
                move, key, 200
        );

        assertEquals(moved, replay);

        request(
                hr, "POST", path,
                move, id(), 409
        );

        assertEquals(
                beforeHistory + 1,
                historyCount(cohort)
        );

        assertEquals(2L, memberCount(cohort));
    }

    // CG06: Real Mentor invitation and acceptance,
    // group-scoped access and permission denial.

    @Test
    void CG06_mentorAssignmentEnforcesGroupScope()
            throws Exception {

        String cohort = createCohort();

        String second = extraPlacement();

        intake(
                cohort,
                1L,
                List.of(f.placement, second)
        );

        var groups = confirm(
                cohort,
                preview(cohort, 1, 2L),
                2L
        );

        String ownGroup = groups.get(0)
                .get("groupId").asString();

        String otherGroup = groups.get(1)
                .get("groupId").asString();

        var invitation = post(
                "/t3/mentor-invitations",
                Map.of(
                    "email", f.mentor.email,
                    "enterpriseOrgId", f.enterprise,
                    "termId", f.term,
                    "groupIds", List.of(ownGroup),
                    "decisionRef", "QA08 Mentor assignment"
                ),
                202
        );

        String inviteId = invitation
                .get("invitationId").asString();

        assertEquals(
                "MEMBERSHIP_PENDING",
                invitation.get("state").asString()
        );

        assertEquals(
                0L,
                number("""
                    SELECT COUNT(*)
                    FROM internship_context_assignments
                    WHERE mentor_invitation_id=?
                    """,
                    inviteId
                )
        );

        var outsider = f.login(
                f.otherStudent,
                null
        );

        request(
                outsider,
                "POST",
                "/t3/mentor-invitations/" + inviteId + "/accept",
                Map.of("expectedVersion", 1),
                id(),
                404
        );

        var mentorSession = f.login(f.mentor, null);

        var accepted = request(
                mentorSession,
                "POST",
                "/t3/mentor-invitations/" + inviteId + "/accept",
                Map.of("expectedVersion", 1),
                id(),
                200
        );

        assertEquals(
                "ACCEPTED",
                accepted.get("state").asString()
        );

        String assignment = f.jdbc.queryForObject(
                """
                SELECT id
                FROM internship_context_assignments
                WHERE mentor_invitation_id=?
                  AND group_id=?
                  AND active=true
                """,
                String.class,
                inviteId,
                ownGroup
        );

        assertNotNull(assignment);

        var mentor = f.login(
                f.mentor,
                assignment
        );

        var visible = get(
                mentor,
                "/t3/mentors/me/groups"
        );

        assertEquals(
                List.of(ownGroup),
                values(
                    visible.get("content"),
                    "groupId"
                )
        );

        var roster = get(
                mentor,
                "/t3/groups/" + ownGroup + "/members"
        );

        assertEquals(
                1,
                roster.get("members").size()
        );

        var denied = mentor.call(
                "GET",
                "/t3/groups/" + otherGroup + "/members",
                null, null, false
        );

        assertTrue(
                Set.of(403, 404)
                   .contains(denied.statusCode()),
                denied.body()
        );

        long versionBefore = groupVersion(ownGroup);

        request(
                mentor,
                "POST",
                "/t3/groups/" + ownGroup + "/name",
                Map.of(
                    "expectedVersion", versionBefore,
                    "name", "Unauthorized rename"
                ),
                id(),
                403
        );

        assertEquals(
                versionBefore,
                groupVersion(ownGroup)
        );
    }

    // CG07: Real browser, HTTP backend and MySQL.

    @Test
    @EnabledIfSystemProperty(
        named = "frontend.e2e",
        matches = "true"
    )
    void CG07_browserCreatesCohortAndGroups()
            throws Exception {

        String second = extraPlacement();
        String third = extraPlacement();

        List<String> placements = List.of(
                f.placement,
                second,
                third
        );

        boolean windows = System
                .getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        var builder = windows
                ? new ProcessBuilder(
                    "cmd.exe", "/c",
                    "npx.cmd playwright test tests/qa08-cohort-group-runtime.spec.ts"
                )
                : new ProcessBuilder(
                    "npx", "playwright", "test",
                    "tests/qa08-cohort-group-runtime.spec.ts"
                );

        builder.directory(new File("web-demo"));

        var env = builder.environment();

        env.put(
                "API_PROXY_TARGET",
                "http://localhost:" + port
        );

        env.put("E2E_PORT", "5197");

        env.put(
                "E2E_REPORT_FILE",
                "../target/qa08-cg-browser-results.xml"
        );

        env.put("QA08_CG_E2E", "true");
        env.put("QA08_CG_EMAIL", f.hr.email);
        env.put("QA08_CG_PASSWORD", f.password);
        env.put("QA08_CG_ASSIGNMENT", f.hrGrant);

        env.put(
                "QA08_CG_PLACEMENTS",
                String.join(",", placements)
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File("target/qa08-cg-browser.log")
        );

        Process process = builder.start();

        try {

            assertTrue(
                process.waitFor(5, TimeUnit.MINUTES),
                "Playwright exceeded timeout"
            );

            assertEquals(
                0,
                process.exitValue(),
                "See target/qa08-cg-browser.log"
            );

        } finally {

            if (process.isAlive()) {
                process.descendants().forEach(
                    ProcessHandle::destroyForcibly
                );

                process.destroyForcibly();
            }
        }

        String cohort = f.jdbc.queryForObject(
                """
                SELECT id
                FROM internship_cohorts
                WHERE term_id=?
                  AND enterprise_org_id=?
                  AND code='QA08-CG-UI'
                """,
                String.class,
                f.term,
                f.enterprise
        );

        assertNotNull(cohort);

        assertEquals(3L, memberCount(cohort));
        assertEquals(2L, groupCount(cohort));
        assertEquals(3L, historyCount(cohort));

        var actualCases = f.jdbc.queryForList(
                """
                SELECT case_id
                FROM internship_cohort_cases
                WHERE cohort_id=?
                  AND group_id IS NOT NULL
                """,
                String.class,
                cohort
        );

        assertEquals(
                Set.of(
                    firstCase,
                    f.caseId(second),
                    f.caseId(third)
                ),
                new HashSet<>(actualCases)
        );

        var sizes = f.jdbc.queryForList(
                """
                SELECT COUNT(*)
                FROM internship_cohort_cases
                WHERE cohort_id=?
                GROUP BY group_id
                ORDER BY COUNT(*)
                """,
                Long.class,
                cohort
        );

        assertEquals(
                List.of(1L, 2L),
                sizes
        );
    }
}