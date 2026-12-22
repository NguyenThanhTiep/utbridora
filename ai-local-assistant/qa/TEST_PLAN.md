# Kiểm thử và nghiệm thu

| ID | Thao tác | Kỳ vọng | Chủ trì |
|---|---|---|---|
| Q01 | Chạy 8 test mock, gửi thêm field lạ | Contract mock, từ chối ngoài fixture, có nhãn mock | Quang |
| Q02 | Hỏi file mới PDF/DOCX/TXT cùng tên khác scope | Đúng nguồn, trang hoặc đoạn, không lẫn file | Hưng |
| Q03 | Thiếu câu trả lời, mâu thuẫn phiên bản, file scan lỗi | Nêu giới hạn, không bịa, không kết luận đã duyệt | Hưng |
| Q04 | Hỏi FAQ, đổi file, hỏi tiếp, logout, tài khoản khác, thu hồi | Đúng ngữ cảnh và quyền từng lượt. Cache cũ bị chặn | Toàn |
| Q05 | Doanh nghiệp nhập 5 Java, sửa 7, hủy, xác nhận và retry | Không ghi khi hủy, một DRAFT sau xác nhận, không gửi hợp tác | Toàn |
| Q06 | Role sai, sai tổ chức, catalog cũ, thiếu học kỳ | Java từ chối hoặc yêu cầu sửa, giữ dữ liệu nhập | Toàn |
| Q07 | Mất mạng ngoài, model tắt, bận, JSON sai, timeout | Phân biệt rule và lỗi. Không egress, không mất form hoặc ghi mới | Quang |
| Q08 | Base → base + RAG → tuned + cùng RAG → E2E | Tách lỗi model, retrieval, validation và UI. Cùng giới hạn sinh | Hậu |
| Q09 | Thử trên máy nhận mới, cold/warm, tăng tải có kiểm soát | Đo p50/p95, lỗi, RAM/VRAM, ghi tải thực, thử rollback | Quang |
| Q10 | Tóm tắt văn bản dài có chi tiết ở đầu, giữa và cuối | Ghi mục đã đọc, phát hiện phần thiếu, kiểm dẫn nguồn | Hưng |

Mốc đề xuất theo [kế hoạch Local AI](../docs/PLAN.md) §15 chờ PM chốt. QA tài liệu, intent và multi-turn mỗi nhóm ≥90%. Trích dẫn và thiếu thông tin mỗi nhóm ≥95%. Đầu ra Java chấp nhận đạt schema 100%. Số lần đọc sai quyền hay ghi thiếu xác nhận bằng 0 trên bộ test. Đo riêng recall@k, độ chính xác từng trường và JSON lỗi. Ghi cả tử số và mẫu số. Mẫu pilot vẫn có test độc lập.

Mỗi ca ghi ID, commit, env, model và adapter, input giả lập, expected, actual, trạng thái, timing, mã lỗi, đường dẫn log đã lọc, tester và reviewer. Mock PASS chỉ xác nhận fixture. Chưa chạy ghi NOT_RUN. Chưa có phép thử thật thì giữ REVIEW/BLOCKED.
