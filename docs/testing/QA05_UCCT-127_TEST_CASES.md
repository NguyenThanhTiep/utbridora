# UCCT-127 — Contract metadata và giới hạn minh chứng FE

QA05 — Phan Nguyên Khôi. Phạm vi T5, dữ liệu synthetic và stub cục bộ; không kết nối dịch vụ thực tế. Đặc tả: [SRS T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md), [T5 bàn giao](../handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md).

| Case | Dữ liệu / thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 127-1 | Metadata đúng hồ sơ/purpose | Giữ PENDING/CLEAN/REJECTED |
| 127-2 | Sai hồ sơ, resource type, purpose, ID, deletedAt, scan state | Từ chối |
| 127-3 | PDF/PNG/JPEG 10 MiB | Hợp lệ |
| 127-4 | Rỗng, quá một byte, sai MIME | Báo lỗi |

Test tự động: `tests/unit/qa05-verification-files.spec.ts`.

```powershell
cd web-demo
npx.cmd --no-install playwright test --config=playwright.unit.config.ts tests/unit/qa05-verification-files.spec.ts
```

Commit chứa UCCT-127 và marker SCOPED trên nhánh `test/basic-be-fe-20261219`. Jenkins lưu XML, gửi PASS hoặc assertion FAIL sang Jira; lỗi môi trường BLOCKED. Dev sửa rồi Jenkins retest. Jira Automation xử lý trạng thái dựa trên bằng chứng thực tế.

