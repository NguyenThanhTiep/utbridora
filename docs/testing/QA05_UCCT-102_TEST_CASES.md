# UCCT-102 — FR-TAX-02 — Provider MST

QA05 — Phan Nguyên Khôi. Phạm vi: [đặc tả bổ sung T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md). Dữ liệu fixture và stub cục bộ, JDK 21, Maven Wrapper.

| ID | Dữ liệu / thao tác | Kết quả mong đợi | Test tự động |
| --- | --- | --- | --- |
| 102-01 | Stub trả kết quả và token; tăng đồng hồ | Cache lookup/token hết hạn độc lập | cachesLookupAndTokenUntilTheirSeparateExpiry |
| 102-02 | Stub outage, HTTP 429, trả sai MST | Circuit hồi phục; lỗi không lộ response body | mapsOutage429CircuitRecoveryAndWrongTaxpayerWithoutLeakingBodies |
| 102-03 | Legacy success, thiếu credentials, read timeout, 401 | Không tự gán ACTIVE hoặc fallback mock; retry xác thực một lần | legacySuccessDoesNotInventActiveStatus; missingLiveCredentialsRemainUnavailableWithoutMockFallback; readTimeoutFailsOpenAndExpiredAuthorizationRetriesOnlyOnce |
| 102-04 | Các trạng thái tiếng Việt, mock rõ nguồn, mã không tìm thấy | Ánh xạ trạng thái đúng, mock có nhãn; không có ACTIVE cho sai checksum/chi nhánh | mapsVietnameseTaxStatusVariantsAccurately; MockTaxAuthorityAdapterTest; TaxVerificationConfigurationTest; Qa05TaxAdapterBoundaryTest |

```powershell
.\mvnw.cmd -B "-Dtest=LiveTaxAuthorityAdapterTest,MockTaxAuthorityAdapterTest,TaxVerificationConfigurationTest,Qa05TaxAdapterBoundaryTest" -DfailIfNoTests=true test
```

Commit trên `test/basic-be-fe-20261219` chứa mã UCCT-102 và marker SCOPED. Jenkins ghi báo cáo XML thực tế; PASS gửi Jira Automation, assertion FAIL gửi thông tin lỗi để tạo/cập nhật Bug, lỗi môi trường được đánh dấu BLOCKED. Dev sửa và push; Jenkins retest cùng phạm vi. QA xác nhận lỗi liên kết trước khi đóng Bug. Kết quả chạy chỉ được ghi nhận từ build thực tế.

