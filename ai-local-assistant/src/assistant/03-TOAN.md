# Toàn • Team B • Assistant & Integration • LAI-I01–I05

**Nhánh feature/ai-assistant** · Xem [setup](../../docs/SETUP.md), [lịch bàn giao](../../team/IMPLEMENTATION_PLAN.md) và [contract](../../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-assistant --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../../README.md)

[Trang giao việc và mẫu PR](../../team/HANDOFF.md) · [Các mốc G0–G5](../../team/IMPLEMENTATION_PLAN.md)

## Các task theo thứ tự thực hiện

**Bắt đầu LAI-I01.** PR đầu định vị điểm nối và thử vòng chat bằng fixture. Đặt điều phối mới trong `src/assistant/` của Local AI. Adapter Java cạnh `AssistantController.java`, UI chat tại `PortalAssistant.tsx`. Tái sử dụng React/TypeScript, Spring Boot và form T5 hiện hữu.

### LAI-I01 · Đối chiếu chat và T5 · G0–G1

1. Lần theo `PortalAssistant.tsx` → `AssistantController` → `LocalAssistantEngine`, `AssistantLiveStatsService` và `AssistantLlmResponder`. Ghi endpoint truy cập, kiểu Chat/Answer, mapping actions, mode, intent và lỗi. Giữ luồng public chỉ dùng nguồn công khai.
2. Đọc `DemandEditor.tsx`, `DemandController`, `DemandValidator` và `docs/contracts/t5-demand.openapi.json`. Liệt kê trường cần điền thêm và dịch vụ cho catalog/taxonomy. Cùng Thuận xác nhận dữ liệu thử T5, cùng Hậu xác nhận đề xuất không kèm file.

**Đạt khi** có mapping hiện tại → contract v0.1, ranh giới UI/Java/Python và trường bắt buộc T5. **Giao** Thuận và Quang bảng mapping và danh sách quyết định còn mở.

### LAI-I02 · Điều phối và xử lý lỗi · G1–G3

1. Bắt đầu từ `contracts/examples/` và server mock của Quang. Map `answer` sang `reply`, kiểm allowlist action tại Java và giữ tương thích UI. Dùng fixture đúng nguyên trạng vì server mock chỉ chấp nhận payload mẫu.
2. Tách FAQ, hỏi tài liệu, tóm tắt, nháp và hỏi lại. Xử lý bận, timeout, JSON sai, ngoài phạm vi. Dịch vụ không sẵn sàng thì giữ form và đưa lỗi; dùng rule nội bộ nếu đã duyệt. Tắt cloud trong luồng Local AI.
3. Khi M04 và R05 đạt giao tiếp, thay mock từng phần. Java kiểm quyền tài liệu, xác thực dịch vụ riêng theo contract và xác minh output trước khi hiển thị hoặc điền form.

**Đạt khi** fixture, lỗi và chế độ được test. **Giao** Quang cách chạy, mode và thành phần đang dùng mock. Kết quả provider thật ghi riêng ở G3.

### LAI-I03 · Memory, nguồn và quyền mỗi lượt · G2–G3

1. Giới hạn trạng thái theo user, tổ chức, phiên. Thử hỏi tiếp, đổi chủ đề, sửa dữ kiện, đổi file và logout. Kiểm lại quyền mỗi lượt, cả khi truy xuất cache. Client không tự cấp scope.
2. Hiển thị nguồn và phiên bản từ Hưng. Khi thiếu căn cứ, trả thông báo thẳng. Giai đoạn chờ quyền T1 chỉ chạy file qua fixture đã duyệt; upload thật cần purpose, binding, trạng thái CLEAN và kiểm quyền Java.

**Đạt khi** ca Q04 cho thấy hỏi tiếp đúng ngữ cảnh, đổi phiên/thu hồi không lộ dữ liệu và có thể kiểm lại vị trí nguồn. **Giao** Quang bản chạy chat cùng request ID và bước tái lập.

### LAI-I04 · Preview và xác nhận tạo DRAFT · G1, G4

1. Từ G1 dùng fixture `draft.json`: nhập “tuyển 5 thực tập sinh Java”, hiện gợi ý và hỏi trường/kỳ còn thiếu. Chuyển vào DemandEditor để sửa 5 → 7. Kiểm chưa gọi API ghi dữ liệu.
2. Ở G4 dùng tài khoản ENTERPRISE đủ quyền, tổ chức VERIFIED, kỳ ACTIVE và danh mục thử do T5 cung cấp. Resolve giá trị qua API Java, giữ trường và version catalog. Java xác thực, phân quyền và validate. Chỉ khi người dùng xác nhận, dùng luồng `saveDemand` với session, CSRF, X-Organization-Id và Idempotency-Key.
3. Kiểm hủy không ghi, xác nhận trả 201 và một DRAFT số lượng 7, retry cùng khóa vẫn một bản ghi. Giữ khóa và dữ liệu form nếu chưa rõ kết quả. Không gửi hợp tác. Chạy ca có catalog sai/hết hiệu lực và quyền sai.

**Đạt khi** Quang đối chiếu được Q05–Q07. **Giao** mô tả tách preview, provider thật và Java ghi. Nếu chưa được duyệt phương án sinh nháp không context, đánh dấu phần AI thật BLOCKED dù preview hoặc T5 đã chạy được.

### LAI-I05 · Kiểm hồi quy và bàn giao tích hợp · G3–G5

1. Cùng Quang kiểm luồng thật có nguồn từ trên xuống và T5 với dữ liệu test. Ghi SHA, mode, version model/RAG và số bản ghi trước/sau. Tách phần yêu cầu điều kiện bên ngoài phạm vi.
2. Chạy JUnit, UI và hồi quy T3 liên quan rồi gửi hướng dẫn cấu hình, cách giữ form khi lỗi, cách tắt tích hợp và chạy kiểm tra sau khi quay lại bản ổn định.

**Đạt khi** người nhận có thể dựng đúng SHA, test lại G3/G4 và kiểm cách quay lại. **Giao** Thuận và Quang từng kết quả có bằng chứng và lỗi mở.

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

Thay `<MÃ TASK>` bằng mã được giao ở trên, ví dụ mã bắt đầu của mình. Dùng lại cho từng task.

> Tôi là Toàn, đang nhận <MÃ TASK> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và điều kiện mốc liên quan trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Dùng mẫu bàn giao tại ai-local-assistant/team/HANDOFF.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Giữ hợp đồng Chat/Answer, phiên và quyền tại Java. Phân biệt fixture với kết quả thật. Chỉ ghi bản nháp qua luồng Java sau xác nhận. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
