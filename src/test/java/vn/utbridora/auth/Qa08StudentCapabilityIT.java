package vn.utbridora.auth;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.files.FileScanService;
import vn.utbridora.auth.files.FileScanWorker;
import vn.utbridora.auth.files.FileScanner;
import vn.utbridora.auth.files.FileStorage;
import vn.utbridora.auth.user.UserAccount;

import static org.junit.jupiter.api.Assertions.*;

@TestPropertySource(properties = {
        "app.files.scan.enabled=false"
})
class Qa08StudentCapabilityIT extends Qa08IntegrationFixture {

    private static final String BASE =
            "/students/me/profile";

    private static final String SKILL =
            "QA08_JAVA";

    private static final byte[] PDF =
            ("%PDF-1.7\n" +
             "Synthetic QA08 capability document.\n" +
             "%%EOF")
                    .getBytes(StandardCharsets.UTF_8);

    private static Map<String, Object> object(Object... pairs) {

        Map<String, Object> result =
                new LinkedHashMap<>();

        for (int i = 0; i < pairs.length; i += 2) {

            result.put(
                    (String) pairs[i],
                    pairs[i + 1]
            );
        }

        return result;
    }

    // Tao du lieu hoc vu rieng cho moi test.
    @BeforeEach
    void prepareCapabilityData() {

        f.jdbc.update("""
                INSERT IGNORE INTO academic_catalogs
                    (term_id, school_org_id, catalog_version)
                VALUES (?, ?, 'qa08-v1')
                """,
                f.term,
                f.school
        );

        for (String code : List.of(
                "SE", "BACKEND", "OOP"
        )) {

            String kind = switch (code) {
                case "BACKEND" -> "ORIENTATION";
                case "OOP" -> "SUBJECT";
                default -> "MAJOR";
            };

            f.jdbc.update("""
                    INSERT IGNORE INTO academic_catalog_entries
                    (term_id, kind, code, name,
                     major_codes, status)
                    VALUES (?, ?, ?, ?, JSON_ARRAY(), 'ACTIVE')
                    """,
                    f.term,
                    kind,
                    code,
                    code
            );
        }

        f.jdbc.update("""
                INSERT IGNORE INTO skill_categories
                    (id, category_code, name,
                     normalized_name, status, version,
                     created_at, updated_at)
                VALUES (?, 'QA08_CAP', 'QA08 Capability',
                        'qa08 capability', 'ACTIVE', 1,
                        UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
                """,
                T3OperationsIT.id()
        );

        String categoryId = f.jdbc.queryForObject("""
                SELECT id FROM skill_categories
                WHERE category_code='QA08_CAP'
                """,
                String.class
        );

        f.jdbc.update("""
                INSERT IGNORE INTO skills
                    (id, skill_code, name, normalized_name,
                     category_id, status, version,
                     created_at, updated_at)
                VALUES (?, ?, 'QA08 Java Testing',
                        'qa08 java testing', ?,
                        'ACTIVE', 1,
                        UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
                """,
                T3OperationsIT.id(),
                SKILL,
                categoryId
        );

        linkStudent(f.student);
        linkStudent(f.otherStudent);
    }

    private void linkStudent(UserAccount student) {

        String termCode = f.jdbc.queryForObject(
                "SELECT term_code FROM terms WHERE id=?",
                String.class,
                f.term
        );

        String rosterId = T3OperationsIT.id();

        String studentCode = "QA08" +
                student.id.replace("-", "")
                        .substring(0, 20);

        f.jdbc.update("""
                INSERT INTO student_rosters
                    (id, school_org_id, student_code,
                     user_id, full_name, email,
                     major_code, term_code, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'SE', ?,
                        UTC_TIMESTAMP(6))
                """,
                rosterId,
                f.school,
                studentCode,
                student.id,
                student.displayName,
                student.email,
                termCode
        );

        f.jdbc.update("""
                INSERT INTO student_term_eligibilities
                    (id, student_roster_id, term_code,
                     user_id, school_org_id, term_id,
                     school_approved, created_at)
                VALUES (?, ?, ?, ?, ?, ?, false,
                        UTC_TIMESTAMP(6))
                """,
                T3OperationsIT.id(),
                rosterId,
                termCode,
                student.id,
                f.school,
                f.term
        );
    }


    private Map<String, Object> input(long version) {

        return object(
                "expectedProfileVersion", version,
                "termId", f.term,
                "majorCode", "SE",

                "skillsDeclared", true,

                "skills", List.of(object(
                        "skillCode", SKILL,
                        "level", 3,
                        "yearsPractice", 1.5,
                        "note", null
                )),

                "customSkills", List.of(),

                "availabilityDeclared", true,

                "availablePeriods", List.of(object(
                        "startDate", "2026-12-01",
                        "endDate", "2027-02-28"
                )),

                "orientationCodes", List.of("BACKEND"),
                "subjectCodes", List.of("OOP"),

                "projects", List.of(),
                "certificates", List.of(),

                "cvFileId", null,
                "phone", "0901234567"
        );
    }

    private Map<String, Object> project(
            String projectId,
            String title,
            List<String> evidence
    ) {

        return object(
                "projectId", projectId,
                "title", title,
                "description", "QA08 integration project",
                "role", "Backend Developer",
                "skillCodes", List.of(SKILL),
                "url", "https://example.test/qa08",
                "evidenceFileIds", evidence
        );
    }

    private Map<String, Object> certificate(
            String certificateId,
            String title,
            String fileId
    ) {

        return object(
                "certificateId", certificateId,
                "title", title,
                "issuer", "QA08 Training Center",
                "issuedOn", "2026-06-01",
                "expiresOn", "2027-06-01",
                "fileId", fileId
        );
    }

    private JsonNode save(
            T3OperationsIT.Browser actor,
            Map<String, Object> body
    ) throws Exception {

        return expect(
                actor.call(
                        "PUT",
                        BASE,
                        body,
                        T3OperationsIT.id(),
                        true
                ),
                200
        );
    }

    private JsonNode readProfile(
            T3OperationsIT.Browser actor
    ) throws Exception {

        return expect(
                actor.call(
                        "GET",
                        BASE + "?termId=" + f.term,
                        null,
                        null,
                        false
                ),
                200
        );
    }

    private String profileId(String userId) {

        return f.jdbc.queryForObject("""
                SELECT id FROM student_profiles
                WHERE user_id=?
                """,
                String.class,
                userId
        );
    }

    private long profileVersion(String userId) {

        return f.jdbc.queryForObject("""
                SELECT profile_version
                FROM student_profiles
                WHERE user_id=?
                """,
                Long.class,
                userId
        );
    }


    // SC01: Them du an va chung chi.
    @Test
    void SC01_projectsAndCertificatesPersist()
            throws Exception {

        var actor = f.login(f.student, null);

        var body = input(0);

        body.put("projects", List.of(
                project(
                        null,
                        "QA08 Student Project",
                        List.of()
                )
        ));

        body.put("certificates", List.of(
                certificate(
                        null,
                        "QA08 Java Certificate",
                        null
                )
        ));

        var created = save(actor, body);

        assertEquals(
                1L,
                created.get("profileVersion").asLong()
        );

        var profile = created.get("profile");

        String projectId = profile.get("projects")
                .get(0)
                .get("projectId")
                .asString();

        String certificateId = profile.get("certificates")
                .get(0)
                .get("certificateId")
                .asString();

        assertFalse(projectId.isBlank());
        assertFalse(certificateId.isBlank());

        var reloaded = readProfile(actor);

        assertEquals(
                profile,
                reloaded.get("profile")
        );

        String ownerProfile = profileId(f.student.id);

        assertEquals(
                1L,
                f.count(
                        "student_projects",
                        "profile_id",
                        ownerProfile
                )
        );

        assertEquals(
                1L,
                f.count(
                        "student_certificates",
                        "profile_id",
                        ownerProfile
                )
        );

        assertEquals(
                "QA08 Student Project",
                f.jdbc.queryForObject("""
                        SELECT title FROM student_projects
                        WHERE id=?
                        """,
                        String.class,
                        projectId
                )
        );

        assertEquals(
                "QA08 Java Certificate",
                f.jdbc.queryForObject("""
                        SELECT title
                        FROM student_certificates
                        WHERE id=?
                        """,
                        String.class,
                        certificateId
                )
        );
    }


    // SC02: Sua du an, xoa chung chi,
    // khong lam mat thong tin khac.
    @Test
    void SC02_editAndDeletePreserveUnrelatedProfileData()
            throws Exception {

        var actor = f.login(f.student, null);

        var body = input(0);

        body.put("projects", List.of(
                project(null, "Original Project", List.of())
        ));

        body.put("certificates", List.of(
                certificate(null, "Certificate A", null),
                certificate(null, "Certificate B", null)
        ));

        var first = save(actor, body)
                .get("profile");

        String projectId = first.get("projects")
                .get(0)
                .get("projectId")
                .asString();

        String keepCertificate = first.get("certificates")
                .get(0)
                .get("certificateId")
                .asString();

        String removeCertificate = first.get("certificates")
                .get(1)
                .get("certificateId")
                .asString();

        var change = input(1);

        change.put("projects", List.of(
                project(
                        projectId,
                        "Updated QA08 Project",
                        List.of()
                )
        ));

        change.put("certificates", List.of(
                certificate(
                        keepCertificate,
                        "Certificate A",
                        null
                )
        ));

        var updated = save(actor, change);

        assertEquals(
                2L,
                updated.get("profileVersion").asLong()
        );

        var after = readProfile(actor).get("profile");

        assertEquals(
                projectId,
                after.get("projects")
                        .get(0)
                        .get("projectId")
                        .asString()
        );

        assertEquals(
                "Updated QA08 Project",
                after.get("projects")
                        .get(0)
                        .get("title")
                        .asString()
        );

        assertEquals(
                1,
                after.get("certificates").size()
        );

        assertEquals(
                0L,
                f.count(
                        "student_certificates",
                        "id",
                        removeCertificate
                )
        );

        for (String field : List.of(
                "skills",
                "customSkills",
                "phone",
                "majorCode",
                "availablePeriods",
                "orientationCodes",
                "subjectCodes"
        )) {

            assertEquals(
                    first.get(field),
                    after.get(field),
                    "Unexpected change: " + field
            );
        }
    }


    // SC03: Du lieu du an va chung chi khong hop le.
    @Test
    void SC03_invalidCapabilityDataCannotOverwriteProfile()
            throws Exception {

        var actor = f.login(f.student, null);

        save(actor, input(0));

        var before = readProfile(actor);

        var invalidProject = project(
                null,
                "Invalid Project",
                List.of()
        );

        invalidProject.put(
                "url",
                "http://example.test/invalid"
        );

        var invalidCertificate = certificate(
                null,
                "Invalid Certificate",
                null
        );

        invalidCertificate.put("issuer", "");

        var invalid = input(1);

        invalid.put(
                "projects",
                List.of(invalidProject)
        );

        invalid.put(
                "certificates",
                List.of(invalidCertificate)
        );

        rejection(
                actor.call(
                        "PUT",
                        BASE,
                        invalid,
                        T3OperationsIT.id(),
                        true
                ),
                400,
                "SCHEMA_VALIDATION"
        );

        assertEquals(
                before,
                readProfile(actor)
        );

        assertEquals(
                1L,
                profileVersion(f.student.id)
        );

        assertEquals(
                0L,
                f.count(
                        "student_projects",
                        "profile_id",
                        profileId(f.student.id)
                )
        );

        assertEquals(
                0L,
                f.count(
                        "student_certificates",
                        "profile_id",
                        profileId(f.student.id)
                )
        );
    }


    // SC04: Version cu va project ID cua nguoi khac.
    @Test
    void SC04_staleAndForeignRecordsAreRejected()
            throws Exception {

        var actor = f.login(f.student, null);

        var other = f.login(f.otherStudent, null);

        var own = input(0);

        own.put("projects", List.of(
                project(null, "Own Project", List.of())
        ));

        save(actor, own);

        var foreign = input(0);

        foreign.put("projects", List.of(
                project(null, "Foreign Project", List.of())
        ));

        var foreignSaved = save(other, foreign);

        String foreignProjectId =
                foreignSaved.get("profile")
                        .get("projects")
                        .get(0)
                        .get("projectId")
                        .asString();

        var ownBefore = readProfile(actor);
        var otherBefore = readProfile(other);

        rejection(
                actor.call(
                        "PUT",
                        BASE,
                        input(0),
                        T3OperationsIT.id(),
                        true
                ),
                409,
                "PROFILE_STALE"
        );

        var steal = input(1);

        steal.put("projects", List.of(
                project(
                        foreignProjectId,
                        "Unauthorized Update",
                        List.of()
                )
        ));

        rejection(
                actor.call(
                        "PUT",
                        BASE,
                        steal,
                        T3OperationsIT.id(),
                        true
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        assertEquals(
                ownBefore,
                readProfile(actor)
        );

        assertEquals(
                otherBefore,
                readProfile(other)
        );

        assertEquals(
                1L,
                profileVersion(f.student.id)
        );

        assertEquals(
                1L,
                profileVersion(f.otherStudent.id)
        );
    }


    // Upload PDF that thong qua HTTP multipart.
    private String upload(
            T3OperationsIT.Browser actor,
            UserAccount owner,
            String purpose
    ) throws Exception {

        String boundary = "qa08-" + T3OperationsIT.id();

        var body = new ByteArrayOutputStream();

        for (var field : List.of(
                List.of("resourceType", "STUDENT_PROFILE"),
                List.of("resourceId", owner.id),
                List.of("purpose", purpose)
        )) {

            body.write((
                    "--" + boundary + "\r\n" +
                    "Content-Disposition: form-data; name=\"" +
                    field.get(0) + "\"\r\n\r\n" +
                    field.get(1) + "\r\n"
            ).getBytes(StandardCharsets.UTF_8));
        }

        body.write((
                "--" + boundary + "\r\n" +
                "Content-Disposition: form-data; " +
                "name=\"file\"; filename=\"qa08.pdf\"\r\n" +
                "Content-Type: application/pdf\r\n\r\n"
        ).getBytes(StandardCharsets.UTF_8));

        body.write(PDF);

        body.write((
                "\r\n--" + boundary + "--\r\n"
        ).getBytes(StandardCharsets.UTF_8));

        var request = HttpRequest.newBuilder(
                URI.create(
                        "http://localhost:" + f.port +
                        "/api/v1/files"
                )
        )
                .timeout(Duration.ofSeconds(30))
                .header(
                        "Content-Type",
                        "multipart/form-data; boundary=" +
                                boundary
                )
                .header(
                        "Idempotency-Key",
                        T3OperationsIT.id()
                )
                .header("X-CSRF-TOKEN", actor.csrf)
                .POST(
                        HttpRequest.BodyPublishers
                                .ofByteArray(body.toByteArray())
                )
                .build();

        var response = actor.client.send(
                request,
                HttpResponse.BodyHandlers.ofString()
        );

        var uploaded = expect(response, 202);

        assertEquals(
                "PENDING",
                uploaded.get("scanStatus").asString()
        );

        return uploaded.get("fileId").asString();
    }

    private String scanStatus(String fileId) {

        return f.jdbc.queryForObject("""
                SELECT scan_status FROM files WHERE id=?
                """,
                String.class,
                fileId
        );
    }

    // Chay ClamAV that, khong UPDATE scan_status=CLEAN.
    private void scanClean(String fileId) {

        try (var worker = new FileScanWorker(
                context.getBean(FileScanService.class),
                context.getBean(FileStorage.class),
                context.getBean(FileScanner.class)
        )) {

            for (int i = 0;
                 i < 10 && "PENDING".equals(scanStatus(fileId));
                 i++) {

                if (!worker.runOne()) {
                    break;
                }
            }
        }

        assertEquals(
                "CLEAN",
                scanStatus(fileId)
        );
    }


    // SC05: Upload, quet CV va minh chung that.
    @Test
    void SC05_cleanCvAndEvidenceCanBeAttached()
            throws Exception {

        var actor = f.login(f.student, null);

        save(actor, input(0));

        String cv = upload(
                actor,
                f.student,
                "CV"
        );

        var pending = input(1);

        pending.put("cvFileId", cv);

        rejection(
                actor.call(
                        "PUT",
                        BASE,
                        pending,
                        T3OperationsIT.id(),
                        true
                ),
                409,
                "FILE_NOT_CLEAN"
        );

        assertEquals(
                1L,
                profileVersion(f.student.id)
        );

        scanClean(cv);

        String evidence = upload(
                actor,
                f.student,
                "EVIDENCE"
        );

        scanClean(evidence);

        String certificateFile = upload(
                actor,
                f.student,
                "EVIDENCE"
        );

        scanClean(certificateFile);

        var attach = input(1);

        attach.put("cvFileId", cv);

        attach.put("projects", List.of(
                project(
                        null,
                        "QA08 Evidence Project",
                        List.of(evidence)
                )
        ));

        attach.put("certificates", List.of(
                certificate(
                        null,
                        "QA08 Evidence Certificate",
                        certificateFile
                )
        ));

        var saved = save(actor, attach);

        assertEquals(
                2L,
                saved.get("profileVersion").asLong()
        );

        var profile = readProfile(actor)
                .get("profile");

        assertEquals(
                cv,
                profile.get("cvFileId").asString()
        );

        var project = profile.get("projects").get(0);

        String projectId =
                project.get("projectId").asString();

        assertEquals(
                evidence,
                project.get("evidenceFileIds")
                        .get(0)
                        .asString()
        );

        assertEquals(
                certificateFile,
                profile.get("certificates")
                        .get(0)
                        .get("fileId")
                        .asString()
        );

        assertEquals(
                cv,
                f.jdbc.queryForObject("""
                        SELECT cv_file_id
                        FROM student_profiles
                        WHERE user_id=?
                        """,
                        String.class,
                        f.student.id
                )
        );

        assertEquals(
                evidence,
                f.jdbc.queryForObject("""
                        SELECT file_id
                        FROM student_project_files
                        WHERE project_id=?
                        """,
                        String.class,
                        projectId
                )
        );

        var downloaded = actor.call(
                "GET",
                "/files/" + cv + "/content",
                null,
                null,
                false
        );

        assertEquals(
                200,
                downloaded.statusCode()
        );

        assertEquals(
                new String(PDF, StandardCharsets.UTF_8),
                downloaded.body()
        );
    }


    // SC06: Khong cho gan sai loai tep
    // hoac tep cua sinh vien khac.
    @Test
    void SC06_wrongPurposeAndForeignFilesAreRejected()
            throws Exception {

        var owner = f.login(f.student, null);

        var other = f.login(f.otherStudent, null);

        save(owner, input(0));
        save(other, input(0));

        String evidence = upload(
                owner,
                f.student,
                "EVIDENCE"
        );

        scanClean(evidence);

        String foreignCv = upload(
                other,
                f.otherStudent,
                "CV"
        );

        scanClean(foreignCv);

        var before = readProfile(owner);

        var wrongPurpose = input(1);

        wrongPurpose.put("cvFileId", evidence);

        rejection(
                owner.call(
                        "PUT",
                        BASE,
                        wrongPurpose,
                        T3OperationsIT.id(),
                        true
                ),
                422,
                "FILE_BINDING_INVALID"
        );

        var foreign = input(1);

        foreign.put("cvFileId", foreignCv);

        rejection(
                owner.call(
                        "PUT",
                        BASE,
                        foreign,
                        T3OperationsIT.id(),
                        true
                ),
                422,
                "FILE_BINDING_INVALID"
        );

        assertEquals(
                before,
                readProfile(owner)
        );

        assertEquals(
                1L,
                profileVersion(f.student.id)
        );

        assertNull(
                f.jdbc.queryForObject("""
                        SELECT cv_file_id
                        FROM student_profiles
                        WHERE user_id=?
                        """,
                        String.class,
                        f.student.id
                )
        );

        assertEquals(
                404,
                owner.call(
                        "GET",
                        "/files/" + foreignCv + "/content",
                        null,
                        null,
                        false
                ).statusCode()
        );
    }
}