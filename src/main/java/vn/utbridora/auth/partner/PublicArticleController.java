package vn.utbridora.auth.partner;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.security.AppPrincipal;

import static vn.utbridora.auth.operations.WorkflowValues.failure;

@RestController
@RequestMapping("/api/v1")
public class PublicArticleController {
    private static final String MANAGE_PERMISSION =
        "@authorizationPolicy.hasGlobal(authentication, 'organization:admin:review')";
    private static final Set<String> VALID_CATEGORIES = Set.of("hop-tac", "dao-tao", "sinh-vien");
    private static final long MAX_COVER_BYTES = 8 * 1024 * 1024L;

    public enum ArticleStatus { DRAFT, PUBLISHED, ARCHIVED }

    public record Article(
        String id,
        String category,
        String title,
        String summary,
        String content,
        String coverUrl,
        String photoCredit,
        boolean featured,
        ArticleStatus status,
        int displayOrder,
        Instant createdAt,
        Instant updatedAt,
        Instant publishedAt
    ) {}

    public record ArticleInput(
        @NotBlank @Size(max = 24) String category,
        @NotBlank @Size(max = 180) String title,
        @NotBlank @Size(max = 360) String summary,
        @NotBlank @Size(max = 12000) String content,
        @NotBlank @Size(max = 500) String coverUrl,
        @Size(max = 240) String photoCredit,
        Boolean featured,
        ArticleStatus status,
        Integer displayOrder
    ) {}

    public record StatusChange(@NotNull ArticleStatus status) {}
    public record CoverUploadResponse(String id, String coverUrl) {}

    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public PublicArticleController(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @GetMapping("/public-articles")
    public List<Article> listPublished() {
        return jdbc.query("""
            SELECT id, category, title, summary, content, cover_url, photo_credit, featured,
                   status, display_order, created_at, updated_at, published_at
            FROM public_articles
            WHERE status = 'PUBLISHED'
            ORDER BY featured DESC, display_order ASC, published_at DESC, id DESC
            LIMIT 30
            """, PublicArticleController::mapArticle);
    }

    @GetMapping("/public-articles/covers/{id}")
    public ResponseEntity<byte[]> readCover(@PathVariable UUID id) {
        var rows = jdbc.query(
            "SELECT content_type, data FROM public_article_covers WHERE id = ?",
            (rs, n) -> new CoverBlob(rs.getString("content_type"), rs.getBytes("data")),
            id.toString()
        );
        if (rows.isEmpty()) throw failure(404, "RESOURCE_NOT_FOUND");
        CoverBlob blob = rows.getFirst();
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(blob.contentType()))
            .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
            .header("X-Content-Type-Options", "nosniff")
            .body(blob.data());
    }

    @GetMapping("/public-articles/{id}")
    public Article readPublished(@PathVariable UUID id) {
        return jdbc.query("""
            SELECT id, category, title, summary, content, cover_url, photo_credit, featured,
                   status, display_order, created_at, updated_at, published_at
            FROM public_articles WHERE id=? AND status='PUBLISHED'
            """, PublicArticleController::mapArticle, id.toString()).stream().findFirst()
            .orElseThrow(() -> failure(404, "RESOURCE_NOT_FOUND"));
    }

    @GetMapping("/admin/public-articles")
    @PreAuthorize(MANAGE_PERMISSION)
    public List<Article> listAdmin() {
        return jdbc.query("""
            SELECT id, category, title, summary, content, cover_url, photo_credit, featured,
                   status, display_order, created_at, updated_at, published_at
            FROM public_articles
            ORDER BY featured DESC,
                     CASE status WHEN 'PUBLISHED' THEN 0 WHEN 'DRAFT' THEN 1 ELSE 2 END,
                     display_order ASC,
                     updated_at DESC
            LIMIT 100
            """, PublicArticleController::mapArticle);
    }

    @PostMapping("/admin/public-articles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(MANAGE_PERMISSION)
    @Transactional
    public Article create(Authentication actor, @Valid @RequestBody ArticleInput input) {
        ValidatedArticle data = validate(input);
        String id = UUID.randomUUID().toString();
        String userId = userId(actor);
        if (data.featured()) {
            jdbc.update("UPDATE public_articles SET featured = 0 WHERE featured = 1");
        }
        jdbc.update("""
            INSERT INTO public_articles (
                id, category, title, summary, content, cover_url, photo_credit,
                featured, status, display_order, created_by, created_at, updated_at, published_at
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
                CASE WHEN ? = 'PUBLISHED' THEN UTC_TIMESTAMP(6) ELSE NULL END
            )
            """,
            id, data.category(), data.title(), data.summary(), data.content(), data.coverUrl(),
            data.photoCredit(), data.featured() ? 1 : 0, data.status().name(), data.displayOrder(),
            userId, data.status().name()
        );
        audit.write(userId, "PUBLIC_ARTICLE_CREATED", "public_article", id, "SUCCESS");
        return findById(id);
    }

    @PutMapping("/admin/public-articles/{id}")
    @PreAuthorize(MANAGE_PERMISSION)
    @Transactional
    public Article update(Authentication actor, @PathVariable UUID id, @Valid @RequestBody ArticleInput input) {
        ValidatedArticle data = validate(input);
        String articleId = id.toString();
        if (data.featured()) {
            jdbc.update("UPDATE public_articles SET featured = 0 WHERE featured = 1 AND id <> ?", articleId);
        }
        int updated = jdbc.update("""
            UPDATE public_articles
            SET category = ?, title = ?, summary = ?, content = ?, cover_url = ?, photo_credit = ?,
                featured = ?, status = ?, display_order = ?, updated_at = UTC_TIMESTAMP(6),
                published_at = CASE
                    WHEN ? = 'PUBLISHED' AND published_at IS NULL THEN UTC_TIMESTAMP(6)
                    WHEN ? <> 'PUBLISHED' THEN NULL
                    ELSE published_at
                END
            WHERE id = ?
            """,
            data.category(), data.title(), data.summary(), data.content(), data.coverUrl(),
            data.photoCredit(), data.featured() ? 1 : 0, data.status().name(), data.displayOrder(),
            data.status().name(), data.status().name(), articleId
        );
        if (updated != 1) throw failure(404, "RESOURCE_NOT_FOUND");
        audit.write(userId(actor), "PUBLIC_ARTICLE_UPDATED", "public_article", articleId, "SUCCESS");
        return findById(articleId);
    }

    @PatchMapping("/admin/public-articles/{id}/status")
    @PreAuthorize(MANAGE_PERMISSION)
    @Transactional
    public Article changeStatus(Authentication actor, @PathVariable UUID id, @Valid @RequestBody StatusChange change) {
        String articleId = id.toString();
        int updated = jdbc.update("""
            UPDATE public_articles
            SET status = ?, updated_at = UTC_TIMESTAMP(6),
                published_at = CASE
                    WHEN ? = 'PUBLISHED' THEN COALESCE(published_at, UTC_TIMESTAMP(6))
                    ELSE NULL
                END
            WHERE id = ?
            """,
            change.status().name(), change.status().name(), articleId
        );
        if (updated != 1) throw failure(404, "RESOURCE_NOT_FOUND");
        audit.write(userId(actor), "PUBLIC_ARTICLE_STATUS_CHANGED", "public_article", articleId, "SUCCESS");
        return findById(articleId);
    }

    @DeleteMapping("/admin/public-articles/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(MANAGE_PERMISSION)
    @Transactional
    public void delete(Authentication actor, @PathVariable UUID id) {
        String articleId = id.toString();
        int deleted = jdbc.update("DELETE FROM public_articles WHERE id = ?", articleId);
        if (deleted != 1) throw failure(404, "RESOURCE_NOT_FOUND");
        audit.write(userId(actor), "PUBLIC_ARTICLE_DELETED", "public_article", articleId, "SUCCESS");
    }

    @PostMapping(value = "/admin/public-articles/covers", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(MANAGE_PERMISSION)
    @Transactional
    public CoverUploadResponse uploadCover(Authentication actor, @RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty() || file.getSize() > MAX_COVER_BYTES) {
            throw failure(422, "BUSINESS_VALIDATION");
        }
        SanitizedCover sanitized = sanitizeImage(file);
        String id = UUID.randomUUID().toString();
        jdbc.update(
            "INSERT INTO public_article_covers (id, content_type, data, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP(6))",
            id, sanitized.contentType(), sanitized.data()
        );
        audit.write(userId(actor), "PUBLIC_ARTICLE_COVER_UPLOADED", "public_article_cover", id, "SUCCESS");
        return new CoverUploadResponse(id, "/api/v1/public-articles/covers/" + id);
    }

    private Article findById(String id) {
        var rows = jdbc.query("""
            SELECT id, category, title, summary, content, cover_url, photo_credit, featured,
                   status, display_order, created_at, updated_at, published_at
            FROM public_articles WHERE id = ?
            """, PublicArticleController::mapArticle, id);
        if (rows.isEmpty()) throw failure(404, "RESOURCE_NOT_FOUND");
        return rows.getFirst();
    }

    private static ValidatedArticle validate(ArticleInput input) {
        String category = input.category().strip().toLowerCase(Locale.ROOT);
        if (!VALID_CATEGORIES.contains(category)) throw failure(422, "BUSINESS_VALIDATION");
        String title = input.title().strip();
        String summary = input.summary().strip();
        String content = input.content().strip();
        String coverUrl = input.coverUrl().strip();
        String photoCredit = input.photoCredit() == null ? "" : input.photoCredit().strip();
        if (title.length() < 2 || summary.length() < 2 || content.length() < 2) {
            throw failure(422, "BUSINESS_VALIDATION");
        }
        if (!(coverUrl.startsWith("/partner-network/")
            || coverUrl.startsWith("/api/v1/public-articles/covers/")
            || coverUrl.startsWith("https://"))) {
            throw failure(422, "BUSINESS_VALIDATION");
        }
        ArticleStatus status = input.status() == null ? ArticleStatus.PUBLISHED : input.status();
        boolean featured = Boolean.TRUE.equals(input.featured());
        int order = input.displayOrder() == null ? 0 : Math.max(0, Math.min(999, input.displayOrder()));
        return new ValidatedArticle(category, title, summary, content, coverUrl, photoCredit, featured, status, order);
    }

    private static SanitizedCover sanitizeImage(MultipartFile file) {
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(file.getBytes()))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw failure(422, "BUSINESS_VALIDATION");
            var reader = readers.next();
            try {
                reader.setInput(input, true, true);
                int w = reader.getWidth(0), h = reader.getHeight(0);
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                boolean isPng = format.equals("png");
                boolean isJpeg = format.equals("jpeg") || format.equals("jpg");
                if (w < 1 || h < 1 || w > 8192 || h > 8192 || (long) w * h > 25_000_000L || !(isPng || isJpeg)) {
                    throw failure(422, "BUSINESS_VALIDATION");
                }
                BufferedImage src = reader.read(0);
                BufferedImage clean = new BufferedImage(
                    w, h,
                    isPng ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB
                );
                var g = clean.createGraphics();
                try { g.drawImage(src, 0, 0, null); } finally { g.dispose(); }
                var out = new ByteArrayOutputStream();
                if (!ImageIO.write(clean, isPng ? "png" : "jpg", out)
                    || out.size() > MAX_COVER_BYTES) {
                    throw failure(422, "BUSINESS_VALIDATION");
                }
                return new SanitizedCover(isPng ? "image/png" : "image/jpeg", out.toByteArray());
            } finally {
                reader.dispose();
            }
        } catch (IOException ex) {
            throw failure(422, "BUSINESS_VALIDATION");
        }
    }

    private static Article mapArticle(ResultSet rs, int rowNum) throws SQLException {
        return new Article(
            rs.getString("id"),
            rs.getString("category"),
            rs.getString("title"),
            rs.getString("summary"),
            rs.getString("content"),
            rs.getString("cover_url"),
            rs.getString("photo_credit"),
            rs.getBoolean("featured"),
            ArticleStatus.valueOf(rs.getString("status")),
            rs.getInt("display_order"),
            toInstant(rs.getTimestamp("created_at")),
            toInstant(rs.getTimestamp("updated_at")),
            toInstant(rs.getTimestamp("published_at"))
        );
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    private static String userId(Authentication actor) {
        return ((AppPrincipal) actor.getPrincipal()).userId();
    }

    private record CoverBlob(String contentType, byte[] data) {
        @Override public boolean equals(Object o) { return o instanceof CoverBlob c && java.util.Objects.equals(contentType, c.contentType) && java.util.Arrays.equals(data, c.data); }
        @Override public int hashCode() { return 31 * java.util.Objects.hash(contentType) + java.util.Arrays.hashCode(data); }
        @Override public String toString() { return "CoverBlob[contentType=" + contentType + ", data=" + (data == null ? 0 : data.length) + "B]"; }
    }
    private record SanitizedCover(String contentType, byte[] data) {
        @Override public boolean equals(Object o) { return o instanceof SanitizedCover c && java.util.Objects.equals(contentType, c.contentType) && java.util.Arrays.equals(data, c.data); }
        @Override public int hashCode() { return 31 * java.util.Objects.hash(contentType) + java.util.Arrays.hashCode(data); }
        @Override public String toString() { return "SanitizedCover[contentType=" + contentType + ", data=" + (data == null ? 0 : data.length) + "B]"; }
    }
    private record ValidatedArticle(
        String category, String title, String summary, String content, String coverUrl,
        String photoCredit, boolean featured, ArticleStatus status, int displayOrder
    ) {}
}
