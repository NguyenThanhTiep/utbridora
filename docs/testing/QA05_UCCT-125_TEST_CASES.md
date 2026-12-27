# UCCT-125 — Backoff và lease token đối chiếu MST

QA05 — Phan Nguyên Khôi. Phạm vi T5, dữ liệu synthetic và stub cục bộ; không kết nối dịch vụ thực tế. Đặc tả: [SRS T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md), [T5 bàn giao](../handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md).

| Case | Dữ liệu / thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 125-1 | UNAVAILABLE lần 1,2,3 | PENDING với 30/120/600 giây |
| 125-2 | UNAVAILABLE lần 4 | FAILED và completed_at |
| 125-3 | FOUND | COMPLETED; WHERE ràng buộc trạng thái PROCESSING và lease hiện hành |

Test tự động: `Qa05TaxLeaseResultTest`.

```powershell
.\mvnw.cmd -B "-Dtest=Qa05TaxLeaseResultTest" -DfailIfNoTests=true test
```

Commit chứa UCCT-125 và marker SCOPED trên nhánh `test/basic-be-fe-20261219`. Jenkins lưu XML, gửi PASS hoặc assertion FAIL sang Jira; lỗi môi trường BLOCKED. Dev sửa rồi Jenkins retest. Jira Automation xử lý trạng thái dựa trên bằng chứng thực tế.

