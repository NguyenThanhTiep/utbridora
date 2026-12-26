package vn.utbridora.auth.modules.cooperation.application;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import vn.utbridora.auth.files.FileStorage;
import vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationView;
import vn.utbridora.auth.modules.cooperation.api.SignatureCheckView;
import vn.utbridora.auth.modules.cooperation.api.SignatureCheckView.Check;
import vn.utbridora.auth.modules.cooperation.domain.TaxCodeValidator;
import vn.utbridora.auth.modules.cooperation.integration.*;
import vn.utbridora.auth.modules.cooperation.integration.AttestationPdf.Purpose;
import vn.utbridora.auth.modules.cooperation.integration.PdfSignatureInspector.Inspection;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/**
 * Optional second layer of enterprise verification: the enterprise signs a per-verification attestation with its own digital
 * certificate. Results support the school's decision; they never approve a verification by themselves.
 */
@Service
public class SignatureAttestationService {
    public record PdfFile(String fileName, byte[] content) {
        @Override public boolean equals(Object o) { return o instanceof PdfFile p && java.util.Objects.equals(fileName, p.fileName) && java.util.Arrays.equals(content, p.content); }
        @Override public int hashCode() { return 31 * java.util.Objects.hash(fileName) + java.util.Arrays.hashCode(content); }
        @Override public String toString() { return "PdfFile[fileName=" + fileName + ", content=" + (content == null ? 0 : content.length) + "B]"; }
    }
    private record StoredFile(String id, String name, String key, long size, String sha256) {}
    private record Candidate(StoredFile file, Inspection inspection) {}
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final String DEMO_SECRET = "utbridora-demo-attestation-secret-not-for-production";
    private static final int MAX_FILES = 20, MAX_BYTES = 10 * 1024 * 1024;
    private final VerificationService verifications;
    private final JdbcTemplate jdbc;
    private final FileStorage storage;
    private final SignatureVerificationProperties config;
    private final SignatureVerificationConfiguration.SignatureTrust trust;
    private final byte[] secret;
    private final Clock clock;
    private io.micrometer.core.instrument.MeterRegistry meters = io.micrometer.core.instrument.Metrics.globalRegistry;

    @org.springframework.beans.factory.annotation.Autowired
    public SignatureAttestationService(VerificationService verifications, JdbcTemplate jdbc, FileStorage storage,
        SignatureVerificationProperties config, SignatureVerificationConfiguration.SignatureTrust trust) {
        this(verifications, jdbc, storage, config, trust, Clock.systemUTC());
    }
    SignatureAttestationService(VerificationService verifications, JdbcTemplate jdbc, FileStorage storage,
        SignatureVerificationProperties config, SignatureVerificationConfiguration.SignatureTrust trust, Clock clock) {
        this.verifications = verifications; this.jdbc = jdbc; this.storage = storage; this.config = config; this.trust = trust; this.clock = clock;
        if (!config.attestationSecret().isBlank()) secret = config.attestationSecret().getBytes(StandardCharsets.UTF_8);
        else if (config.mock()) secret = DEMO_SECRET.getBytes(StandardCharsets.UTF_8);
        else { secret = new byte[32]; new SecureRandom().nextBytes(secret); }
    }
    /** Counts check results for the admin dashboard; absent in unit tests, which keep the no-op global registry. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void meters(io.micrometer.core.instrument.MeterRegistry meters) { this.meters = meters; }

    public PdfFile attestation(Authentication auth, String organization, String id) {
        return blank(Purpose.SCHOOL_VERIFICATION, fields(verifications.detail(auth, organization, id, false)));
    }

    /** MOCK only: signs the attestation with a DEMO certificate carrying the declared tax code, so demos work without a USB token. */
    public PdfFile demoSigned(Authentication auth, String organization, String id) {
        if (!config.mock() || trust.demo() == null) throw failure(404, "RESOURCE_NOT_FOUND");
        return demoSigned(Purpose.SCHOOL_VERIFICATION, fields(verifications.detail(auth, organization, id, false)));
    }

    public SignatureCheckView check(Authentication auth, String organization, String id, boolean schoolSide) {
        var view = verifications.detail(auth, organization, id, schoolSide);
        return checkEvidence(Purpose.SCHOOL_VERIFICATION, view.verificationId(), view.submissionNo(), view.data().evidenceFileIds(),
            view.data().registrationCode(), !schoolSide);
    }

    /** Blank attestation for a record whose reader the caller has already authorised. */
    public PdfFile blank(Purpose purpose, AttestationPdf.Fields fields) {
        if (!config.enabled()) throw failure(404, "RESOURCE_NOT_FOUND");
        return new PdfFile("phieu-xac-nhan-" + fields.code() + ".pdf", AttestationPdf.render(fields, null, purpose));
    }

    /** MOCK only, for a record whose reader the caller has already authorised. */
    public PdfFile demoSigned(Purpose purpose, AttestationPdf.Fields fields) {
        if (!config.mock() || trust.demo() == null) throw failure(404, "RESOURCE_NOT_FOUND");
        Instant now = clock.instant();
        byte[] signed = trust.demo().signPdf(AttestationPdf.render(fields, new AttestationPdf.DemoStamp(now, fields.enterpriseName(), fields.taxCode()), purpose),
            fields.enterpriseName(), fields.taxCode(), now);
        return new PdfFile("phieu-xac-nhan-" + fields.code() + "-DA-KY-THU-DEMO.pdf", signed);
    }

    /**
     * Checks the clean PDF evidence bound to a record whose reader the caller has already authorised. Reviewers get no code
     * (showCode=false) so they cannot hand it to someone else.
     */
    public SignatureCheckView checkEvidence(Purpose purpose, String recordId, int submissionNo, List<String> evidenceFileIds,
                                            String declaredTaxCode, boolean showCode) {
        var view = inspect(purpose, recordId, submissionNo, evidenceFileIds, declaredTaxCode, showCode);
        meters.counter("utbridora.signature.checks", "purpose", purpose.name(), "result", view.status()).increment();
        return view;
    }

    private SignatureCheckView inspect(Purpose purpose, String recordId, int submissionNo, List<String> evidenceFileIds,
                                       String declaredTaxCode, boolean showCode) {
        String code = code(purpose, recordId), shownCode = showCode ? code : null, mode = config.mock() ? "MOCK" : "LIVE";
        Instant now = clock.instant();
        if (!config.enabled()) return empty(recordId, submissionNo, "OFF", "DISABLED", shownCode, List.of("Chức năng kiểm chữ ký số đang tắt."), now);
        Candidate best = null;
        for (String fileId : evidenceFileIds.stream().limit(MAX_FILES).toList()) {
            var file = jdbc.query("SELECT f.id,f.original_name,f.storage_key,f.size_bytes,f.sha256 FROM files f JOIN file_bindings b ON b.file_id=f.id "
                    + "WHERE f.id=? AND f.deleted_at IS NULL AND f.scan_status='CLEAN' AND f.content_type='application/pdf' AND f.size_bytes BETWEEN 1 AND ? "
                    + "AND b.binding_kind=? AND b.purpose='VERIFICATION' AND b.resource_id=?",
                (r, n) -> new StoredFile(r.getString(1), r.getString(2), r.getString(3), r.getLong(4), r.getString(5)), fileId, MAX_BYTES, binding(purpose), recordId)
                .stream().findFirst().orElse(null);
            if (file == null) continue;
            var inspection = PdfSignatureInspector.inspect(read(file), trust.anchors(), code, declaredTaxCode, now);
            if (!inspection.signed()) continue;
            if (best == null || inspection.valid() || score(inspection) > score(best.inspection())) best = new Candidate(file, inspection);
            if (inspection.valid()) break;
        }
        if (best == null) return empty(recordId, submissionNo, mode, "NOT_PROVIDED", shownCode,
            List.of("Chưa có tệp PDF ký số nào trong minh chứng của hồ sơ. Mức tin cậy dựa trên MST và minh chứng."), now);
        var i = best.inspection();
        List<Check> checks = List.of(
            new Check("INTEGRITY", i.intact(), "Phiếu không bị sửa sau khi ký"),
            new Check("TRUSTED_ISSUER", i.trusted(), config.mock() ? "Chứng thư do đơn vị cấp được tin cậy phát hành (chế độ DEMO)" : "Chứng thư do tổ chức chứng thực được tin cậy phát hành"),
            new Check("CERTIFICATE_VALIDITY", i.validAtSigning(), "Chứng thư còn hiệu lực tại thời điểm ký"),
            new Check("TAX_CODE", i.taxCodeMatches(), "MST trong chứng thư trùng MST đã khai"),
            new Check("ATTESTATION_CODE", i.codePresent(), "Phiếu có đúng mã xác nhận của hồ sơ này"));
        List<String> reasons = new ArrayList<>();
        if (!i.intact()) reasons.add("Nội dung tệp đã bị thay đổi sau khi ký, hoặc chữ ký không đọc được.");
        if (!i.trusted()) reasons.add("Chứng thư không nối được tới đơn vị cấp được tin cậy.");
        if (!i.validAtSigning()) reasons.add("Chứng thư đã hết hạn hoặc chưa có hiệu lực tại thời điểm ký.");
        if (!i.taxCodeMatches()) reasons.add(i.certificateTaxCode() == null ? "Không đọc được MST trong chứng thư."
            : "MST trong chứng thư là " + i.certificateTaxCode() + ", khác MST đã khai.");
        if (!i.codePresent()) reasons.add("Tệp đã ký không phải phiếu xác nhận của hồ sơ này.");
        if (config.mock()) reasons.add("Chế độ thử nghiệm: chỉ chứng thư của đơn vị cấp DEMO được tin cậy, không có giá trị pháp lý.");
        reasons.add("Phiên bản này chưa kiểm tra thu hồi chứng thư (OCSP/CRL).");
        return new SignatureCheckView(recordId, submissionNo, mode, i.valid() ? "VALID" : "INVALID", shownCode,
            best.file().id(), best.file().name(), i.signerName(), i.certificateTaxCode(), i.issuerName(), i.serialNumber(),
            i.notBefore(), i.notAfter(), i.signedAt(), false, checks, List.copyOf(reasons), now);
    }

    /**
     * Deterministic per record, so a signed attestation cannot be reused for another record. Each purpose has its own
     * domain: a school-verification code never matches an organization registration with the same id.
     */
    public String code(Purpose purpose, String recordId) {
        String domain = purpose == Purpose.SCHOOL_VERIFICATION ? "UTB-ATTESTATION|v1|" : "UTB-ORG-ATTESTATION|v1|";
        try {
            var mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            byte[] digest = mac.doFinal((domain + recordId).getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder("UTB-");
            for (int k = 0; k < 8; k++) { if (k == 4) out.append('-'); out.append(CODE_ALPHABET.charAt((digest[k] & 0xff) % CODE_ALPHABET.length())); }
            return out.toString();
        } catch (GeneralSecurityException unavailable) { throw new IllegalStateException("HMAC unavailable", unavailable); }
    }
    public Instant now() { return clock.instant(); }
    private static String binding(Purpose purpose) {
        return purpose == Purpose.SCHOOL_VERIFICATION ? "ENTERPRISE_VERIFICATION" : "ORGANIZATION_APPLICATION";
    }
    private AttestationPdf.Fields fields(VerificationView view) {
        String school = jdbc.queryForList("SELECT name FROM organizations WHERE id=?", String.class, view.schoolOrgId()).stream().findFirst().orElse(view.schoolOrgId());
        var data = view.data();
        return new AttestationPdf.Fields(code(Purpose.SCHOOL_VERIFICATION, view.verificationId()), data.registeredName(),
            TaxCodeValidator.normalize(data.registrationCode()), school, view.verificationId(), data.contactName(), data.contactEmail(), clock.instant());
    }
    private byte[] read(StoredFile file) {
        try (var channel = storage.open(file.key(), file.size(), file.sha256())) {
            var buffer = ByteBuffer.allocate((int) Math.min(file.size(), MAX_BYTES));
            while (buffer.hasRemaining() && channel.read(buffer) >= 0) { /* read fully */ }
            return Arrays.copyOf(buffer.array(), buffer.position());
        } catch (IOException unavailable) { throw failure(503, "FILE_STORAGE_UNAVAILABLE"); }
    }
    private static int score(Inspection i) {
        return (i.intact() ? 1 : 0) + (i.trusted() ? 1 : 0) + (i.validAtSigning() ? 1 : 0) + (i.taxCodeMatches() ? 1 : 0) + (i.codePresent() ? 1 : 0);
    }
    private static SignatureCheckView empty(String recordId, int submissionNo, String mode, String status, String code, List<String> reasons, Instant now) {
        return new SignatureCheckView(recordId, submissionNo, mode, status, code, null, null, null, null, null, null,
            null, null, null, false, List.of(), reasons, now);
    }
}
