# UCCT-103 — FR-TAX-04 — Đối chiếu MST

QA05 — Phan Nguyên Khôi. Phạm vi: [đặc tả bổ sung T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md). Dữ liệu fixture và stub cục bộ, JDK 21, Maven Wrapper.

| ID | Dữ liệu / thao tác | Kết quả mong đợi | Test tự động |
| --- | --- | --- | --- |
| 103-01 | So sánh bốn verdict và tên/địa chỉ độc lập | Từng bằng chứng và kết quả đối chiếu đúng | allFourVerdictsWithIndependentNameAndAddressComparison |
| 103-02 | Mã synthetic, định danh cá nhân, draft riêng, quyền sai | Không gọi upstream trước khi đảm bảo điều kiện | syntheticAndPersonalCodesNeverCallUpstream; authorizationAndPrivateDraftsAreCheckedBeforeLookup |
| 103-03 | Nhà trường dùng snapshot; thu hồi quyền hoặc thay phiên bản trong lookup | Không dùng snapshot mới sai hoặc trả kết quả đã mất quyền | schoolUsesSubmittedSnapshotAndRejectsRevokedAccessAfterLookup; schoolRejectsARecordChangedDuringExternalLookup |
| 103-04 | Đạt rate limit, chờ hết cửa sổ; thay quyền giữa lookup | Rate limit hết hạn đúng và kết quả bị loại khi quyền thay đổi | staleSecurityVersionAndRateLimit; rateLimitWindowExpiresAndRevocationDuringLookupDiscardsResult |
| 103-05 | Tên có dấu/viết tắt; khác số nhà, phường | Chỉ chuẩn hóa tương đương; khác số không đạt ngưỡng | VietnameseBusinessTextNormalizerTest; Qa05TaxAssessmentBoundaryTest |

```powershell
.\mvnw.cmd -B "-Dtest=TaxVerificationAssessmentServiceTest,VietnameseBusinessTextNormalizerTest,Qa05TaxAssessmentBoundaryTest" -DfailIfNoTests=true test
```

Commit trên `test/basic-be-fe-20261219` chứa mã UCCT-103 và marker SCOPED. Jenkins ghi báo cáo XML thực tế; PASS gửi Jira Automation, assertion FAIL gửi thông tin lỗi để tạo/cập nhật Bug, lỗi môi trường được đánh dấu BLOCKED. Dev sửa và push; Jenkins retest cùng phạm vi. QA xác nhận lỗi liên kết trước khi đóng Bug. Kết quả chạy chỉ được ghi nhận từ build thực tế.

