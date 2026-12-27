# UCCT-124 — Worker hàng đợi đối chiếu MST

QA05 — Phan Nguyên Khôi. Phạm vi T5, dữ liệu synthetic và stub cục bộ; không kết nối dịch vụ thực tế. Đặc tả: [SRS T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md), [T5 bàn giao](../handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md).

| Case | Dữ liệu / thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 124-1 | 6 job có snapshot riêng | Chỉ xử lý 5 job; đúng mã, tên, địa chỉ; job thứ 6 chưa finish |
| 124-2 | Hàng đợi rỗng | Không gọi provider |
| 124-3 | Provider ném lỗi | Không finish job; lease được phục hồi bởi store |

Test tự động: `Qa05TaxQueueWorkerTest`.

```powershell
.\mvnw.cmd -B "-Dtest=Qa05TaxQueueWorkerTest" -DfailIfNoTests=true test
```

Commit chứa UCCT-124 và marker SCOPED trên nhánh `test/basic-be-fe-20261219`. Jenkins lưu XML, gửi PASS hoặc assertion FAIL sang Jira; lỗi môi trường BLOCKED. Dev sửa rồi Jenkins retest. Jira Automation xử lý trạng thái dựa trên bằng chứng thực tế.

