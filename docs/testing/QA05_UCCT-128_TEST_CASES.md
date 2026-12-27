# UCCT-128 — Worker hết hạn giữ chỗ đề xuất

QA05 — Phan Nguyên Khôi. Phạm vi T5, dữ liệu synthetic và stub cục bộ; không kết nối dịch vụ thực tế. Đặc tả: [SRS T5](../srs/SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md), [T5 bàn giao](../handoffs/T5_TUAN3_BAN_GIAO_TUAN4.md).

| Case | Dữ liệu / thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 128-1 | Không có reservation | Không gọi service; query chỉ chọn hết hạn, chưa Placement, 5 trạng thái và limit 50 |
| 128-2 | Ba hợp tác; cái thứ hai lỗi | Hợp tác thứ ba tiếp tục |

Test tự động: `Qa05ProposalExpirationWorkerTest`.

```powershell
.\mvnw.cmd -B "-Dtest=Qa05ProposalExpirationWorkerTest" -DfailIfNoTests=true test
```

Commit chứa UCCT-128 và marker SCOPED trên nhánh `test/basic-be-fe-20261219`. Jenkins lưu XML, gửi PASS hoặc assertion FAIL sang Jira; lỗi môi trường BLOCKED. Dev sửa rồi Jenkins retest. Jira Automation xử lý trạng thái dựa trên bằng chứng thực tế.

