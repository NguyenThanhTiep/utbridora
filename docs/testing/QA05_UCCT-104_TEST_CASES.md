# UCCT-104 — FR-FILE-01 — Chữ ký PDF và attestation

QA05 — Phan Nguyên Khôi. Phạm vi: [đặc tả bổ sung T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md). Dữ liệu fixture và stub cục bộ, JDK 21, Maven Wrapper.

| ID | Dữ liệu / thao tác | Kết quả mong đợi | Test tự động |
| --- | --- | --- | --- |
| 104-01 | PDF ký demo và mã số thuế đúng | Signature hợp lệ trong trust demo | validDemoSignatureCarriesTheDeclaredTaxCode |
| 104-02 | Sửa PDF sau ký; thay MST hoặc mã hồ sơ | Integrity/identity/binding bị từ chối tương ứng | anyChangeAfterSigningBreaksIntegrity; signatureOfAnotherCompanyDoesNotMatchTheDeclaredTaxCode; attestationOfAnotherVerificationIsRejected |
| 104-03 | Issuer không tin cậy; PDF chỉ attestation chưa ký | Không xác nhận chữ ký hợp lệ | untrustedIssuerIsRejected; unsignedAttestationIsNotASignatureButCarriesItsCode |
| 104-04 | Cùng hồ sơ khác purpose; cùng purpose khác hồ sơ; đo check | Code tách biệt và ổn định; metric đúng purpose/result | SignatureAttestationServiceTest; Qa05AttestationBoundaryTest |

```powershell
.\mvnw.cmd -B "-Dtest=PdfSignatureInspectorTest,SignatureAttestationServiceTest,Qa05AttestationBoundaryTest" -DfailIfNoTests=true test
```

Commit trên `test/basic-be-fe-20261219` chứa mã UCCT-104 và marker SCOPED. Jenkins ghi báo cáo XML thực tế; PASS gửi Jira Automation, assertion FAIL gửi thông tin lỗi để tạo/cập nhật Bug, lỗi môi trường được đánh dấu BLOCKED. Dev sửa và push; Jenkins retest cùng phạm vi. QA xác nhận lỗi liên kết trước khi đóng Bug. Kết quả chạy chỉ được ghi nhận từ build thực tế.

