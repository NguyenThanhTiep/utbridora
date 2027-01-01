# Duy — Bắt đầu G7

Bạn cần Git, Docker Desktop, VS Code và Codex; các tool còn thiếu sẽ được Codex chuẩn bị trên **máy của bạn**. Không cần tài khoản, DB hoặc volume của chủ dự án.

1. Clone `https://github.com/NguyenThanhTiep/utbridora.git` vào thư mục riêng của bạn; fetch nhánh `feature/utb-dataflow` nếu cần. Mở repository root trong VS Code. Không làm trong worktree AI.
2. Xác định commit bàn giao đã publish đủ10 tài liệu, không dùng main. Source tối thiểu là `dbb2a25bc19566de1436e6234ac61e0c36734a6f`. Commit chứa HANDOVER được tìm như sau trong clone sạch của bạn:

```powershell
$handoverRef = git log -1 --format=%H origin/feature/utb-dataflow -- dataflow/docs/04-implementation-evidence/G7/HANDOVER/G7_CODEX_PROMPT_DEV_DUY.md
if (-not $handoverRef) { throw 'Nhanh remote chua co bo HANDOVER; yeu cau owner publish 10 tai lieu.' }
git merge-base --is-ancestor dbb2a25bc19566de1436e6234ac61e0c36734a6f $handoverRef
if ($LASTEXITCODE -ne 0) { throw 'Sai lineage handover' }
git status --short
# Chỉ tạo branch trong clone sạch trên máy Duy. Nếu branch đã có, kiểm tiến độ trước, không ghi đè.
git switch -c feature/utb-dataflow-g7-duy $handoverRef
git rev-parse HEAD
```

Nếu owner gửi SHA cụ thể, đối chiếu và dùng đúng SHA đó; nếu khác kết quả tự tìm thì kiểm nguyên nhân trước ghi. Không reset/stash/clean để làm sạch thay đổi đang có. Fetch là bước tương lai ở máy Duy, không được chạy tại owner trong PRE01.

3. Mở [G7_CODEX_PROMPT_DEV_DUY.md](G7_CODEX_PROMPT_DEV_DUY.md), sao chép **toàn bộ file** và giao Codex triển khai G7 trên máy bạn. C01/phương án B đã được chủ dự án duyệt, C02 tạm hoãn; không xin duyệt lại C01. Chỉ dùng API hiện có, CR riêng nếu cần bổ sung metadata. Prompt độc lập ngữ cảnh, tự chỉ danh sách tài liệu phải đọc.
4. C01 đã duyệt; khi bạn giao G7, Codex kiểm source/máy, tạo năm service DEV riêng, credential/CA/fixtures mới, triển khai UI và tự kiểm thử. Máy Duy 16 GB: RAM R2 đã duyệt, 5% chỉ cảnh báo; thiếu dự toán hoặc thấp hơn mốc mà còn tiến triển thì vẫn thử tuần tự, không chờ đủ ngân sách RAM. Chưa có Compose G7 chạy sẵn ở baseline; không cần owner chạy Docker/export DB.
5. Bạn kiểm giao diện và demo trên URL HTTPS local do Codex báo, không localhost8080. Kiểm student→DF→native report→Mentor review→DF history. Dữ liệu thật của nhóm/GitHub/Jira chưa thuộc G7.
6. Nhận report/task/evidence/runbook và review diff. Commit/push/PR khi bạn duyệt riêng; PR về feature/utb-dataflow. Không gửi secret hoặc runtime target.

Build riêng từng backend/frontend; khởi động DB → migration/provisioning → app theo dependency. Playwright một worker, từng browser, giữ các ca hai tab/session/concurrency đúng yêu cầu. Nếu lỗi RAM thật, giữ evidence/checkpoint, giảm tải do G7 sở hữu rồi retry an toàn; chỉ BLOCKED_RAM đúng bước còn lỗi sau phương án nhẹ hơn, tiếp tục ngay phần độc lập. Không đợi Available đạt 5%, đổi heap/cap, tắt app cá nhân/container khác hoặc bỏ guard/test. Chi tiết xử lý và phân biệt cảnh báo/lỗi nằm trong mục 5 của prompt.

Hệ thống chỉ được coi đã chạy khi có2 backend/2 DB mới thật, migrations/ownership/TLS/session/CSRF đúng và browser/network/SQL proof. Fixture UI có ích nhưng không thay E2E thật. Gate A còn frozen nên Gate C chưa tự PASS. Xem [demo](06_G7_DEMO_SCENARIO.md) và [acceptance](05_G7_TASKS_AND_ACCEPTANCE.md).
