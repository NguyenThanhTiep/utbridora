# Công việc UTbridora AI V3

- **Chỉ làm desktop, không làm mobile** theo chủ dự án nhắc lại 27/12/2026. Không tự thêm/sửa responsive cho mobile/tablet hoặc chạy ca kiểm thử viewport nhỏ trong tác vụ UI chung. Giữ baseline responsive cũ; chỉ làm mobile khi chủ dự án yêu cầu rõ ràng sau này.

- Đọc `docs/research/AI_V3_PROGRESS.md` trước; kiểm tra `docs/research/AI_V3_PENDING_IMPROVEMENTS.md`.
- Tìm đúng kế hoạch V3 và prompt giai đoạn theo tài liệu tiến độ; chỉ đọc phần liên quan trực tiếp.
- Tái sử dụng chức năng đã hoàn thành và bằng chứng phù hợp; không làm lại hoặc audit toàn repo.
- Bảo toàn working tree chưa commit, kể cả file untracked; không tự reset, stash, commit, push hoặc deploy.
- Cập nhật tiến độ, phạm vi kiểm chứng và giới hạn sau mỗi giai đoạn; lưu checkpoint để tiếp tục khi gián đoạn.
- Không tự chuyển giai đoạn khi chưa được giao. Các chỉ dẫn khác đang áp dụng vẫn giữ hiệu lực.

## Bàn giao giữa Codex và Antigravity

- Trước khi tiếp tục, đọc `.local-data/AGENT_HANDOFF.private.md`, chạy `git status --short` và xem diff các file định sửa. Khối trạng thái hiện tại ở đầu file bàn giao là điểm tiếp tục; các mục bên dưới là lịch sử.
- Cả hai agent cập nhật khối trạng thái hiện tại sau mỗi chặng hoàn thành, khi phát hiện lỗi hoặc trước khi nhường việc. Ghi agent, thời điểm, nhánh, yêu cầu đang làm, việc đã hoàn tất, file đã đổi, kết quả kiểm chứng, Docker, lỗi còn mở và đúng bước tiếp theo.
- Ghi rõ kiểm thủ công do người dùng xác nhận, kiểm tự động với dữ liệu giả lập và phần chưa kiểm. Chỉ đánh dấu checklist khi có bằng chứng tương ứng.
- Giữ lịch sử bàn giao. Không ghi mật khẩu, cookie, token hoặc khóa API vào bản tóm tắt.
- Khi hai agent cùng hoạt động, ghi rõ file đang phụ trách và nhường việc trước khi agent kia sửa cùng file hoặc triển khai Docker. Kiểm tra lại trạng thái file trước khi ghi; giữ thay đổi đang có của agent khác.
- Nhiệm vụ QA hiện tại đi theo từng bước thủ công: người dùng thao tác và gửi ảnh, agent đối chiếu rồi cập nhật `C:\Users\caoqu\Downloads\UTBridora_Checklist_Duy.md`. Tạm dừng nếu người dùng yêu cầu; chỉ tiếp tục bước đã được giao.
