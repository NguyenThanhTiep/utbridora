# UCCT-101 — FR-TAX-01 — Checksum MST FE/BE

QA05 — Phan Nguyên Khôi. Phạm vi: [đặc tả bổ sung T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md). Dữ liệu fixture và stub cục bộ, JDK 21, Maven Wrapper, Node.js và Playwright.

| ID | Dữ liệu / thao tác | Kết quả mong đợi | Test tự động |
| --- | --- | --- | --- |
| 101-01 | MST 10 số và chi nhánh 001/999 | Checksum đúng; 000 bị từ chối | realEnterpriseCodesAndBranches |
| 101-02 | Checksum sai, định danh 12 số, ký tự ngoài ASCII, null | Không được xác nhận MST doanh nghiệp; định danh có checksum null | invalidChecksumRemainderZeroAndPersonalIdentifiers |
| 101-03 | Khoảng trắng Unicode, dấu nối Unicode, chi nhánh 999; MST sai và hậu tố bốn số | Chuẩn hóa idempotent; không tự sửa checksum; sai hậu tố bị từ chối | Qa05TaxCodeBoundaryTest |
| 101-04 | Chạy các mẫu hợp lệ, sai checksum, remainder 0 và định danh trên FE | FE phân loại tương ứng BE | tax-code.spec.ts |

```powershell
.\mvnw.cmd -B "-Dtest=TaxCodeValidatorTest,Qa05TaxCodeBoundaryTest" -DfailIfNoTests=true test
cd web-demo
npx.cmd --no-install playwright test --config=playwright.unit.config.ts tests/unit/tax-code.spec.ts
```

Commit trên `test/basic-be-fe-20261219` chứa mã UCCT-101 và marker SCOPED. Jenkins ghi báo cáo XML thực tế; PASS gửi Jira Automation, assertion FAIL gửi thông tin lỗi để tạo/cập nhật Bug, lỗi môi trường được đánh dấu BLOCKED. Dev sửa và push; Jenkins retest cùng phạm vi. QA xác nhận lỗi liên kết trước khi đóng Bug. Kết quả chạy chỉ được ghi nhận từ build thực tế.

