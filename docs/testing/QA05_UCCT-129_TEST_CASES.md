# UCCT-129 — Guard truy cập share hồ sơ theo đề xuất

QA05 — Phan Nguyên Khôi. Phạm vi T5, dữ liệu synthetic và stub cục bộ; không kết nối dịch vụ thực tế. Đặc tả: [SRS T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md), [T5 bàn giao](../handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md).

| Case | Dữ liệu / thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 129-1 | Thiếu share hoặc thiếu quyền | Không truy vấn dữ liệu riêng |
| 129-2 | Sai student/school/term/recipient/item hoặc hết hạn/revoked | Không gọi consent owner |
| 129-3 | Whitelist không giao nhau | Không gọi consent owner |

Test tự động: `Qa05ProposalShareAccessTest`.

```powershell
.\mvnw.cmd -B "-Dtest=Qa05ProposalShareAccessTest" -DfailIfNoTests=true test
```

Commit chứa UCCT-129 và marker SCOPED trên nhánh `test/basic-be-fe-20261219`. Jenkins lưu XML, gửi PASS hoặc assertion FAIL sang Jira; lỗi môi trường BLOCKED. Dev sửa rồi Jenkins retest. Jira Automation xử lý trạng thái dựa trên bằng chứng thực tế.

