# UCCT-126 — Chính sách minh chứng hồ sơ xác minh

QA05 — Phan Nguyên Khôi. Phạm vi T5, dữ liệu synthetic và stub cục bộ; không kết nối dịch vụ thực tế. Đặc tả: [SRS T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md), [T5 bàn giao](../handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md).

| Case | Dữ liệu / thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 126-1 | Sai purpose hoặc không có hồ sơ | Deny |
| 126-2 | Org ngoài hồ sơ | Deny upload trước kiểm quyền |
| 126-3 | DRAFT/NEEDS_CHANGES đúng quyền | Grant phiên bản đúng |
| 126-4 | SUBMITTED | Upload conflict; tải xuống vẫn theo quyền |

Test tự động: `Qa05VerificationFilePolicyTest`.

```powershell
.\mvnw.cmd -B "-Dtest=Qa05VerificationFilePolicyTest" -DfailIfNoTests=true test
```

Commit chứa UCCT-126 và marker SCOPED trên nhánh `test/basic-be-fe-20261219`. Jenkins lưu XML, gửi PASS hoặc assertion FAIL sang Jira; lỗi môi trường BLOCKED. Dev sửa rồi Jenkins retest. Jira Automation xử lý trạng thái dựa trên bằng chứng thực tế.

