package vn.utbridora.auth;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import static vn.utbridora.auth.onboarding.OrganizationJson.encode;

class Qa08EnterpriseProfileIT extends PartnerDirectoryFixture {

    private record Session(
            HttpClient client,
            JsonNode csrf
    ) {}

    private String base(String org) {

        return "/organizations/" + org +
                "/partner-profile";
    }

    private Map<String, Object> object(Object... pairs) {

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

    // Dang nhap HTTP that, luu cookie va CSRF.
    private Session signIn(String email)
            throws Exception {

        var client = HttpClient.newBuilder()
                .cookieHandler(
                        new CookieManager(
                                null,
                                CookiePolicy.ACCEPT_ALL
                        )
                )
                .build();

        var csrf = json(
                get(client, "/auth/csrf")
        );

        var login = post(
                client,
                "/auth/login",
                encode(Map.of(
                        "email", email,
                        "password", PASSWORD
                )),
                csrf
        );

        assertEquals(
                200,
                login.statusCode(),
                login.body()
        );

        return new Session(
                client,
                json(get(client, "/auth/csrf"))
        );
    }

    private HttpResponse<String> request(
            Session session,
            String method,
            String path,
            String org,
            Object body,
            String operationKey
    ) throws Exception {

        var builder = HttpRequest.newBuilder(
                URI.create(
                        "http://127.0.0.1:" +
                        port + "/api/v1" + path
                )
        )
                .timeout(Duration.ofSeconds(30))
                .header(
                        "Content-Type",
                        "application/json"
                );

        if (org != null) {
            builder.header(
                    "X-Organization-Id",
                    org
            );
        }

        if (operationKey != null) {
            builder.header(
                    "Idempotency-Key",
                    operationKey
            );
        }

        if (session.csrf() != null &&
                !"GET".equals(method)) {

            builder.header(
                    session.csrf()
                            .get("headerName")
                            .asString(),

                    session.csrf()
                            .get("token")
                            .asString()
            );
        }

        return session.client().send(
                builder.method(
                        method,
                        body == null
                                ? HttpRequest.BodyPublishers.noBody()
                                : HttpRequest.BodyPublishers.ofString(
                                        encode(body)
                                )
                ).build(),

                HttpResponse.BodyHandlers.ofString()
        );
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

        return json(response);
    }

    private void reject(
            HttpResponse<String> response,
            int status,
            String code
    ) {

        var data = expect(response, status);

        assertEquals(
                code,
                data.get("errorCode").asString()
        );
    }

    private JsonNode createProfile(
            Session actor,
            String org
    ) throws Exception {

        return expect(
                request(
                        actor,
                        "POST",
                        base(org),
                        org,
                        Map.of(),
                        key()
                ),
                201
        );
    }

    private JsonNode saveDraft(
            Session actor,
            String org,
            long version,
            Map<String, Object> data
    ) throws Exception {

        return expect(
                request(
                        actor,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        Map.of(
                                "expectedVersion", version,
                                "data", data
                        ),
                        key()
                ),
                200
        );
    }

    private JsonNode ownProfile(
            Session actor,
            String org
    ) throws Exception {

        return expect(
                request(
                        actor,
                        "GET",
                        base(org) + "/audiences",
                        org,
                        null,
                        null
                ),
                200
        );
    }

    private Long numberOrNull(JsonNode data, String field) {

        var value = data.get(field);

        return value == null || value.isNull()
                ? null
                : value.asLong();
    }

    private long publicationCount(String profileId) {

        return jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM partner_publications
                WHERE profile_id=?
                """,
                Long.class,
                profileId
        );
    }

    private Map<String, Object> database(String org) {

        return jdbc.queryForMap("""
                SELECT *
                FROM partner_profiles
                WHERE organization_id=?
                """,
                org
        );
    }

    // Xem truoc va cong bo qua API that.
    private JsonNode publishProfile(
            Session actor,
            String org
    ) throws Exception {

        var own = ownProfile(actor, org);

        var preview = expect(
                request(
                        actor,
                        "POST",
                        base(org) + "/audience-preview",
                        org,
                        object(
                                "source", "DRAFT",
                                "expectedDraftVersion",
                                numberOrNull(own, "draftVersion"),
                                "expectedPublicationVersion",
                                numberOrNull(own, "publishedVersion"),
                                "expectedReleaseVersion",
                                numberOrNull(own, "releaseVersion"),
                                "expectedOrganizationVersion",
                                numberOrNull(own, "organizationVersion"),
                                "selections", selections(true)
                        ),
                        null
                ),
                200
        );

        assertTrue(
                preview.get("canConfirm").asBoolean()
        );

        return expect(
                request(
                        actor,
                        "POST",
                        base(org) + "/publications",
                        org,
                        object(
                                "expectedVersion",
                                numberOrNull(preview, "draftVersion"),
                                "expectedPublicationVersion",
                                numberOrNull(preview, "publicationVersion"),
                                "expectedReleaseVersion",
                                numberOrNull(preview, "releaseVersion"),
                                "expectedOrganizationVersion",
                                numberOrNull(preview, "organizationVersion"),
                                "previewId",
                                preview.get("previewId").asString(),
                                "previewSha256",
                                preview.get("previewSha256").asString(),
                                "confirmContentRights", true,
                                "confirmAudienceNotice", true
                        ),
                        key()
                ),
                200
        );
    }


    // EP01: Tao ho so chi mot lan.
    @Test
    void EP01_createProfileIsIdempotent()
            throws Exception {

        var enterprise = publisher(false);

        var actor = signIn(enterprise.email());

        String org = enterprise.org();

        String operationKey = key();

        var first = expect(
                request(
                        actor,
                        "POST",
                        base(org),
                        org,
                        Map.of(),
                        operationKey
                ),
                201
        );

        var replay = expect(
                request(
                        actor,
                        "POST",
                        base(org),
                        org,
                        Map.of(),
                        operationKey
                ),
                201
        );

        assertEquals(first, replay);

        String profileId =
                first.get("profileId").asString();

        assertEquals(
                1L,
                jdbc.queryForObject("""
                        SELECT COUNT(*)
                        FROM partner_profiles
                        WHERE organization_id=?
                        """,
                        Long.class,
                        org
                ).longValue()
        );

        reject(
                request(
                        actor,
                        "POST",
                        base(org),
                        org,
                        Map.of(),
                        key()
                ),
                409,
                "STATE_CONFLICT"
        );

        assertEquals(
                profileId,
                ownProfile(actor, org)
                        .get("profileId")
                        .asString()
        );

        assertEquals(
                0L,
                publicationCount(profileId)
        );
    }


    // EP02: Chinh sua va bao ve version.
    @Test
    void EP02_staleDraftCannotOverwriteDatabase()
            throws Exception {

        var enterprise = publisher(false);

        var actor = signIn(enterprise.email());

        String org = enterprise.org();

        createProfile(actor, org);

        var first = saveDraft(
                actor,
                org,
                1,
                draft()
        );

        assertEquals(
                2L,
                first.get("draftVersion").asLong()
        );

        var changed = draft();

        changed.put(
                "summary",
                "QA08 Enterprise Updated Profile"
        );

        String operationKey = key();

        var input = Map.of(
                "expectedVersion", 2,
                "data", changed
        );

        var saved = expect(
                request(
                        actor,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        input,
                        operationKey
                ),
                200
        );

        var repeated = expect(
                request(
                        actor,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        input,
                        operationKey
                ),
                200
        );

        assertEquals(saved, repeated);

        assertEquals(
                3L,
                saved.get("draftVersion").asLong()
        );

        var before = database(org);

        reject(
                request(
                        actor,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        Map.of(
                                "expectedVersion", 2,
                                "data", draft()
                        ),
                        key()
                ),
                409,
                "VERSION_CONFLICT"
        );

        assertEquals(
                before,
                database(org)
        );

        assertEquals(
                "QA08 Enterprise Updated Profile",
                ownProfile(actor, org)
                        .get("draft")
                        .get("summary")
                        .asString()
        );

        assertEquals(
                3L,
                ((Number) database(org)
                        .get("draft_version")).longValue()
        );
    }


    // EP03: Thong tin lien he va thoi gian sai.
    @Test
    void EP03_invalidDataLeavesDraftUnchanged()
            throws Exception {

        var enterprise = publisher(false);

        var actor = signIn(enterprise.email());

        String org = enterprise.org();

        createProfile(actor, org);

        saveDraft(actor, org, 1, draft());

        var before = database(org);

        var invalidContact = draft();

        invalidContact.put(
                "contacts",
                List.of(Map.of(
                        "label", "Contact",
                        "kind", "EMAIL",
                        "value", "invalid-email"
                ))
        );

        reject(
                request(
                        actor,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        Map.of(
                                "expectedVersion", 2,
                                "data", invalidContact
                        ),
                        key()
                ),
                422,
                "RELEASE_SELECTION_INVALID"
        );

        assertEquals(before, database(org));

        var invalidPeriod = draft();

        invalidPeriod.put(
                "periods",
                List.of(Map.of(
                        "startDate", "2027-06-30",
                        "endDate", "2027-01-01"
                ))
        );

        reject(
                request(
                        actor,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        Map.of(
                                "expectedVersion", 2,
                                "data", invalidPeriod
                        ),
                        key()
                ),
                422,
                "RELEASE_SELECTION_INVALID"
        );

        assertEquals(before, database(org));

        assertEquals(
                2L,
                ownProfile(actor, org)
                        .get("draftVersion")
                        .asLong()
        );
    }


    // EP04: Khong truy cap ho so doanh nghiep khac.
    @Test
    void EP04_foreignOrganizationCannotReadOrEdit()
            throws Exception {

        var enterprise = publisher(false);

        var otherEnterprise = publisher(false);

        var owner = signIn(enterprise.email());

        var foreign = signIn(
                otherEnterprise.email()
        );

        String org = enterprise.org();

        createProfile(owner, org);

        saveDraft(owner, org, 1, draft());

        var before = database(org);

        // Header va organization tren URL khong khop.
        reject(
                request(
                        owner,
                        "GET",
                        base(org) + "/audiences",
                        otherEnterprise.org(),
                        null,
                        null
                ),
                400,
                "INVALID_REQUEST"
        );

        // Doanh nghiep khac khong duoc doc ban nhap.
        reject(
                request(
                        foreign,
                        "GET",
                        base(org) + "/audiences",
                        org,
                        null,
                        null
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        // Doanh nghiep khac khong duoc chinh sua.
        reject(
                request(
                        foreign,
                        "PUT",
                        base(org) + "/draft",
                        org,
                        Map.of(
                                "expectedVersion", 2,
                                "data", draft()
                        ),
                        key()
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        assertEquals(before, database(org));

        var anonymous = new Session(
                HttpClient.newHttpClient(),
                null
        );

        assertEquals(
                401,
                request(
                        anonymous,
                        "GET",
                        base(org) + "/audiences",
                        org,
                        null,
                        null
                ).statusCode()
        );
    }


    // EP05: Ban nhap va ban cong bo doc lap.
    @Test
    void EP05_publicationRemainsUnchangedAfterDraftEdit()
            throws Exception {

        var enterprise = publisher(false);

        var school = publisher(true);

        var owner = signIn(enterprise.email());

        var viewer = signIn(school.email());

        var discovery = signIn(account());

        String org = enterprise.org();

        var created = createProfile(owner, org);

        String profileId =
                created.get("profileId").asString();

        var data = draft();

        data.put(
                "summary",
                "QA08 Published Enterprise"
        );

        saveDraft(owner, org, 1, data);

        assertEquals(
                404,
                request(
                        discovery,
                        "GET",
                        "/partner-discovery/" + org,
                        null,
                        null,
                        null
                ).statusCode()
        );

        var published = publishProfile(owner, org);

        assertEquals(
                1L,
                published.get("publishedVersion")
                        .asLong()
        );

        var full = expect(
                request(
                        viewer,
                        "GET",
                        "/partner-directory/" + org,
                        school.org(),
                        null,
                        null
                ),
                200
        );

        assertEquals(
                "QA08 Published Enterprise",
                full.get("core")
                        .get("summary")
                        .asString()
        );

        var early = expect(
                request(
                        discovery,
                        "GET",
                        "/partner-discovery/" + org,
                        null,
                        null,
                        null
                ),
                200
        );

        assertFalse(
                early.toString()
                        .contains("private-contact@synthetic.test")
        );

        assertTrue(
                early.get("website").isNull()
        );

        var publicationBefore = jdbc.queryForMap("""
                SELECT *
                FROM partner_publications
                WHERE profile_id=? AND version=1
                """,
                profileId
        );

        var update = draft();

        update.put(
                "summary",
                "QA08 Draft Not Published"
        );

        saveDraft(
                owner,
                org,
                published.get("draftVersion").asLong(),
                update
        );

        var own = ownProfile(owner, org);

        assertEquals(
                "QA08 Draft Not Published",
                own.get("draft")
                        .get("summary")
                        .asString()
        );

        var visible = expect(
                request(
                        viewer,
                        "GET",
                        "/partner-directory/" + org,
                        school.org(),
                        null,
                        null
                ),
                200
        );

        assertEquals(
                "QA08 Published Enterprise",
                visible.get("core")
                        .get("summary")
                        .asString()
        );

        assertEquals(
                publicationBefore,
                jdbc.queryForMap("""
                        SELECT *
                        FROM partner_publications
                        WHERE profile_id=? AND version=1
                        """,
                        profileId
                )
        );

        assertEquals(
                1L,
                publicationCount(profileId)
        );
    }


    // EP06: Go cong bo khong xoa lich su.
    @Test
    void EP06_unpublishHidesProfileButRetainsHistory()
            throws Exception {

        var enterprise = publisher(false);

        var owner = signIn(enterprise.email());

        var discovery = signIn(account());

        String org = enterprise.org();

        var created = createProfile(owner, org);

        String profileId =
                created.get("profileId").asString();

        saveDraft(owner, org, 1, draft());

        var published = publishProfile(owner, org);

        expect(
                request(
                        discovery,
                        "GET",
                        "/partner-discovery/" + org,
                        null,
                        null,
                        null
                ),
                200
        );

        var historyBefore = jdbc.queryForMap("""
                SELECT *
                FROM partner_publications
                WHERE profile_id=? AND version=1
                """,
                profileId
        );

        var body = object(
                "expectedVersion",
                numberOrNull(published, "draftVersion"),
                "expectedPublicationVersion",
                numberOrNull(published, "publishedVersion"),
                "expectedReleaseVersion",
                numberOrNull(published, "releaseVersion")
        );

        String operationKey = key();

        var unpublished = expect(
                request(
                        owner,
                        "POST",
                        base(org) + "/unpublish-all",
                        org,
                        body,
                        operationKey
                ),
                200
        );

        var replay = expect(
                request(
                        owner,
                        "POST",
                        base(org) + "/unpublish-all",
                        org,
                        body,
                        operationKey
                ),
                200
        );

        assertEquals(unpublished, replay);

        assertTrue(
                unpublished.get("publishedVersion")
                        .isNull()
        );

        reject(
                request(
                        discovery,
                        "GET",
                        "/partner-discovery/" + org,
                        null,
                        null,
                        null
                ),
                404,
                "RESOURCE_NOT_FOUND"
        );

        assertNull(
                database(org).get("published_version")
        );

        assertEquals(
                1L,
                publicationCount(profileId)
        );

        assertEquals(
                historyBefore,
                jdbc.queryForMap("""
                        SELECT *
                        FROM partner_publications
                        WHERE profile_id=? AND version=1
                        """,
                        profileId
                )
        );

        assertEquals(
                1L,
                jdbc.queryForObject("""
                        SELECT COUNT(*)
                        FROM audit_logs
                        WHERE action='PROFILE_UNPUBLISHED'
                          AND resource_id=?
                        """,
                        Long.class,
                        profileId
                ).longValue()
        );
    }
}