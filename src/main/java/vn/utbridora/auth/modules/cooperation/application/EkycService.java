package vn.utbridora.auth.modules.cooperation.application;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import vn.utbridora.auth.modules.cooperation.api.EkycView;
import vn.utbridora.auth.modules.cooperation.api.EkycView.Check;
import vn.utbridora.auth.modules.cooperation.integration.CitizenCardQr;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/**
 * eKYC DEMO of the person who submits an enterprise verification, beside the digital signature that proves the company's
 * consent. The backend reads the card QR itself; liveness and the face comparison are measured in the browser and only
 * reported here, so the result is a demonstration and never approves a verification.
 */
@Service
public class EkycService {
    /**
     * What the browser measured. turned: both a left and a right head turn; nodded: both looking up and down.
     * faceDistance: face-api.js euclidean distance between the card portrait and the live face, smaller is closer.
     */
    public record Submission(boolean consent, boolean blinked, boolean turned, boolean nodded, boolean cardFaceFound, Double faceDistance) {}
    /** One uploaded card photo as the controller read it. */
    public record Image(byte[] bytes, String contentType) {}
    /**
     * The quick check of a card photo, shown at once so a photo the QR cannot be read from is retaken; card holds every
     * field the QR carries, for the person who photographed it to check, and nothing of it is stored.
     */
    public record CardCheck(boolean readable, String cardLast4, boolean numberConsistent, boolean nameMatches, CardFields card) {}
    /** The QR fields; dates as ISO yyyy-MM-dd, null where the QR leaves them out. */
    public record CardFields(String number, String oldNumber, String fullName, String birthDate, String gender, String address, String issuedOn) {}
    record Stored(int submissionNo, boolean cardRead, boolean backSideOk, boolean numberConsistent, boolean nameMatches, boolean livenessPassed,
                  boolean cardFaceFound, Double faceDistance, String fullName, String cardLast4, LocalDate birthDate, Instant checkedAt) {}
    /**
     * Stricter than face-api.js FaceMatcher's default 0.6: against the small portrait printed on a card that let another
     * person's face pass (0.56 in a local test), while the card holder came out at 0.42.
     */
    static final double FACE_DISTANCE_LIMIT = 0.5;
    private static final int MAX_BYTES = 4 * 1024 * 1024;
    private static final Set<String> IMAGE_TYPES = Set.of("image/jpeg", "image/png");
    private static final String DEMO_NOTE = "Chế độ DEMO: mã QR trên CCCD không có chữ ký điện tử, còn phần kiểm người thật và so khuôn mặt chạy "
        + "trên trình duyệt, nên kết quả chỉ để trình diễn.";
    private final VerificationService verifications;
    private final JdbcTemplate jdbc;
    private final boolean enabled;
    private final Clock clock;

    @Autowired
    public EkycService(VerificationService verifications, JdbcTemplate jdbc, @Value("${app.cooperation.ekyc.enabled:true}") boolean enabled) {
        this(verifications, jdbc, enabled, Clock.systemUTC());
    }
    EkycService(VerificationService verifications, JdbcTemplate jdbc, boolean enabled, Clock clock) {
        this.verifications = verifications; this.jdbc = jdbc; this.enabled = enabled; this.clock = clock;
    }

    /** Both card images stay in memory only while being read; nothing of them but the outcome is stored. */
    public EkycView submit(Authentication auth, String organization, String id, Image front, Image back, Submission submission) {
        if (!enabled) throw failure(404, "RESOURCE_NOT_FOUND");
        var record = verifications.detail(auth, organization, id, false);
        if (!submission.consent()) throw failure(400, "EKYC_CONSENT_REQUIRED");
        if (!acceptable(front) || back != null && !acceptable(back)) throw failure(400, "EKYC_CARD_IMAGE_INVALID");
        Double distance = submission.faceDistance();
        if (distance != null && !(distance >= 0 && distance <= 2)) throw failure(400, "SCHEMA_VALIDATION");
        // The QR is on the front of the chip card; the back photo is tried too in case the sides were swapped.
        String qr = CitizenCardQr.read(front.bytes());
        if (qr == null && back != null) qr = CitizenCardQr.read(back.bytes());
        boolean backSide = back != null && !Arrays.equals(back.bytes(), front.bytes()) && CitizenCardQr.isImage(back.bytes());
        var stored = evaluate(CitizenCardQr.parse(qr), backSide, record.data().contactName(), record.submissionNo(), submission, clock.instant());
        jdbc.update("""
            INSERT INTO verification_ekyc_checks (verification_id, submission_no, card_read, back_side_ok, number_consistent, name_matches,
              liveness_passed, card_face_found, face_distance, full_name, card_last4, birth_date, checked_by, checked_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE submission_no=VALUES(submission_no), card_read=VALUES(card_read), back_side_ok=VALUES(back_side_ok),
              number_consistent=VALUES(number_consistent),
              name_matches=VALUES(name_matches), liveness_passed=VALUES(liveness_passed), card_face_found=VALUES(card_face_found),
              face_distance=VALUES(face_distance), full_name=VALUES(full_name), card_last4=VALUES(card_last4), birth_date=VALUES(birth_date),
              checked_by=VALUES(checked_by), checked_at=VALUES(checked_at)
            """, record.verificationId(), stored.submissionNo(), stored.cardRead(), stored.backSideOk(), stored.numberConsistent(), stored.nameMatches(),
            stored.livenessPassed(), stored.cardFaceFound(), stored.faceDistance(), stored.fullName(), stored.cardLast4(), stored.birthDate(),
            ((AppPrincipal) auth.getPrincipal()).userId(), Timestamp.from(stored.checkedAt()));
        return view(record.verificationId(), stored);
    }

    /** Reads only the QR of a front photo right after it is taken; the image stays in memory while read and nothing is saved. */
    public CardCheck checkCard(Authentication auth, String organization, String id, Image front, boolean consent) {
        if (!enabled) throw failure(404, "RESOURCE_NOT_FOUND");
        var record = verifications.detail(auth, organization, id, false);
        if (!consent) throw failure(400, "EKYC_CONSENT_REQUIRED");
        if (!acceptable(front)) throw failure(400, "EKYC_CARD_IMAGE_INVALID");
        return cardCheck(CitizenCardQr.parse(CitizenCardQr.read(front.bytes())), record.data().contactName());
    }
    static CardCheck cardCheck(CitizenCardQr.Card card, String contactName) {
        if (card == null) return new CardCheck(false, null, false, false, null);
        var fields = new CardFields(card.number(), card.oldNumber(), card.name(), card.birthDate().toString(), card.gender(), card.address(),
            card.issuedOn() == null ? null : card.issuedOn().toString());
        return new CardCheck(true, card.number().substring(8), CitizenCardQr.numberMatches(card), CitizenCardQr.sameName(card.name(), contactName), fields);
    }

    private static boolean acceptable(Image image) {
        return image != null && image.bytes() != null && image.bytes().length > 0 && image.bytes().length <= MAX_BYTES && image.contentType() != null
            && IMAGE_TYPES.contains(image.contentType().toLowerCase(Locale.ROOT));
    }

    public EkycView view(Authentication auth, String organization, String id, boolean schoolSide) {
        var record = verifications.detail(auth, organization, id, schoolSide);
        if (!enabled) return new EkycView(record.verificationId(), record.submissionNo(), "DEMO", "DISABLED", null, null, null, null, List.of(), List.of(), null);
        var stored = jdbc.query("""
                SELECT submission_no, card_read, back_side_ok, number_consistent, name_matches, liveness_passed, card_face_found, face_distance,
                  full_name, card_last4, birth_date, checked_at FROM verification_ekyc_checks WHERE verification_id=?
                """, (r, n) -> new Stored(r.getInt(1), r.getBoolean(2), r.getBoolean(3), r.getBoolean(4), r.getBoolean(5), r.getBoolean(6),
                r.getBoolean(7), r.getBigDecimal(8) == null ? null : r.getBigDecimal(8).doubleValue(), r.getString(9), r.getString(10),
                r.getObject(11, LocalDate.class), r.getTimestamp(12).toInstant()), record.verificationId())
            .stream().findFirst().orElse(null);
        if (stored == null) return new EkycView(record.verificationId(), record.submissionNo(), "DEMO", "NOT_PROVIDED", null, null, null, null,
            List.of(), List.of("Người nộp hồ sơ chưa xác minh eKYC."), null);
        return view(record.verificationId(), stored);
    }

    static Stored evaluate(CitizenCardQr.Card card, boolean backSide, String contactName, int submissionNo, Submission submission, Instant now) {
        boolean read = card != null;
        return new Stored(submissionNo, read, backSide, read && CitizenCardQr.numberMatches(card), read && CitizenCardQr.sameName(card.name(), contactName),
            submission.blinked() && submission.turned() && submission.nodded(), submission.cardFaceFound(), submission.cardFaceFound() ? submission.faceDistance() : null,
            read ? card.name() : null, read ? card.number().substring(8) : null, read ? card.birthDate() : null, now);
    }

    static EkycView view(String verificationId, Stored s) {
        boolean faceMatches = s.cardFaceFound() && s.faceDistance() != null && s.faceDistance() <= FACE_DISTANCE_LIMIT;
        Integer similarity = s.faceDistance() == null ? null : (int) Math.round(Math.max(0, 1 - s.faceDistance()) * 100);
        String unread = "Chưa kiểm được vì không đọc được mã QR";
        List<Check> checks = List.of(
            outcome("CARD_READ", s.cardRead(), "Đọc được mã QR trên CCCD", "Không đọc được mã QR trên ảnh CCCD"),
            outcome("BACK_SIDE", s.backSideOk(), "Có ảnh mặt sau CCCD", "Thiếu ảnh mặt sau CCCD hoặc trùng ảnh mặt trước"),
            s.cardRead() ? outcome("CARD_NUMBER", s.numberConsistent(), "Số CCCD khớp với năm sinh và giới tính trên thẻ",
                "Số CCCD không khớp với năm sinh hoặc giới tính trên thẻ") : new Check("CARD_NUMBER", "UNKNOWN", false, unread),
            s.cardRead() ? outcome("NAME_MATCH", s.nameMatches(), "Họ tên trên CCCD trùng người liên hệ của hồ sơ",
                "Họ tên trên CCCD khác người liên hệ của hồ sơ") : new Check("NAME_MATCH", "UNKNOWN", false, unread),
            outcome("LIVENESS", s.livenessPassed(), "Người thật đứng trước camera (đã nhắm mắt, quay trái, quay phải, ngước lên, cúi xuống)",
                "Chưa xác nhận được người thật trước camera"),
            outcome("FACE_MATCH", faceMatches, "Khuôn mặt trước camera giống ảnh trên CCCD", !s.cardFaceFound() ? "Không tìm thấy khuôn mặt trên ảnh CCCD"
                : s.faceDistance() == null ? "Chưa chụp được khuôn mặt trước camera" : "Khuôn mặt trước camera khác ảnh trên CCCD"));
        List<String> reasons = new ArrayList<>();
        if (!s.cardRead()) reasons.add("Ảnh CCCD không đọc được mã QR. Chụp lại mặt trước thẻ thật rõ, đủ sáng, thẻ chiếm gần hết khung hình.");
        if (!s.backSideOk()) reasons.add("Thiếu ảnh mặt sau CCCD, hoặc ảnh mặt sau trùng ảnh mặt trước.");
        if (s.cardRead() && !s.numberConsistent()) reasons.add("Số CCCD không khớp với năm sinh hoặc giới tính in trong mã QR, có thể mã QR đã bị sửa.");
        if (s.cardRead() && !s.nameMatches()) reasons.add("Họ tên trên CCCD là " + s.fullName() + ", khác người liên hệ đã khai trong hồ sơ.");
        if (!s.livenessPassed()) reasons.add("Chưa làm đủ các động tác trước camera: nhắm mắt, quay trái, quay phải, ngước lên, cúi xuống.");
        if (!s.cardFaceFound()) reasons.add("Không tìm thấy khuôn mặt trên ảnh CCCD.");
        else if (s.faceDistance() == null) reasons.add("Chưa chụp được khuôn mặt nhìn thẳng trước camera.");
        else if (!faceMatches) reasons.add("Điểm giống khuôn mặt là " + similarity + "/100, thấp hơn mức đạt "
            + Math.round((1 - FACE_DISTANCE_LIMIT) * 100) + ".");
        reasons.add(DEMO_NOTE);
        boolean verified = checks.stream().allMatch(Check::passed);
        return new EkycView(verificationId, s.submissionNo(), "DEMO", verified ? "VERIFIED" : "FAILED", s.fullName(), s.cardLast4(),
            s.birthDate() == null ? null : s.birthDate().toString(),
            similarity, checks, List.copyOf(reasons), s.checkedAt());
    }

    private static Check outcome(String key, boolean passed, String whenPassed, String whenFailed) {
        return new Check(key, passed ? "PASS" : "FAIL", passed, passed ? whenPassed : whenFailed);
    }
}
