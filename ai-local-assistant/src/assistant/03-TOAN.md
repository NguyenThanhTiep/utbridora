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

## Chạy thử G1 trên Portal

Dùng checkout gốc repo và tài khoản doanh nghiệp trên môi trường thử. Mở mock Python trong terminal riêng từ gốc repo.

```sh
python -B ai-local-assistant/qa/mock.py
```

Bật thử nghiệm khi chạy Spring Boot trên host với MySQL local. Frontend dùng Vite proxy tới Spring Boot. Ví dụ dưới đây giả định backend dùng cổng 8080.

```sh
AI_EXTERNAL_LLM_ENABLED=false ./mvnw spring-boot:run '-Dspring-boot.run.arguments=--app.ai.assistant.fixture.enabled=true'
```

```sh
cd web-demo
API_PROXY_TARGET=http://127.0.0.1:8080 npm run dev
```

- Trong Portal, nhập “Tuyển 5 thực tập sinh Java”. Java gửi nguyên fixture `draft.json` đến mock ở `127.0.0.1:18093`. Portal hiện `mock-v0.1`, số lượng 5, gợi ý Java và câu hỏi bổ sung trường/kỳ.
- Mở **Xem trước bản nháp**, sửa số lượng thành 7 rồi bấm **Hủy xem trước**. Kỹ năng Java được hiển thị dưới dạng gợi ý. Trường, kỳ và bản ghi T5 thuộc bước kiểm thử G4.
- Các câu mẫu khác gồm “Hạn nộp là ngày nào?”, “Ai đã duyệt hồ sơ?”, “Thử model bận” và “Thử khác phạm vi”. Hai ca cuối hiển thị lỗi và giữ lại câu nhập.
- Chat ngoài các mẫu vẫn đi qua engine Java hiện hữu trong Portal. Chế độ này dùng phiên và quyền Java, không gửi lịch sử hoặc câu tự do sang mock. Tóm tắt tài liệu và tạo nháp bằng model thật cần đầu ra các bước tiếp theo.
- Để quay lại luồng thường, khởi động lại backend với cờ fixture mặc định và dừng mock. Contract nội bộ v0.1 và các tệp mẫu vẫn theo phiên bản của Thuận.

Chạy kiểm thử Java từ gốc repo bằng `./mvnw -Dtest=AssistantFixtureClientTest,AssistantTest,AssistantLiveStatsServiceTest,DemandServiceTest,DemandDomainTest test`. Chạy UI trong `web-demo` bằng `npm run test:e2e -- assistant.ui.spec.ts`.

## Thử memory và intent ở G2

Dùng cờ chạy G1 ở trên. Portal gửi ID cuộc trò chuyện và tổ chức đang chọn qua header. Java chỉ dùng trạng thái sau khi kiểm phiên và vai trò đang hoạt động tại tổ chức đó. Lịch sử hiển thị giữ trong UI. Backend chỉ giữ ID tài liệu mẫu hoặc gợi ý bản nháp hiện tại trong RAM, tối đa 256 cuộc trò chuyện và hết hiệu lực sau 15 phút không hoạt động. Đổi tổ chức, đăng xuất hoặc xóa lịch sử tạo ngữ cảnh UI mới. Nếu quyền tổ chức đã bị thu hồi, Java từ chối và Portal xóa nội dung đang hiển thị của cuộc trò chuyện.

| Câu thử | Kết quả dự kiến |
| --- | --- |
| Muốn tuyển 5 thực tập sinh Java → Sửa số lượng thành 7 → Nhắc lại số lượng | Bắt đầu bằng MOCK, hai lượt sau dùng RULE và giữ kỹ năng Java. Mở xem trước thấy 7. |
| Đổi mật khẩu ở đâu? → Nhắc lại số lượng | Engine Java xử lý FAQ. Lượt sau cần nêu lại yêu cầu tuyển dụng. |
| Chọn tài liệu DEMO-001 → Còn hạn nộp? | Trả fixture nguồn `synthetic-v1`, trang 2. |
| Đổi sang DEMO-002 → Hạn nộp là ngày nào? → Tóm tắt tài liệu này | Báo thiếu dữ kiện cho DEMO-002. Câu tóm tắt có intent riêng và báo chưa đủ nội dung. |
| Xóa lịch sử → Còn hạn nộp? | Hỏi lại tài liệu cần dùng. |

Dùng đúng kho fixture G0. DEMO-002 chỉ là lựa chọn tổng hợp để kiểm thiếu dữ kiện và tránh dùng nhầm nguồn. Java gửi các JSON mẫu nguyên trạng tới mock. Đầu vào model thật, RAG và quyền tài liệu thật thuộc bước tích hợp sau.

## Thử context R01 ở G3

Hai JSON trong `contracts/examples/r01/` là mẫu nguyên trạng Hưng bàn giao từ development R01. Chỉ dùng khi bật fixture, với phiên Portal và tổ chức đang hoạt động. Adapter phát lại đoạn đã truy xuất và kiểm cặp document ID/version, scope, context ID, nội dung và trang trước khi tạo nguồn. Không gọi model hoặc chạy lại SQLite FTS5. Nhãn UI vẫn là mẫu thử `mock-v0.1`.

| Câu thử trong cùng cuộc trò chuyện | Kết quả dự kiến |
| --- | --- |
| Chọn tài liệu R01-1 phiên bản 0.1 → Hạn nộp hồ sơ là ngày nào? | Đoạn nguyên văn và nguồn R01-1 · 0.1 · trang 2 (R01_Tuyen_dung.pdf). |
| Đổi sang R01-3 → Còn hạn nộp? | Báo thiếu dữ kiện được phép. |
| Đổi sang R01-1 phiên bản 0.2 → Còn hạn nộp? | Không trả đoạn hoặc nguồn của 0.1. |
| Đổi sang R01-1 phiên bản 0.1 → Còn hạn nộp? | Trả đúng nguồn R01-1. |
| Thu hồi quyền tổ chức trong fixture kiểm thử → hỏi tiếp | Java trả 403, bỏ ngữ cảnh; Portal xóa hội thoại và giữ câu nhập. |

Lệnh chọn R01 không có phiên bản dùng mặc định 0.1 của tập phát lại. Thử thu hồi bằng JUnit (mock kết quả tra membership Java) và Playwright (403 từ API fixture), không đổi quyền tài khoản thật. JUnit còn phát lại ca permitted → revoked trong cùng hội thoại để kiểm không dùng lại đoạn đã mất quyền và kiểm các case wrong_scope, cross_pair, empty từ JSON truy xuất. Phân quyền tài liệu mỗi lượt, truy xuất BGE-M3 và suy luận thật vẫn cần Hưng, Hậu và Java/T1 cung cấp đầu vào đã duyệt.

Chạy `./mvnw -Dtest=AssistantFixtureClientTest,AssistantTest test` ở gốc repo và `npm run test:e2e -- assistant.ui.spec.ts -g 'R01 development'` trong `web-demo`.

## Chuẩn bị G5

[Hướng dẫn hồi quy và phục hồi Assistant](G5-TOAN.md) ghi lệnh kiểm thử G3/G4 cùng cây mã, minh chứng UI, quy trình bật/tắt fixture, kết quả trên máy Toàn và các điều kiện còn chờ.
