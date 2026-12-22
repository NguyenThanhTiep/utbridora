# Toàn • Team B • Assistant & Integration • LAI-I01–I05

**Nhánh feature/ai-assistant** · Xem [setup](../../docs/SETUP.md), [lịch bàn giao](../../team/IMPLEMENTATION_PLAN.md) và [contract](../../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-assistant --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../../README.md)

## Phần việc của Toàn theo G0–G5

Bấm vào mốc để xem ai cần kết quả của mình và điều kiện qua mốc. Làm phần độc lập trước. Báo Thuận khi thiếu đầu vào, ghi vào [bảng theo dõi](../../team/PROGRESS.md).

| Mốc và hạn đề xuất | Task và việc bắt đầu | Điều kiện cho bước tiếp theo | Đầu ra và người nhận |
|---|---|---|---|
| [G0](../../team/IMPLEMENTATION_PLAN.md#g0) · 22/12 → 23/12 09h | **I01** · Lần theo PortalAssistant → AssistantController và DemandEditor. Liệt kê trường, session, quyền và giới hạn. | Trao đổi với Hậu về câu không có file. Chờ SHA để tạo nhánh và chạy mock chung. | Gửi Thuận, Quang bảng Chat/Answer, điểm nối T1/T5 và quyết định cần Team Code. |
| [G1](../../team/IMPLEMENTATION_PLAN.md#g1) · 23/12 12h và 17h | **I01, I02, I04** · 12h chạy fixture chat, map answer sang reply. Tách FAQ, tài liệu, tóm tắt, draft và hỏi lại. | Dùng fixture draft để hiển thị 5 Java, chưa ghi. Thử lỗi bận và từ chối. Chưa cần model hoặc RAG thật. | 17h giao Quang cách chạy UI mẫu, ảnh preview và trạng thái lỗi. Gửi Thuận các trường T5 còn thiếu. |
| [G2](../../team/IMPLEMENTATION_PLAN.md#g2) · 24/12 12h và 17h | **I02, I03** · Dùng dữ liệu mẫu để thử intent, hỏi lại, đổi tài liệu, logout và giới hạn lịch sử theo user, tổ chức, phiên. Chuẩn bị sửa 5 → 7. | Có kết quả R05 và M04 thì thay từng phần mock, kiểm lỗi JSON, timeout, giữ form. Java kiểm lại quyền mỗi lượt. | Giao Quang các kịch bản hội thoại, cách bật từng chế độ và kết quả thử Java. Báo rõ phần còn mock. |
| [G3](../../team/IMPLEMENTATION_PLAN.md#g3) · 24/12 chiều → 25/12 12h | **I02, I03, I05** · Nối chat → Java → điều phối → RAG → model → UI. Hiển thị nguồn, hỏi tiếp, đổi file, đổi tài khoản và thử thiếu dữ kiện. | Chỉ bật upload khi T1 duyệt binding, purpose, scanner CLEAN và quyền. Chờ M04, R05 trước khi ghi nhận luồng thật. | Gửi Quang bản tích hợp, tài liệu thử, bước tái lập, ID yêu cầu và bằng chứng chuyển phiên an toàn. |
| [G4](../../team/IMPLEMENTATION_PLAN.md#g4) · Chuẩn bị từ 23/12 → 25/12 17h | **I04, I05** · Từ 5 Java, hỏi trường và kỳ, sửa thành 7, chuyển sang DemandEditor. Hoàn chỉnh DemandInput, thử hủy và bảo toàn nội dung. | Có quyết định provider và T5 thật thì xác thực session, CSRF, tổ chức, quyền, danh mục. Chỉ lưu khi người dùng xác nhận, giữ khóa khi chưa rõ kết quả. | Giao Quang bước thử hủy, lưu, lặp thao tác và mất kết nối. Đối chiếu 201, một DRAFT số lượng 7, chưa gửi hợp tác. |
| [G5](../../team/IMPLEMENTATION_PLAN.md#g5) · 26/12 → 27/12 17h | **I03, I04, I05** · Chốt hướng dẫn dùng, bật/tắt tích hợp, kiểm tra phiên, phục hồi cấu hình và kịch bản demo có nhãn. | Trên bản khóa, phối hợp kiểm hồi quy Java và UI, xác nhận hủy, lỗi provider và retry giữ bản nhập. | Gửi Quang, Thuận video hoặc ảnh đã lọc, test report, giới hạn, hướng dẫn rollback và kiểm tra sau phục hồi. |

## Trình tự thực hiện

1. I01 — Lần theo web-demo/src/components/PortalAssistant.tsx → partner/AssistantController.java → LocalAssistantEngine, AssistantLiveStatsService và AssistantLlmResponder. Vẽ mapping Chat/Answer hiện tại với contract nội bộ. Giữ đường dẫn public chỉ cho nội dung công khai.
2. I02 — Đặt logic điều phối Python trong `ai-local-assistant/src/assistant/`. Tích hợp adapter Java cạnh AssistantController tại `src/main/java/vn/utbridora/auth/partner/`. Gọi mock của Quang bằng fixture D1. Chuyển answer thành reply, giữ actions theo allowlist Java. Route FAQ, hỏi tài liệu, tóm tắt, draft, làm rõ. Xử lý timeout, lỗi JSON, model dừng và out-of-scope. Không trỏ Ollama /api/chat sang /v1/analyze.
3. I03 — Giữ trạng thái theo user, tổ chức và phiên. Giới hạn lịch sử. Kiểm tra lại quyền mỗi lần đổi file hoặc scope, xóa tham chiếu khi logout. Chỉ dùng fixture cho upload chưa được duyệt. Hiển thị trang hoặc đoạn dẫn nguồn, cho phép hỏi tiếp và đổi chủ đề.
4. I04 — Từ câu “tuyển 5 Java”, hỏi trường/kỳ còn thiếu, sửa 5 thành 7. Dùng catalog và taxonomy thật để resolve. Chuyển sang DemandEditor có thể chỉnh sửa. Khi người dùng bấm lưu, dùng saveDemand, session, CSRF, X-Organization-Id, Idempotency-Key. Giữ key của lần lưu chưa rõ kết quả. Dùng lại DemandValidator và DemandService.
5. I05 — Cùng Quang tổ chức E2E thật. Tách bằng chứng chat, retrieval, AI và lưu DRAFT. Không tự gửi hợp tác hoặc gọi commit kế hoạch T3. Ưu tiên hồi quy khi chưa đủ thời gian.

## Kiểm tra và bàn giao

Từ thư mục gốc với JDK 21 và môi trường test riêng:

```powershell
.\mvnw.cmd "-Dtest=AssistantTest,AssistantLiveStatsServiceTest,DemandServiceTest,DemandDomainTest" test
```

Trong web-demo với Node 24 và Chromium Playwright đã chuẩn bị:

```powershell
npm ci
npm run build
npm run test:e2e -- assistant.ui.spec.ts
```

Suite UI hiện mock API. Bổ sung test user khác scope, gợi ý sai mã kỹ năng, HTTP 409, mất kết nối và double click. Giao Quang bản quay hoặc ảnh redacted, request ID và kết quả đối chiếu số bản ghi.

## Prompt cho agent sau khi đọc tài liệu

Thay `<G>` bằng mốc Thuận giao, ví dụ `G2`. Dùng lại cho từng mốc.

> Tôi là Toàn, đang nhận <G> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và mục tương ứng trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Giữ hợp đồng Chat/Answer, phiên và quyền tại Java. Phân biệt fixture với kết quả thật. Chỉ ghi bản nháp qua luồng Java sau xác nhận. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
