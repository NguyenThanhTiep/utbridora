package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.integration.TaxVerificationProperties;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView.LookupStatus.*;
import static vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView.Verdict.*;

@Service
public class TaxAssessmentEngine {
 private final TaxAuthorityLookupPort lookup;private final Clock clock;
 @org.springframework.beans.factory.annotation.Autowired public TaxAssessmentEngine(TaxAuthorityLookupPort lookup) {this(lookup,Clock.systemUTC());}
 public TaxAssessmentEngine(TaxAuthorityLookupPort lookup,Clock clock) {this.lookup=lookup;this.clock=clock;}
    public TaxAssessmentView assess(String raw, String name, String address) {
        if (raw == null || raw.length() > 64) throw failure(400, "SCHEMA_VALIDATION");
        var validation = TaxCodeValidator.validate(raw);
        LookupResult result = null;
        if (validation.validEnterprise()) {
            try { result = lookup.lookup(validation.normalizedTaxCode()); }
            catch (RuntimeException outage) { result = new Unavailable(validation.normalizedTaxCode(), "UPSTREAM_UNAVAILABLE", "unknown", clock.instant()); }
        }
        var status = result instanceof Found ? FOUND : result instanceof NotFound ? NOT_FOUND : result instanceof Unavailable ? UNAVAILABLE : SKIPPED;
        Found found = result instanceof Found value ? value : null;
        var nameMatch = found == null || name == null ? null : VietnameseBusinessTextNormalizer.companyName(name, found.officialName());
        var addressMatch = found == null || address == null ? null : VietnameseBusinessTextNormalizer.address(address, found.officialAddress());
        List<String> fields = new ArrayList<>(), reasons = new ArrayList<>();
        reasons.add(validation.message());
        if (nameMatch != null && !nameMatch.matches()) fields.add("registeredName");
        if (addressMatch != null && !addressMatch.matches()) fields.add("address");
        var verdict = UNVERIFIED_OFFLINE;
        if (Boolean.FALSE.equals(validation.checksumValid()) || found != null && (found.status() == TaxpayerStatus.SUSPENDED || found.status() == TaxpayerStatus.DISSOLVED)) {
            verdict = INACTIVE_OR_INVALID; reasons.add("MST không hợp lệ hoặc trạng thái thuế không hoạt động. Cần đối chiếu minh chứng trước khi quyết định.");
        } else if (found != null && found.status() == TaxpayerStatus.ACTIVE) {
            if (nameMatch == null || addressMatch == null) {
                verdict = UNVERIFIED_OFFLINE;
                reasons.add("Thiếu tên hoặc địa chỉ doanh nghiệp để đối chiếu tự động.");
            } else {
                verdict = fields.isEmpty() ? MATCHED_ACTIVE : INFO_MISMATCH;
                reasons.add(fields.isEmpty() ? "Thông tin tra cứu phù hợp; kết quả chỉ hỗ trợ, không thay thế quyết định của nhà trường." : "Tên hoặc địa chỉ khai báo khác dữ liệu tra cứu. Cần kiểm tra lại minh chứng.");
            }
        } else reasons.add("Chưa xác minh trực tuyến được. Vui lòng kiểm tra thủ công giấy phép/PDF đính kèm.");
        String provider = found != null ? found.provider() : result instanceof NotFound n ? n.provider() : result instanceof Unavailable u ? u.provider() : null;
        Instant checked = found != null ? found.checkedAt() : result instanceof NotFound n ? n.checkedAt() : result instanceof Unavailable u ? u.checkedAt() : clock.instant();
        if ("mock".equals(provider)) reasons.add("Đây là dữ liệu minh họa ngoại tuyến, không phải xác nhận từ cơ quan thuế.");
        return new TaxAssessmentView(raw, validation.normalizedTaxCode(), validation.codeKind(), validation.checksumValid(), status,
            found == null ? TaxpayerStatus.UNKNOWN : found.status(), found == null ? null : found.statusLabel(), found == null ? null : found.officialName(),
            found == null ? null : found.officialAddress(), found == null ? null : found.taxDepartment(), provider, checked, verdict,
            nameMatch, addressMatch, List.copyOf(fields), List.copyOf(reasons));
    }
 private static OperationFailure failure(int status,String code) {return new OperationFailure(status,code,"Không thể đối chiếu mã số thuế.",null);}
}
