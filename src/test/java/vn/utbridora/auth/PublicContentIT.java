package vn.utbridora.auth;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.organization.Membership;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.organization.OrganizationRepository;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "app.bootstrap.admin.email=", "app.bootstrap.admin.password=", "app.demo.local.enabled=false",
    "app.onboarding.mail.worker-enabled=false", "app.onboarding.check-worker-enabled=false",
    "server.tomcat.basedir=target/public-content-tomcat",
    "server.tomcat.accesslog.enabled=true", "server.tomcat.accesslog.directory=access",
    "server.tomcat.accesslog.pattern=%t %m %U %s %D"
})
@Testcontainers
class PublicContentIT {
    private static final String ARTICLES = "/api/v1/public-articles";
    private static final String ADMIN_ARTICLES = "/api/v1/admin/public-articles";
    private static final String REVIEWS = "/api/v1/community-reviews";
    private static final String ADMIN_REVIEWS = "/api/v1/admin/community-reviews";
    private static final String UI_DRAFT = "Bản nháp QA không công khai";
    private static final String UI_PUBLISH = "Bài QA chờ xuất bản";
    private static final String UI_EDIT = "Nội dung QA trước khi chỉnh sửa";
    private static final String UI_EDITED = "Nội dung QA sau khi chỉnh sửa";
    private static final String UI_REVIEW = "Nhận xét QA dùng để kiểm duyệt.";
    private static final String COVER = "/partner-network/image-01.webp";
    private static final String PASSWORD = "Test-" + UUID.randomUUID();
    @Container
    private static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
        .withDatabaseName("public_content_qa").withUsername("public_content_qa")
        .withPassword(UUID.randomUUID().toString());

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
    }

    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired OrganizationRepository organizations;
    @Autowired UserRepository users;
    @Autowired MembershipRepository memberships;
    @Autowired PasswordEncoder encoder;
    private UserAccount administrator;
    private UserAccount student;
    private Organization school;
    private long reviewIdNamespace;

    @BeforeEach
    void seed() {
        jdbc.update("DELETE FROM partner_community_reviews");
        jdbc.update("DELETE FROM public_articles");
        jdbc.update("DELETE FROM public_article_covers");
        reviewIdNamespace = UUID.randomUUID().getMostSignificantBits();
        school = organization("Synthetic public-content school", Organization.Type.UNIVERSITY);
        administrator = account(Role.ADMIN, null);
        student = account(Role.STUDENT, school.id);
    }

    @Test
    @DisplayName("PC-01 Article validation and Unicode length preserve valid text")
    void articleValidationAndUnicodeLength() throws Exception {
        var admin = signedIn(administrator);
        String boundary = "Ế".repeat(180);
        String longContent = "ữ".repeat(12000);
        assertEquals(400, admin.json("POST", ADMIN_ARTICLES, Map.of("title", "Thiếu trường")).statusCode());
        assertEquals(400, admin.json("POST", ADMIN_ARTICLES, article(boundary + "X", "Nội dung", "DRAFT")).statusCode());
        assertEquals(400, admin.json("POST", ADMIN_ARTICLES, article("Hợp lệ", longContent + "X", "DRAFT")).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM public_articles"));
        var valid = json(admin.json("POST", ADMIN_ARTICLES, article(boundary, longContent, "DRAFT")), 201);
        assertEquals(boundary, valid.path("title").asString());
        assertEquals(longContent, valid.path("content").asString());
        assertEquals(boundary, jdbc.queryForObject("SELECT title FROM public_articles WHERE id=?", String.class, id(valid)));
    }

    @Test
    @DisplayName("PC-02 Normal member cannot edit articles or moderate reviews")
    void normalMemberCannotMutateAdminRecords() throws Exception {
        var admin = signedIn(administrator);
        var author = signedIn(student);
        String articleId = id(json(admin.json("POST", ADMIN_ARTICLES, article("Bài cần bảo toàn", "Nội dung", "DRAFT")), 201));
        var review = json(author.json("POST", REVIEWS + "/mine", review(5, "Đánh giá cần giữ nguyên.")), 202);
        assertEquals(403, author.json("PATCH", ADMIN_ARTICLES + "/" + articleId + "/status", Map.of("status", "PUBLISHED")).statusCode());
        assertEquals(403, author.json("POST", ADMIN_REVIEWS + "/" + id(review) + "/decision",
            Map.of("decision", "HIDE", "version", review.path("version").asLong())).statusCode());
        assertEquals("DRAFT", jdbc.queryForObject("SELECT status FROM public_articles WHERE id=?", String.class, articleId));
        assertEquals(review.path("status").asString(),
            jdbc.queryForObject("SELECT review_status FROM partner_community_reviews WHERE id=?", String.class, id(review)));
        assertEquals(0, count("""
            SELECT COUNT(*) FROM audit_logs WHERE actor_id=? AND resource_id IN (?,?) AND result='SUCCESS'
            AND action IN ('PUBLIC_ARTICLE_STATUS_CHANGED','COMMUNITY_REVIEW_HIDE')
            """, student.id, articleId, id(review)));
    }

    @Test
    @DisplayName("PC-03 Valid cover, article detail and archive agree across HTTP and MySQL")
    void validCoverAndArchive() throws Exception {
        var admin = signedIn(administrator);
        var cover = json(admin.upload(png()), 201);
        var visitor = new Session();
        var media = visitor.send("GET", cover.path("coverUrl").asString(), null, null);
        assertEquals(200, media.statusCode());
        assertEquals("image/png", media.headers().firstValue("Content-Type").orElseThrow());
        assertEquals("nosniff", media.headers().firstValue("X-Content-Type-Options").orElseThrow());
        assertEquals(2, ImageIO.read(new ByteArrayInputStream(media.body())).getWidth());
        assertEquals(1, count("SELECT COUNT(*) FROM public_article_covers WHERE id=?", id(cover)));
        var payload = new HashMap<>(article("Bài có ảnh bìa", "Nội dung đã xuất bản", "PUBLISHED"));
        payload.put("coverUrl", cover.path("coverUrl").asString());
        String id = id(json(admin.json("POST", ADMIN_ARTICLES, payload), 201));
        assertEquals(payload.get("coverUrl"), json(visitor.json("GET", ARTICLES + "/" + id, null), 200).path("coverUrl").asString());
        json(admin.json("PATCH", ADMIN_ARTICLES + "/" + id + "/status", Map.of("status", "ARCHIVED")), 200);
        assertEquals(404, visitor.json("GET", ARTICLES + "/" + id, null).statusCode());
        assertFalse(ids(json(visitor.json("GET", ARTICLES, null), 200)).contains(id));
        assertEquals(1, count("SELECT COUNT(*) FROM public_articles WHERE id=? AND status='ARCHIVED' AND published_at IS NULL", id));
    }

    @Test
    @DisplayName("PC-04 Invalid image body is rejected without a cover record")
    void invalidCoverDoesNotWrite() throws Exception {
        var admin = signedIn(administrator);
        assertEquals(422, admin.upload(new byte[0]).statusCode());
        assertEquals(422, admin.upload("synthetic non-image content".getBytes(StandardCharsets.UTF_8)).statusCode());
        assertEquals(422, admin.upload(new byte[8 * 1024 * 1024 + 1]).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM public_article_covers"));
    }

    @Test
    @DisplayName("PC-05 Invalid rating and unavailable attribution leave the database unchanged")
    void invalidReviewDoesNotWrite() throws Exception {
        var author = signedIn(student);
        assertEquals(400, author.json("POST", REVIEWS + "/mine", review(0, "Điểm không hợp lệ.")).statusCode());
        assertEquals(400, author.json("POST", REVIEWS + "/mine", review(6, "Điểm không hợp lệ.")).statusCode());
        assertEquals(403, author.json("POST", REVIEWS + "/mine",
            Map.of("audience", "ENTERPRISE", "rating", 5, "message", "Ngữ cảnh không được cấp.")).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM partner_community_reviews"));
    }

    @Test
    @DisplayName("PC-06 Duplicate submission keeps one review and public DTO excludes private fields")
    void duplicateSubmissionKeepsOriginal() throws Exception {
        var author = signedIn(student);
        String message = "Giữ nguyên đánh giá đã gửi.";
        var created = json(author.json("POST", REVIEWS + "/mine", review(1, message)), 202);
        var duplicate = json(author.json("POST", REVIEWS + "/mine", review(5, "Bản gửi lần hai.")), 409);
        assertEquals("COMMUNITY_REVIEW_EXISTS", duplicate.path("errorCode").asString());
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE user_id=?", student.id));
        var current = json(author.json("GET", REVIEWS + "/mine", null), 200).path("review");
        assertEquals(id(created), id(current));
        assertEquals(1, current.path("rating").asInt());
        assertEquals(message, current.path("message").asString());
        var publicView = json(new Session().json("GET", REVIEWS, null), 200).get(0);
        assertEquals(message, publicView.path("message").asString());
        assertEquals(java.util.Set.of("audience", "publicName", "rating", "message"), publicView.propertyNames());
    }

    @Test
    @DisplayName("PC-07 Two moderator sessions reject a stale decision without a second audit event")
    void staleModeratorDecision() throws Exception {
        var author = signedIn(student);
        String id = id(json(author.json("POST", REVIEWS + "/mine", review(5, "Đánh giá với hai người kiểm duyệt.")), 202));
        var first = signedIn(administrator);
        var second = signedIn(account(Role.ADMIN, null));
        long version = json(second.json("GET", ADMIN_REVIEWS + "?status=PUBLISHED", null), 200)
            .path("items").get(0).path("version").asLong();
        assertEquals(204, moderate(first, id, "HIDE", version).statusCode());
        assertEquals(409, moderate(second, id, "PUBLISH", version).statusCode());
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE id=? AND version=? AND review_status='REJECTED'", id, version + 1));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action='COMMUNITY_REVIEW_HIDE'", id));
        assertEquals(0, count("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action='COMMUNITY_REVIEW_PUBLISH'", id));
    }

    @Test
    @DisplayName("PC-08 A rejected review is resubmitted with the same ID and next version")
    void rejectedReviewCanBeResubmitted() throws Exception {
        var author = signedIn(student);
        var first = json(author.json("POST", REVIEWS + "/mine", review(1, "Bản nhận xét lần đầu.")), 202);
        String id = id(first);
        long version = first.path("version").asLong();
        assertEquals(204, moderate(signedIn(administrator), id, "HIDE", version).statusCode());
        var revised = json(author.json("POST", REVIEWS + "/mine", review(5, "Bản nhận xét cập nhật.")), 202);
        assertEquals(id, id(revised));
        assertEquals(version + 2, revised.path("version").asLong());
        assertEquals("PUBLISHED", revised.path("status").asString());
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE id=? AND rating=5 AND review_status='PUBLISHED'", id));
        assertEquals(2, count("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action='COMMUNITY_REVIEW_SUBMITTED'", id));
    }

    @Test
    @DisplayName("PUB-06 Switching the featured article leaves one winner, including concurrent updates")
    void featuredChangesAndConcurrentEdits() throws Exception {
        var first = signedIn(administrator);
        var second = signedIn(account(Role.ADMIN, null));
        var a = article("Bài nổi bật A", "Thông tin của bài A.", "PUBLISHED");
        var b = article("Bài nổi bật B", "Thông tin của bài B.", "PUBLISHED");
        String aId = id(json(first.json("POST", ADMIN_ARTICLES, featured(a, true)), 201));
        String bId = id(json(second.json("POST", ADMIN_ARTICLES, b), 201));
        json(second.json("PUT", ADMIN_ARTICLES + "/" + bId, featured(b, true)), 200);
        assertEquals(List.of(bId), featuredIds());
        assertEquals(bId, id(json(new Session().json("GET", ARTICLES, null), 200).get(0)));

        // Start with no featured row, so the two requests compete to become the first.
        json(second.json("PUT", ADMIN_ARTICLES + "/" + bId, b), 200);
        assertEquals(List.of(), featuredIds());
        var results = concurrently(
            () -> first.json("PUT", ADMIN_ARTICLES + "/" + aId, featured(a, true)).statusCode(),
            () -> second.json("PUT", ADMIN_ARTICLES + "/" + bId, featured(b, true)).statusCode());
        assertTrue(results.contains(200) && Set.of(200, 409).containsAll(results), () -> "Status codes " + results);
        var selected = featuredIds();
        assertEquals(1, selected.size(), () -> "Expected one featured row after concurrent updates. Status codes " + results);
        assertEquals(selected.getFirst(), id(json(new Session().json("GET", ARTICLES, null), 200).get(0)));
    }

    @Test
    @DisplayName("PUB-07 Published feed limits 31 rows to the first 30 with deterministic ordering")
    void publicFeedLimitAndOrdering() throws Exception {
        var expected = new ArrayList<String>();
        for (int i = 0; i < 31; i++) {
            var instant = Instant.parse(i == 0 ? "2026-01-01T00:00:00Z" : "2026-01-02T00:00:00Z");
            insertFeedArticle(feedId(i), "Bài xếp hạng " + i, "PUBLISHED", i == 30, i < 3 ? 1 : i, instant);
        }
        insertFeedArticle(feedId(31), "Bản nháp đứng ngoài danh sách", "DRAFT", true, 0, null);
        insertFeedArticle(feedId(32), "Bản lưu trữ đứng ngoài danh sách", "ARCHIVED", true, 0, null);
        for (int i : List.of(30, 2, 1, 0)) expected.add(feedId(i));
        for (int i = 3; i < 29; i++) expected.add(feedId(i));
        var guest = new Session();
        assertEquals(expected, ids(json(guest.json("GET", ARTICLES, null), 200)));
        assertEquals(200, guest.json("GET", ARTICLES + "/" + feedId(29), null).statusCode());
        assertEquals(404, guest.json("GET", ARTICLES + "/" + feedId(32), null).statusCode());
    }

    @Test
    @DisplayName("PUB-13 A representative selects one of two organizations and the public view exposes only that attribution")
    void selectedAttributionIsPersistedAndPublic() throws Exception {
        var first = organization("Doanh nghiệp tổng hợp Bắc", Organization.Type.ENTERPRISE);
        var second = organization("Doanh nghiệp tổng hợp Nam", Organization.Type.ENTERPRISE);
        var representative = account(Role.ENTERPRISE, first.id);
        addMembership(representative, Role.ENTERPRISE, second.id);
        grantReviewMandate(representative, first);
        grantReviewMandate(representative, second);
        var author = signedIn(representative);
        var choices = json(author.json("GET", REVIEWS + "/mine", null), 200).path("attributions");
        assertEquals(Set.of(first.id, second.id), Set.of(
            choices.get(0).path("organizationId").asString(), choices.get(1).path("organizationId").asString()));
        assertEquals(2, choices.size());
        var submitted = json(author.json("POST", REVIEWS + "/mine", enterpriseReview(second, "Đánh giá với doanh nghiệp đã chọn.")), 202);
        String id = id(submitted);
        assertEquals(second.id, jdbc.queryForObject("SELECT organization_id FROM partner_community_reviews WHERE id=?", String.class, id));
        assertEquals(second.name, jdbc.queryForObject("SELECT public_name FROM partner_community_reviews WHERE id=?", String.class, id));
        var visible = json(new Session().json("GET", REVIEWS, null), 200).get(0);
        assertEquals(second.name, visible.path("publicName").asString());
        assertEquals(Set.of("audience", "publicName", "rating", "message"), visible.propertyNames());
    }

    @Test
    @DisplayName("PUB-14 An active session loses attribution after the representative mandate is revoked")
    void revokedRepresentativeCannotSubmit() throws Exception {
        var enterprise = organization("Đại diện tổng hợp đã thu hồi", Organization.Type.ENTERPRISE);
        var representative = account(Role.ENTERPRISE, enterprise.id);
        String mandate = grantReviewMandate(representative, enterprise);
        var author = signedIn(representative);
        assertEquals(enterprise.id, json(author.json("GET", REVIEWS + "/mine", null), 200)
            .path("attributions").get(0).path("organizationId").asString());
        assertEquals(1, jdbc.update("""
            UPDATE organization_mandates
            SET state='REVOKED', version=version+1, revoked_at=UTC_TIMESTAMP(6), revoked_by=?, reason_code='REPLACED'
            WHERE id=?
            """, administrator.id, mandate));
        assertEquals(0, json(author.json("GET", REVIEWS + "/mine", null), 200).path("attributions").size());
        assertEquals(403, author.json("POST", REVIEWS + "/mine",
            enterpriseReview(enterprise, "Ngữ cảnh trước khi thu hồi.")).statusCode());
        assertEquals(0, count("SELECT COUNT(*) FROM partner_community_reviews WHERE user_id=?", representative.id));
    }

    @Test
    @DisplayName("PUB-17 Review queue combines filters and paginates equal timestamps without overlap")
    void moderationQueueFiltersAndStablePages() throws Exception {
        var expected = new ArrayList<String>();
        for (int i = 0; i < 21; i++) {
            expected.addFirst(insertQueueReview("Review lọc " + i, Role.STUDENT, 5, "PUBLISHED", i));
        }
        insertQueueReview("Loại ra vì khác số sao", Role.STUDENT, 4, "PUBLISHED", 21);
        insertQueueReview("Loại ra vì khác đối tượng", Role.ENTERPRISE, 5, "PUBLISHED", 22);
        insertQueueReview("Loại ra vì đã ẩn", Role.STUDENT, 5, "REJECTED", 23);
        var admin = signedIn(administrator);
        String filter = ADMIN_REVIEWS + "?status=PUBLISHED&rating=5&audience=STUDENT&page=";
        var first = json(admin.json("GET", filter + "0", null), 200);
        var next = json(admin.json("GET", filter + "1", null), 200);
        assertTrue(first.path("hasNext").asBoolean());
        assertFalse(next.path("hasNext").asBoolean());
        assertEquals(expected.subList(0, 20), ids(first.path("items")));
        assertEquals(expected.subList(20, 21), ids(next.path("items")));
        assertEquals(21, count("SELECT COUNT(*) FROM partner_community_reviews WHERE review_status='PUBLISHED' AND rating=5 AND audience='STUDENT'"));
        assertEquals(400, admin.json("GET", filter + "-1", null).statusCode());
    }

    @Test
    @DisplayName("PUB-18 Concurrent publish/reject decisions on the same pending review create only one transition")
    void twoModeratorsRaceOnPendingReview() throws Exception {
        var first = signedIn(administrator);
        var second = signedIn(account(Role.ADMIN, null));
        String id = insertQueueReview("Hai kiểm duyệt viên cùng xử lý", Role.STUDENT, 5, "PENDING", 0);
        assertEquals(1, json(first.json("GET", ADMIN_REVIEWS + "?status=PENDING", null), 200).path("items").get(0).path("version").asLong());
        assertEquals(1, json(second.json("GET", ADMIN_REVIEWS + "?status=PENDING", null), 200).path("items").get(0).path("version").asLong());
        var results = concurrently(
            () -> moderate(first, id, "PUBLISH", 1).statusCode(),
            () -> moderate(second, id, "REJECT", 1).statusCode());
        assertTrue(results.containsAll(List.of(204, 409)), () -> "Status codes " + results);
        boolean published = results.getFirst() == 204;
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE id=? AND review_status=? AND version=2",
            id, published ? "PUBLISHED" : "REJECTED"));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action IN ('COMMUNITY_REVIEW_PUBLISH','COMMUNITY_REVIEW_REJECT')", id));
        assertEquals(published ? 1 : 0, json(new Session().json("GET", REVIEWS, null), 200).size());
    }

    @Test
    @DisplayName("EX-03 Navigation can obtain two CSRF responses after login without a session write conflict")
    void parallelNewSessionCsrfReads() throws Exception {
        var observations = new ArrayList<List<Integer>>();
        for (int attempt = 0; attempt < 4; attempt++) {
            var session = login(administrator);
            observations.add(concurrently(
                () -> session.json("GET", "/api/v1/auth/csrf", null).statusCode(),
                () -> session.json("GET", "/api/v1/auth/csrf", null).statusCode()));
            assertEquals(200, session.json("GET", "/api/v1/auth/me", null).statusCode());
        }
        // Login must persist the rotated token before either reader reaches the session.
        assertTrue(observations.stream().allMatch(pair -> pair.equals(List.of(200, 200))),
            () -> "Concurrent post-login CSRF status pairs: " + observations);
    }

    @Test
    @DisplayName("Public content Chromium harness over real HTTP and MySQL")
    void publicContentChromiumScenarios() throws Exception {
        var admin = signedIn(administrator);
        var cover = json(admin.upload(png()), 201);
        var publish = new HashMap<>(article(UI_PUBLISH, "Nội dung sẽ xuất bản\n\nChữ Việt: chữ ữ và <b>Nhịp cầu</b>.", "DRAFT"));
        publish.put("coverUrl", cover.path("coverUrl").asString());
        String publishId = id(json(admin.json("POST", ADMIN_ARTICLES, publish), 201));
        var edit = json(admin.json("POST", ADMIN_ARTICLES, article(UI_EDIT, "Nội dung ban đầu", "PUBLISHED")), 201);
        String editId = id(edit);
        String archiveId = id(json(admin.json("POST", ADMIN_ARTICLES, article("Bài lưu trữ sau khi công bố", "Bài sẽ chuyển lưu trữ.", "PUBLISHED")), 201));
        String deleteId = id(json(admin.json("POST", ADMIN_ARTICLES, article("Bài lưu trữ sẽ xóa", "Bài QA đã lưu trữ.", "ARCHIVED")), 201));
        String reviewId = id(json(signedIn(student).json("POST", REVIEWS + "/mine", review(5, UI_REVIEW)), 202));
        String approveId = insertQueueReview("Đánh giá QA đang chờ duyệt", Role.STUDENT, 5, "PENDING", 0);
        String rejectId = insertQueueReview("Đánh giá QA đang chờ từ chối", Role.STUDENT, 4, "PENDING", 1);
        var oneStar = account(Role.STUDENT, school.id);
        var fiveStars = account(Role.STUDENT, school.id);
        var consentAuthor = account(Role.STUDENT, school.id);
        for (int i = 0; i < 21; i++) {
            insertQueueReview("Đánh giá phân trang UI " + i, Role.STUDENT, 3, "PUBLISHED", 50 + i);
        }
        var first = organization("Doanh nghiệp UI Bắc", Organization.Type.ENTERPRISE);
        var second = organization("Doanh nghiệp UI Nam", Organization.Type.ENTERPRISE);
        var representative = account(Role.ENTERPRISE, first.id);
        addMembership(representative, Role.ENTERPRISE, second.id);
        grantReviewMandate(representative, first);
        grantReviewMandate(representative, second);
        var fixture = Map.of(
            "oneStarEmail", oneStar.email, "fiveStarsEmail", fiveStars.email, "reviewAuthorEmail", student.email,
            "representativeEmail", representative.email, "publishedId", publishId, "archiveId", archiveId,
            "deleteId", deleteId, "priorPublishedAt", edit.path("publishedAt").asString(),
            "selectedOrganizationId", second.id, "consentEmail", consentAuthor.email);
        String browserPort;
        try (var socket = new ServerSocket(0)) {
            browserPort = Integer.toString(socket.getLocalPort());
        }
        var runner = new ProcessBuilder(publicContentBrowserCommand(System.getProperty("os.name")))
            .directory(Path.of("web-demo").toFile());
        Path output = Files.createDirectories(Path.of("target"));
        runner.redirectErrorStream(true).redirectOutput(output.resolve("qa-public-content-browser.log").toFile());
        configureBrowserEnvironment(runner.environment(), output, browserPort, port, administrator.email, PASSWORD,
            JSON.writeValueAsString(fixture));
        Process browser = runner.start();
        try {
            assertTrue(browser.waitFor(900, TimeUnit.SECONDS), "Public content browser harness timed out");
        } finally {
            if (browser.isAlive()) {
                browser.descendants().forEach(ProcessHandle::destroyForcibly);
                browser.destroyForcibly();
            }
        }
        assertEquals(1, count("SELECT COUNT(*) FROM public_articles WHERE title=? AND status='DRAFT' AND published_at IS NULL", UI_DRAFT));
        assertEquals(1, count("SELECT COUNT(*) FROM public_articles WHERE id=? AND status='PUBLISHED' AND published_at IS NOT NULL", publishId));
        assertEquals(1, count("SELECT COUNT(*) FROM public_articles WHERE id=? AND title=? AND summary=? AND status='DRAFT' AND published_at IS NULL",
            editId, UI_EDITED, "Tóm tắt mới sau khi sửa."));
        assertEquals(1, count("SELECT COUNT(*) FROM public_articles WHERE id=? AND status='ARCHIVED' AND published_at IS NULL", archiveId));
        assertEquals(0, count("SELECT COUNT(*) FROM public_articles WHERE id=?", deleteId));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action='PUBLIC_ARTICLE_DELETED' AND resource_id=? AND actor_id=?", deleteId, administrator.id));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action='PUBLIC_ARTICLE_STATUS_CHANGED' AND resource_id=? AND actor_id=?", publishId, administrator.id));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action='PUBLIC_ARTICLE_UPDATED' AND resource_id=? AND actor_id=?", editId, administrator.id));
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE id=? AND review_status='REJECTED'", reviewId));
        assertEquals(1, count("SELECT COUNT(*) FROM audit_logs WHERE action='COMMUNITY_REVIEW_HIDE' AND resource_id=? AND actor_id=?", reviewId, administrator.id));
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE id=? AND review_status='PUBLISHED' AND version=2", approveId));
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE id=? AND review_status='REJECTED' AND version=2 AND published_at IS NULL", rejectId));
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE user_id=? AND rating=1", oneStar.id));
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE user_id=? AND rating=5", fiveStars.id));
        assertEquals(1, count("SELECT COUNT(*) FROM partner_community_reviews WHERE user_id=? AND organization_id=? AND public_name=?", representative.id, second.id, second.name));
        assertEquals(0, browser.exitValue(), () -> browserFailureDetails(output));
    }

    static List<String> publicContentBrowserCommand(String osName) {
        String node = osName.toLowerCase(Locale.ROOT).contains("win") ? "node.exe" : "node";
        return List.of(node, "node_modules/@playwright/test/cli.js", "test",
            "--config=playwright.public-content.config.ts");
    }

    static void configureBrowserEnvironment(Map<String, String> environment, Path output, String browserPort,
                                            int apiPort, String adminEmail, String password, String fixture)
        throws IOException {
        Path absoluteOutput = output.toAbsolutePath();
        Path npmCache = Files.createDirectories(absoluteOutput.resolve("public-content-npm-cache"));
        Path browserTemp = Files.createDirectories(absoluteOutput.resolve("public-content-browser-tmp"));
        Path xdgCache = Files.createDirectories(absoluteOutput.resolve("public-content-xdg-cache"));
        Path xdgConfig = Files.createDirectories(absoluteOutput.resolve("public-content-xdg-config"));
        String cachePath = npmCache.toString();
        String tempPath = browserTemp.toString();
        environment.put("npm_config_cache", cachePath);
        environment.put("NPM_CONFIG_CACHE", cachePath);
        environment.put("npm_config_update_notifier", "false");
        environment.put("npm_config_audit", "false");
        environment.put("npm_config_fund", "false");
        environment.put("TMPDIR", tempPath);
        environment.put("TEMP", tempPath);
        environment.put("TMP", tempPath);
        environment.put("XDG_CACHE_HOME", xdgCache.toString());
        environment.put("XDG_CONFIG_HOME", xdgConfig.toString());
        environment.putAll(Map.of("E2E_PORT", browserPort, "MEETING_CLOUD_E2E", "false",
            "API_PROXY_TARGET", "http://127.0.0.1:" + apiPort,
            "E2E_REPORT_FILE", "../target/qa-public-content-browser.xml",
            "PUBLIC_QA_ADMIN", adminEmail, "PUBLIC_QA_PASSWORD", password, "PUBLIC_QA_FIXTURE", fixture));
        // Preserve HOME and PLAYWRIGHT_BROWSERS_PATH so Chromium uses the location installed by CI.
    }

    static String browserFailureDetails(Path output) {
        var details = new StringBuilder("Public content Playwright runner failed.");
        Path report = output.resolve("qa-public-content-browser.xml");
        if (Files.isRegularFile(report)) {
            try {
                var factory = DocumentBuilderFactory.newInstance();
                factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
                factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
                factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
                factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
                var root = factory.newDocumentBuilder().parse(report.toFile()).getDocumentElement();
                details.append("\nPlaywright JUnit: tests=").append(root.getAttribute("tests"))
                    .append(", failures=").append(root.getAttribute("failures"))
                    .append(", errors=").append(root.getAttribute("errors"))
                    .append(", skipped=").append(root.getAttribute("skipped"));
                NodeList cases = root.getElementsByTagName("testcase");
                int includedProblems = 0;
                int omittedProblems = 0;
                for (int i = 0; i < cases.getLength(); i++) {
                    var testCase = (Element) cases.item(i);
                    for (String tag : List.of("failure", "error")) {
                        NodeList problems = testCase.getElementsByTagName(tag);
                        for (int j = 0; j < problems.getLength(); j++) {
                            if (includedProblems >= 5) {
                                omittedProblems++;
                                continue;
                            }
                            var problem = (Element) problems.item(j);
                            var message = problem.getAttribute("message");
                            if (message.isBlank()) message = problem.getTextContent();
                            details.append("\nFailed case: ").append(testCase.getAttribute("name"))
                                .append(" — ").append(compact(message, 260));
                            includedProblems++;
                        }
                    }
                }
                if (omittedProblems > 0) {
                    details.append("\nAdditional Playwright failures omitted: ").append(omittedProblems);
                }
            } catch (Exception e) {
                details.append("\nCould not read Playwright JUnit report: ").append(e.getClass().getSimpleName());
            }
        } else {
            details.append("\nPlaywright JUnit report was not created.");
        }

        Path log = output.resolve("qa-public-content-browser.log");
        if (Files.isRegularFile(log)) {
            try {
                List<String> lines = Files.readAllLines(log, StandardCharsets.UTF_8);
                int first = Math.max(0, lines.size() - 25);
                details.append("\nLast Playwright runner lines:");
                for (int i = first; i < lines.size(); i++) {
                    String line = lines.get(i).strip();
                    if (line.matches("(?i).*(password|passwd|secret|token|authorization|cookie|credential|bearer).*")) {
                        line = "[sensitive runner line omitted]";
                    }
                    details.append("\n").append(compact(line, 150));
                }
            } catch (Exception e) {
                details.append("\nCould not read Playwright runner log: ").append(e.getClass().getSimpleName());
            }
        } else {
            details.append("\nPlaywright runner log was not created.");
        }
        String message = details.toString();
        return message.length() <= 6000 ? message : message.substring(0, 5999) + " …";
    }

    private static String compact(String text, int limit) {
        String value = text == null ? "" : text.replaceAll("\\s+", " ").trim();
        return value.length() <= limit ? value : value.substring(0, limit) + " …";
    }

    private Organization organization(String name, Organization.Type type) {
        var organization = new Organization();
        organization.name = name;
        organization.type = type;
        organization.status = Organization.Status.VERIFIED;
        return organizations.saveAndFlush(organization);
    }

    private UserAccount account(Role role, String organizationId) {
        var user = new UserAccount();
        user.email = UUID.randomUUID() + "@public-content.example.test";
        user.displayName = "Tài khoản QA tổng hợp";
        user.passwordHash = encoder.encode(PASSWORD);
        user.status = AccountStatus.ACTIVE;
        users.saveAndFlush(user);
        addMembership(user, role, organizationId);
        return user;
    }

    private void addMembership(UserAccount user, Role role, String organizationId) {
        var membership = new Membership();
        membership.userId = user.id;
        membership.role = role;
        membership.organizationId = organizationId;
        memberships.saveAndFlush(membership);
    }

    private String grantReviewMandate(UserAccount owner, Organization organization) {
        String application = UUID.randomUUID().toString();
        String policy = jdbc.queryForObject("SELECT MIN(policy_version) FROM org_verification_policies", String.class);
        jdbc.update("""
            INSERT INTO organization_applications
                (id,owner_user_id,purpose,organization_type,target_organization_id,state,submission_no,
                 identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at)
            VALUES (?,?,'NEW_ORGANIZATION','ENTERPRISE',?,'APPROVED',1,REPEAT('0',64),JSON_OBJECT(),?,JSON_ARRAY(),
                UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """, application, owner.id, organization.id, policy);
        jdbc.update("""
            INSERT INTO org_application_submissions
                (application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at)
            VALUES (?,1,1,JSON_OBJECT(),REPEAT('0',64),?,UTC_TIMESTAMP(6))
            """, application, owner.id);
        String id = UUID.randomUUID().toString();
        jdbc.update("""
            INSERT INTO organization_mandates
                (id,organization_id,subject_user_id,kind,state,source_application_id,source_submission_no,
                 granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json)
            VALUES (?,?,?,'ENTERPRISE_PRIMARY','ACTIVE',?,1,?,'SYNTHETIC-PUBLIC-CONTENT',
                UTC_TIMESTAMP(6)-INTERVAL 2 DAY,UTC_TIMESTAMP(6)+INTERVAL 1 DAY,JSON_ARRAY(),JSON_ARRAY())
            """, id, organization.id, owner.id, application, administrator.id);
        return id;
    }

    private void insertFeedArticle(String id, String title, String status, boolean featured, int order, Instant publishedAt) {
        jdbc.update("""
            INSERT INTO public_articles
                (id,category,title,summary,content,cover_url,featured,status,display_order,created_at,updated_at,published_at)
            VALUES (?,'hop-tac',?,'Tóm tắt test','Nội dung test',?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),?)
            """, id, title, COVER, featured, status, order, publishedAt == null ? null : Timestamp.from(publishedAt));
    }

    private String insertQueueReview(String message, Role audience, int rating, String status, int sequence) {
        String orgId = audience == Role.ENTERPRISE ? organization("Doanh nghiệp tổng hợp queue", Organization.Type.ENTERPRISE).id : school.id;
        var user = account(audience, orgId);
        // Preserve a stable order within this fixture without sharing audit resource IDs across tests.
        String id = new UUID(reviewIdNamespace, sequence + 1L).toString();
        jdbc.update("""
            INSERT INTO partner_community_reviews
                (id,user_id,audience,organization_id,public_name,rating,message,review_status,submitted_at,published_at)
            VALUES (?,?,?,?,?,?,?,?,'2026-01-01 00:00:00',IF(?='PUBLISHED','2026-01-01 00:00:00',NULL))
            """, id, user.id, audience.name(), audience == Role.STUDENT ? null : orgId, user.displayName, rating, message, status, status);
        return id;
    }

    private static String feedId(int index) {
        return new UUID(0, index + 1L).toString();
    }

    private List<String> featuredIds() {
        return jdbc.queryForList("SELECT id FROM public_articles WHERE featured=1", String.class);
    }

    private static Map<String, Object> featured(Map<String, Object> article, boolean selected) {
        var changed = new HashMap<>(article);
        changed.put("featured", selected);
        return changed;
    }

    private static Map<String, Object> enterpriseReview(Organization organization, String message) {
        return Map.of("audience", "ENTERPRISE", "organizationId", organization.id, "rating", 5, "message", message);
    }

    private static List<Integer> concurrently(Callable<Integer> first, Callable<Integer> second) throws Exception {
        var ready = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var left = executor.submit(() -> { ready.await(10, TimeUnit.SECONDS); return first.call(); });
            var right = executor.submit(() -> { ready.await(10, TimeUnit.SECONDS); return second.call(); });
            return List.of(left.get(30, TimeUnit.SECONDS), right.get(30, TimeUnit.SECONDS));
        }
    }

    private static List<String> ids(JsonNode array) {
        var result = new ArrayList<String>();
        for (var item : array) result.add(id(item));
        return result;
    }

    private Session signedIn(UserAccount user) throws Exception {
        var session = login(user);
        session.refreshCsrf();
        return session;
    }

    private Session login(UserAccount user) throws Exception {
        var session = new Session();
        session.refreshCsrf();
        assertEquals(200, session.json("POST", "/api/v1/auth/login", Map.of("email", user.email, "password", PASSWORD)).statusCode());
        return session;
    }

    private static Map<String, Object> article(String title, String content, String status) {
        return Map.of("category", "hop-tac", "title", title, "summary", "Tóm tắt QA", "content", content,
            "coverUrl", COVER, "status", status);
    }

    private static Map<String, Object> review(int rating, String message) {
        return Map.of("audience", "STUDENT", "rating", rating, "message", message);
    }

    private static HttpResponse<byte[]> moderate(Session admin, String id, String decision, long version) throws Exception {
        return admin.json("POST", ADMIN_REVIEWS + "/" + id + "/decision", Map.of("decision", decision, "version", version));
    }

    private int count(String sql, Object... values) {
        // Retry up to 5s to allow Playwright mutations to commit before asserting.
        for (int i = 0; i < 10; i++) {
            int result = jdbc.queryForObject(sql, Integer.class, values);
            if (result > 0) return result;
            try { Thread.sleep(500); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
        }
        return jdbc.queryForObject(sql, Integer.class, values);
    }

    private static byte[] png() throws Exception {
        var bytes = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "png", bytes));
        return bytes.toByteArray();
    }

    private static String id(JsonNode value) { return value.path("id").asString(); }

    private static JsonNode json(HttpResponse<byte[]> response, int status) throws Exception {
        assertEquals(status, response.statusCode());
        return JSON.readTree(response.body());
    }

    private final class Session {
        private final HttpClient client = HttpClient.newBuilder().cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
            .connectTimeout(Duration.ofSeconds(10)).build();
        private String csrf;

        void refreshCsrf() throws Exception {
            csrf = PublicContentIT.json(json("GET", "/api/v1/auth/csrf", null), 200).path("token").asString();
            assertFalse(csrf.isBlank());
        }

        HttpResponse<byte[]> json(String method, String path, Object data) throws Exception {
            return send(method, path, data == null ? null : JSON.writeValueAsBytes(data), "application/json");
        }

        HttpResponse<byte[]> upload(byte[] image) throws Exception {
            String boundary = "qa-" + UUID.randomUUID();
            var body = new ByteArrayOutputStream();
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"qa.png\"\r\n"
                + "Content-Type: image/png\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            body.write(image);
            body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
            return send("POST", ADMIN_ARTICLES + "/covers", body.toByteArray(), "multipart/form-data; boundary=" + boundary);
        }

        HttpResponse<byte[]> send(String method, String path, byte[] data, String contentType) throws Exception {
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(20));
            if (contentType != null) request.header("Content-Type", contentType);
            if (csrf != null && !method.equals("GET")) request.header("X-CSRF-TOKEN", csrf);
            return client.send(request.method(method, data == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofByteArray(data)).build(), HttpResponse.BodyHandlers.ofByteArray());
        }
    }
}
