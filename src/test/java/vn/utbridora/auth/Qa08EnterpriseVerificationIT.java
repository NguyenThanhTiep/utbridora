package vn.utbridora.auth;

import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MySQLContainer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.user.*;
import vn.utbridora.auth.support.ClamdFixture;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.bootstrap.admin.email=",
        "app.bootstrap.admin.password=",
        "app.demo.local.enabled=false",
        "app.files.scan.enabled=true",
        "app.t5.placement-delivery.enabled=false",
        "app.cooperation.tax-verification.mode=mock",
        "app.cooperation.tax-verification.strict-submit-validation=false",
        "app.cooperation.tax-verification.automatic.initial-delay-ms=3600000"
    }
)
class Qa08EnterpriseVerificationIT {

    private static final MySQLContainer<?> MYSQL =
        new MySQLContainer<>("mysql:8.4");

    private static final varHolder unused = null;

    private static final org.testcontainers.containers.GenericContainer<?> CLAMD =
        ClamdFixture.start();

    private static final Path STORAGE = storage();

    private static final String ENTERPRISE =
        "/enterprise/verifications";

    private static final String SCHOOL =
        "/school/verifications";

    static {
        MYSQL.start();
    }

    private static Path storage() {
        try {
            return Files.createTempDirectory("qa08-ev-");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {

        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);

        registry.add("app.files.storage-root", STORAGE::toString);
        registry.add("app.files.scan.host", CLAMD::getHost);
        registry.add(
            "app.files.scan.port",
            () -> CLAMD.getMappedPort(3310)
        );
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    UserRepository users;

    @Autowired
    MembershipRepository memberships;

    @Autowired
    OrganizationRepository organizations;

    @Autowired
    PasswordEncoder encoder;

    private final JsonMapper json =
        JsonMapper.builder().build();

    private final String password =
        "QA08-Test-" + UUID.randomUUID();

    private String enterpriseId;
    private String schoolId;
    private String companyName;

    private UserAccount owner;
    private UserAccount reviewer;

    private Session enterprise;
    private Session school;

    private static String key() {
        return UUID.randomUUID().toString();
    }

    private String organization(Organization.Type type) {

        Organization organization = new Organization();

        organization.name = "QA08 " + key();
        organization.type = type;
        organization.status = Organization.Status.VERIFIED;

        return organizations.saveAndFlush(organization).id;
    }

    private UserAccount user(Role role, String organizationId) {

        UserAccount account = new UserAccount();

        account.email = key() + "@example.test";
        account.displayName = "QA08 Synthetic User";
        account.passwordHash = encoder.encode(password);
        account.status = AccountStatus.ACTIVE;

        account = users.saveAndFlush(account);

        Membership membership = new Membership();

        membership.userId = account.id;
        membership.organizationId = organizationId;
        membership.role = role;
        membership.active = true;

        memberships.saveAndFlush(membership);

        return account;
    }

    @BeforeEach
    void setup() throws Exception {

        enterpriseId = organization(
            Organization.Type.ENTERPRISE
        );

        schoolId = organization(
            Organization.Type.UNIVERSITY
        );

        companyName = "QA08 EV " + key();

        owner = user(Role.ENTERPRISE, enterpriseId);

        reviewer = user(Role.SCHOOL_STAFF, schoolId);

        UserAccount admin = user(Role.ADMIN, null);

        String term = key();
        String delegation = key();

        // Du lieu tien de cho moi bai test.

        jdbc.update("""
            INSERT INTO terms(
                id, school_org_id, term_code,
                start_date, end_date, status,
                version, created_at, updated_at
            )
            VALUES(
                ?, ?, ?,
                DATE_SUB(UTC_DATE(), INTERVAL 30 DAY),
                DATE_ADD(UTC_DATE(), INTERVAL 365 DAY),
                'ACTIVE', 1,
                UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            )
            """,
            term, schoolId, "QA08-" + key()
        );

        jdbc.update("""
            INSERT INTO school_delegations(
                id, user_id, school_org_id, term_id,
                granted_by, decision_ref,
                profile_read_fields_json,
                valid_from, valid_until,
                active, version
            )
            VALUES(
                ?, ?, ?, ?, ?,
                'QA08-ISOLATED-TEST',
                JSON_ARRAY(),
                DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 DAY),
                DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 1 DAY),
                true, 1
            )
            """,
            delegation,
            reviewer.id,
            schoolId,
            term,
            admin.id
        );

        jdbc.update("""
            INSERT INTO school_delegation_permissions(
                assignment_id, permission_code
            )
            VALUES(
                ?, 'enterprise_verification:school:review'
            )
            """, delegation
        );

        enterprise = login(owner, enterpriseId);

        school = login(reviewer, schoolId);
    }

    // Real HTTP session.

    private class Session {

        final HttpClient client = HttpClient.newBuilder()
            .cookieHandler(
                new CookieManager(
                    null, CookiePolicy.ACCEPT_ALL
                )
            )
            .build();

        String organization;
        String csrf;

        HttpResponse<String> request(
            String method,
            String path,
            Object data,
            String operationKey
        ) throws Exception {

            var request = HttpRequest.newBuilder(
                URI.create(
                    "http://127.0.0.1:" + port
                    + "/api/v1" + path
                )
            )
            .timeout(Duration.ofSeconds(30))
            .header("Content-Type", "application/json");

            if (organization != null) {
                request.header(
                    "X-Organization-Id", organization
                );
            }

            if (csrf != null) {
                request.header("X-CSRF-TOKEN", csrf);
            }

            if (operationKey != null) {
                request.header(
                    "Idempotency-Key", operationKey
                );
            }

            var body = data == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(
                    json.writeValueAsString(data)
                );

            return client.send(
                request.method(method, body).build(),
                HttpResponse.BodyHandlers.ofString()
            );
        }

        void refreshCsrf() throws Exception {

            csrf = expect(
                request("GET", "/auth/csrf", null, null),
                200
            ).get("token").asString();
        }
    }

    private Session login(
        UserAccount account,
        String organization
    ) throws Exception {

        Session session = new Session();

        session.refreshCsrf();

        expect(
            session.request(
                "POST", "/auth/login",
                Map.of(
                    "email", account.email,
                    "password", password
                ),
                null
            ), 200
        );

        session.refreshCsrf();
        session.organization = organization;

        return session;
    }

    private JsonNode expect(
        HttpResponse<String> response,
        int status
    ) {

        assertEquals(
            status,
            response.statusCode(),
            response.body()
        );

        return json.readTree(response.body());
    }

    private void reject(
        HttpResponse<String> response,
        int status,
        String code
    ) {

        JsonNode body = expect(response, status);

        assertEquals(
            code,
            body.get("errorCode").asString()
        );
    }

    private Map<String, Object> input(
        String targetSchool,
        String previous,
        List<String> evidence
    ) {

        Map<String, Object> data =
            new LinkedHashMap<>();

        data.put("schoolOrgId", targetSchool);
        data.put("previousVerificationId", previous);
        data.put("registrationCode", "DEMO-123");
        data.put("registeredName", companyName);
        data.put("address", "QA08 synthetic address");
        data.put("contactName", "QA08 Contact");
        data.put("contactEmail", "qa08@example.test");
        data.put("contactPhone", "0901234567");
        data.put("evidenceFileIds", evidence);

        return data;
    }

    private Map<String, Object> decision(
        long version,
        String action,
        List<String> missingFields
    ) {

        Map<String, Object> data =
            new LinkedHashMap<>();

        data.put("expectedVersion", version);
        data.put("decision", action);

        data.put(
            "reasonCode",
            action.equals("APPROVE")
                ? null : "MISSING_DATA"
        );

        data.put("decisionRef", "QA08-" + action);
        data.put("missingFields", missingFields);

        return data;
    }

    private String create() throws Exception {

        return expect(
            enterprise.request(
                "POST",
                ENTERPRISE,
                input(schoolId, null, List.of()),
                key()
            ), 201
        ).get("verificationId").asString();
    }

    private JsonNode update(
        String id,
        long version,
        Map<String, Object> data
    ) throws Exception {

        return expect(
            enterprise.request(
                "PATCH",
                ENTERPRISE + "/" + id,
                Map.of(
                    "expectedVersion", version,
                    "data", data
                ),
                key()
            ), 200
        );
    }

    private JsonNode submit(
        String id,
        long version,
        String operationKey
    ) throws Exception {

        return expect(
            enterprise.request(
                "PATCH",
                ENTERPRISE + "/" + id + "/submit",
                Map.of("expectedVersion", version),
                operationKey
            ), 200
        );
    }

    private JsonNode detail(
        Session session,
        String path
    ) throws Exception {

        return expect(
            session.request("GET", path, null, null),
            200
        );
    }

    // Kiem tra du lieu MySQL.

    private void databaseState(
        String id,
        String state,
        long version,
        int submission
    ) {

        var row = jdbc.queryForMap("""
            SELECT state, version, submission_no
            FROM enterprise_verifications
            WHERE id=?
            """, id
        );

        assertEquals(state, row.get("state"));

        assertEquals(
            version,
            ((Number) row.get("version")).longValue()
        );

        assertEquals(
            submission,
            ((Number) row.get("submission_no")).intValue()
        );
    }

    private int historyCount(String id) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM enterprise_verification_history
            WHERE verification_id=?
            """, Integer.class, id
        );
    }

    private int historyCount(
        String id,
        String state
    ) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM enterprise_verification_history
            WHERE verification_id=?
              AND to_state=?
            """, Integer.class, id, state
        );
    }

    // Upload minh chung qua API that.
    // Khong UPDATE scan_status bang SQL.

    private String uploadEvidence(
        String verificationId
    ) throws Exception {

        String boundary = "Qa08-" + key();

        byte[] png = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0"
            + "lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII="
        );

        var body = new java.io.ByteArrayOutputStream();

        Map<String, String> fields = Map.of(
            "resourceType", "ENTERPRISE_VERIFICATION",
            "resourceId", verificationId,
            "purpose", "VERIFICATION"
        );

        for (var field : fields.entrySet()) {

            body.write((
                "--" + boundary + "\r\n"
                + "Content-Disposition: form-data; name=\""
                + field.getKey() + "\"\r\n\r\n"
                + field.getValue() + "\r\n"
            ).getBytes(StandardCharsets.UTF_8));
        }

        body.write((
            "--" + boundary + "\r\n"
            + "Content-Disposition: form-data; "
            + "name=\"file\"; filename=\"qa08-evidence.png\"\r\n"
            + "Content-Type: image/png\r\n\r\n"
        ).getBytes(StandardCharsets.UTF_8));

        body.write(png);

        body.write((
            "\r\n--" + boundary + "--\r\n"
        ).getBytes(StandardCharsets.UTF_8));

        var request = HttpRequest.newBuilder(
            URI.create(
                "http://127.0.0.1:" + port
                + "/api/v1/files"
            )
        )
        .timeout(Duration.ofSeconds(30))
        .header(
            "Content-Type",
            "multipart/form-data; boundary=" + boundary
        )
        .header("X-Organization-Id", enterpriseId)
        .header("X-CSRF-TOKEN", enterprise.csrf)
        .header("Idempotency-Key", key())
        .POST(
            HttpRequest.BodyPublishers.ofByteArray(
                body.toByteArray()
            )
        )
        .build();

        String fileId = expect(
            enterprise.client.send(
                request,
                HttpResponse.BodyHandlers.ofString()
            ), 202
        ).get("fileId").asString();

        long deadline =
            System.nanoTime()
            + Duration.ofSeconds(90).toNanos();

        String scanStatus = "PENDING";

        while (System.nanoTime() < deadline) {

            scanStatus = jdbc.queryForObject("""
                SELECT scan_status
                FROM files
                WHERE id=?
                """, String.class, fileId
            );

            if (!"PENDING".equals(scanStatus)) {
                break;
            }

            Thread.sleep(400);
        }

        assertEquals(
            "CLEAN", scanStatus,
            "QA08 evidence must pass the scanner"
        );

        assertEquals(
            1,
            jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM file_bindings
                WHERE file_id=?
                  AND resource_id=?
                  AND binding_kind='ENTERPRISE_VERIFICATION'
                  AND purpose='VERIFICATION'
                """,
                Integer.class,
                fileId,
                verificationId
            )
        );

        return fileId;
    }

    private String readyDraft() throws Exception {

        String id = create();

        String file = uploadEvidence(id);

        update(
            id, 1,
            input(schoolId, null, List.of(file))
        );

        databaseState(id, "DRAFT", 2, 0);

        return id;
    }

    private String submitted() throws Exception {

        String id = readyDraft();

        submit(id, 2, key());

        databaseState(id, "SUBMITTED", 3, 1);

        return id;
    }

    // EV01: Draft privacy, duplicate and school scope.

    @Test
    void EV01_draftPrivacyAndDuplicateProtection()
        throws Exception {

        String id = create();

        databaseState(id, "DRAFT", 1, 0);

        String path = ENTERPRISE + "/" + id;

        assertEquals(
            "DRAFT",
            detail(enterprise, path)
                .get("state").asString()
        );

        reject(
            school.request(
                "GET", SCHOOL + "/" + id, null, null
            ),
            404, "RESOURCE_NOT_FOUND"
        );

        reject(
            enterprise.request(
                "POST", ENTERPRISE,
                input(schoolId, null, List.of()),
                key()
            ),
            409, "VERIFICATION_ALREADY_OPEN"
        );

        String otherSchool = organization(
            Organization.Type.UNIVERSITY
        );

        String otherId = expect(
            enterprise.request(
                "POST", ENTERPRISE,
                input(otherSchool, null, List.of()),
                key()
            ), 201
        ).get("verificationId").asString();

        assertNotEquals(id, otherId);

        JsonNode list = detail(
            enterprise,
            ENTERPRISE + "?schoolOrgId=" + schoolId
        );

        assertEquals(
            1,
            list.get("totalElements").asInt()
        );

        assertEquals(
            id,
            list.get("content").get(0)
                .get("verificationId").asString()
        );

        assertEquals(1, historyCount(id));
    }

    // EV02: Invalid commands must not change DB.

    @Test
    void EV02_missingEvidenceAndVersionConflict()
        throws Exception {

        String id = create();

        var before = detail(
            enterprise, ENTERPRISE + "/" + id
        );

        int historyBefore = historyCount(id);

        reject(
            enterprise.request(
                "PATCH",
                ENTERPRISE + "/" + id + "/submit",
                Map.of("expectedVersion", 1),
                key()
            ),
            422, "VERIFICATION_DATA_INVALID"
        );

        var changed =
            input(schoolId, null, List.of());

        changed.put("address", "Invalid stale update");

        reject(
            enterprise.request(
                "PATCH",
                ENTERPRISE + "/" + id,
                Map.of(
                    "expectedVersion", 2,
                    "data", changed
                ),
                key()
            ),
            409, "VERSION_CONFLICT"
        );

        databaseState(id, "DRAFT", 1, 0);

        assertEquals(
            before,
            detail(
                enterprise, ENTERPRISE + "/" + id
            )
        );

        assertEquals(
            historyBefore, historyCount(id)
        );
    }

    // EV03: Clean evidence, submit and idempotency.

    @Test
    void EV03_submitCleanEvidenceExactlyOnce()
        throws Exception {

        String id = readyDraft();

        String operationKey = key();

        JsonNode first = submit(
            id, 2, operationKey
        );

        JsonNode replay = submit(
            id, 2, operationKey
        );

        assertEquals(first, replay);

        databaseState(id, "SUBMITTED", 3, 1);

        assertEquals(
            1, historyCount(id, "SUBMITTED")
        );

        JsonNode received = detail(
            school, SCHOOL + "/" + id
        );

        assertEquals(
            "SUBMITTED",
            received.get("state").asString()
        );

        assertEquals(
            1,
            received.get("data")
                .get("evidenceFileIds").size()
        );

        String foreignSchool = organization(
            Organization.Type.UNIVERSITY
        );

        Session outsider = login(
            user(Role.SCHOOL_STAFF, foreignSchool),
            foreignSchool
        );

        reject(
            outsider.request(
                "GET", SCHOOL + "/" + id, null, null
            ),
            404, "RESOURCE_NOT_FOUND"
        );

        databaseState(id, "SUBMITTED", 3, 1);
    }

    // EV04: Request information, resubmit and approve.

    @Test
    void EV04_resubmissionPreservesOriginalHistory()
        throws Exception {

        String id = submitted();

        String path = SCHOOL + "/" + id + "/decision";

        expect(
            school.request(
                "PATCH", path,
                decision(
                    3, "REQUEST_INFO",
                    List.of("contactPhone")
                ),
                key()
            ), 200
        );

        databaseState(id, "NEEDS_CHANGES", 4, 1);

        String file = jdbc.queryForObject("""
            SELECT file_id
            FROM file_bindings
            WHERE resource_id=?
            """, String.class, id
        );

        var corrected = input(
            schoolId, null, List.of(file)
        );

        corrected.put(
            "contactPhone", "0907654321"
        );

        update(id, 4, corrected);

        databaseState(id, "NEEDS_CHANGES", 5, 1);

        // Truong van thay du lieu cua lan gui truoc.

        assertEquals(
            "0901234567",
            detail(school, SCHOOL + "/" + id)
                .get("data")
                .get("contactPhone").asString()
        );

        submit(id, 5, key());

        databaseState(id, "SUBMITTED", 6, 2);

        assertEquals(
            "0907654321",
            detail(school, SCHOOL + "/" + id)
                .get("data")
                .get("contactPhone").asString()
        );

        int historyBefore = historyCount(id);

        // Quyet dinh dung phien ban cu phai bi tu choi.

        reject(
            school.request(
                "PATCH", path,
                decision(3, "APPROVE", List.of()),
                key()
            ),
            409, "VERSION_CONFLICT"
        );

        assertEquals(
            historyBefore, historyCount(id)
        );

        expect(
            school.request(
                "PATCH", path,
                decision(6, "APPROVE", List.of()),
                key()
            ),
            200
        );

        databaseState(id, "APPROVED", 7, 2);

        assertEquals(
            2, historyCount(id, "SUBMITTED")
        );

        assertEquals(
            1, historyCount(id, "APPROVED")
        );

        String originalPhone = jdbc.queryForObject("""
            SELECT JSON_UNQUOTE(
                JSON_EXTRACT(
                    snapshot_json, '$.data.contactPhone'
                )
            )
            FROM enterprise_verification_history
            WHERE verification_id=?
              AND submission_no=1
              AND to_state='SUBMITTED'
            """, String.class, id
        );

        assertEquals(
            "0901234567", originalPhone
        );
    }

    // EV05: Rejection and linked new attempt.

    @Test
    void EV05_rejectedAttemptRemainsImmutable()
        throws Exception {

        String id = submitted();

        expect(
            school.request(
                "PATCH",
                SCHOOL + "/" + id + "/decision",
                decision(3, "REJECT", List.of()),
                key()
            ),
            200
        );

        databaseState(id, "REJECTED", 4, 1);

        int historyBefore = historyCount(id);

        reject(
            enterprise.request(
                "POST",
                ENTERPRISE,
                input(schoolId, null, List.of()),
                key()
            ),
            422, "VERIFICATION_DATA_INVALID"
        );

        JsonNode retry = expect(
            enterprise.request(
                "POST",
                ENTERPRISE,
                input(schoolId, id, List.of()),
                key()
            ), 201
        );

        String newId = retry.get(
            "verificationId"
        ).asString();

        assertNotEquals(id, newId);

        assertEquals(
            id,
            retry.get(
                "previousVerificationId"
            ).asString()
        );

        databaseState(newId, "DRAFT", 1, 0);

        assertEquals(
            id,
            jdbc.queryForObject("""
                SELECT previous_verification_id
                FROM enterprise_verifications
                WHERE id=?
                """, String.class, newId
            )
        );

        databaseState(id, "REJECTED", 4, 1);

        assertEquals(
            historyBefore, historyCount(id)
        );
    }

    // EV06: Real browser -> HTTP API -> MySQL.

    @Test
    @EnabledIfSystemProperty(
        named = "frontend.e2e",
        matches = "true"
    )
    void EV06_browserSubmitAndSchoolApproval()
        throws Exception {

        String id = readyDraft();

        Files.createDirectories(Path.of("target"));

        boolean windows = System.getProperty("os.name")
            .toLowerCase(Locale.ROOT)
            .contains("win");

        ProcessBuilder builder = windows
            ? new ProcessBuilder(
                "cmd.exe", "/c",
                "npx.cmd playwright test "
                + "tests/qa08-enterprise-verification-live.spec.ts"
            )
            : new ProcessBuilder(
                "npx", "playwright", "test",
                "tests/qa08-enterprise-verification-live.spec.ts"
            );

        builder.directory(new java.io.File("web-demo"));

        var env = builder.environment();

        env.put(
            "API_PROXY_TARGET",
            "http://127.0.0.1:" + port
        );

        env.put("QA08_EV_LIVE", "true");
        env.put("QA08_EV_ID", id);
        env.put("QA08_EV_NAME", companyName);
        env.put("QA08_EV_OWNER_EMAIL", owner.email);
        env.put("QA08_EV_REVIEWER_EMAIL", reviewer.email);
        env.put("QA08_EV_PASSWORD", password);

        env.put(
            "E2E_REPORT_FILE",
            "../target/qa08-enterprise-verification-browser-results.xml"
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
            new java.io.File(
                "target/qa08-enterprise-verification-browser.log"
            )
        );

        Process process = builder.start();

        if (!process.waitFor(240, TimeUnit.SECONDS)) {

            process.destroyForcibly();

            fail("QA08 EV browser timed out");
        }

        assertEquals(
            0,
            process.exitValue(),
            "Check target/qa08-enterprise-verification-browser.log"
        );

        databaseState(id, "APPROVED", 4, 1);

        assertEquals(
            1, historyCount(id, "SUBMITTED")
        );

        assertEquals(
            1, historyCount(id, "APPROVED")
        );

        assertEquals(
            reviewer.id,
            jdbc.queryForObject("""
                SELECT reviewer_id
                FROM enterprise_verifications
                WHERE id=?
                """, String.class, id
            )
        );

        assertEquals(
            "APPROVED",
            detail(enterprise, ENTERPRISE + "/" + id)
                .get("state").asString()
        );
    }
}