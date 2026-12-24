# G5 – Hồi quy và phục hồi Assistant của Toàn

Task LAI-I03, LAI-I04, LAI-I05. Phạm vi kiểm thử nội bộ bằng mock và fixture. Mốc chuẩn bị là `992411f3c94ed36fe66ac7532a8dc4e742491037` (G3 R01 và G4 cùng cây mã). Thuận khóa bản nghiệm thu sau khi các đầu vào thật sẵn sàng.

## 1. Điều kiện chạy

- Checkout riêng ở SHA được giao, working tree sạch, kiểm tra `git status -sb`, `git rev-parse HEAD` và `git rev-parse 'HEAD^{tree}'`.
- JDK 21, Python 3.12, Node 24, dependencies theo Maven wrapper và lockfile frontend. Dùng Chrome hoặc Chromium được Playwright hỗ trợ. Hai JSON development R01 trong `contracts/examples/r01/` phải đi cùng mã nguồn.
- Bộ kiểm dưới đây sử dụng dữ liệu tổng hợp, Java mock và API fixture. Không cần DB nghiệp vụ, model, vector index hoặc tài khoản thật.
- Dùng Vite loopback với proxy dự phòng fixture theo `web-demo/playwright.config.ts`. Không trỏ API_PROXY_TARGET vào production khi chạy suite fixture.

## 2. Chạy hồi quy trên cùng bản mã

Tại gốc repo:

```sh
python -B ai-local-assistant/qa/test_mock.py
./mvnw -B -ntp -Dtest=AssistantFixtureClientTest,AssistantTest,AssistantLiveStatsServiceTest,DemandServiceTest,DemandDomainTest,DemandReferenceConfigurationTest,DemandSecurityErrorsTest,Week3HttpControllerTest,WeeklyReportServiceTest,SubmissionServiceTest test
```

Trong `web-demo`:

```sh
npm ci
npm run typecheck:tests
npm run build
npx playwright install chromium
npm run test:e2e -- --timeout=120000 assistant.ui.spec.ts cooperation-portal.ui.spec.ts -g 'Local AI fixtures|T5 draft|portal assistant|marketing assistant'
```

macOS 13 Intel của Toàn dùng Chrome cài sẵn. Có thể dùng cấu hình riêng kế thừa `playwright.config.ts`, đặt `use.channel = 'chrome'` và `webServer.timeout = 180000`, hoặc dùng cấu hình Chrome trong gói bàn giao. Thêm `--config <file-cấu-hình>` vào lệnh UI.

| Phạm vi | Ca hồi quy | Minh chứng mong đợi |
| --- | --- | --- |
| Q01 | Contract mock 8 ca | Tử số/mẫu số, HTTP lỗi và model_version |
| Q04 | Memory, đổi tài liệu, version và thu hồi quyền, đổi tổ chức, lịch sử | Nguồn đúng lượt, chưa có bằng chứng thì báo thiếu, scope đổi thì xóa ngữ cảnh |
| Q05 | Preview 5 → 7 → hủy, eligibility 200/503, retry mất phản hồi | Không ghi khi hủy, retry giữ khóa và payload, một bản nháp trong fixture |
| Q06 | Sai quyền, sai tổ chức, danh mục đổi | 403/409, giữ dữ liệu nhập, danh mục mới chỉ lưu sau xác nhận |
| Q07 | Bận, sai format, không khả dụng, lỗi mạng | Giữ câu nhập, hiện trạng thái lỗi, không tự tạo bản nháp |
| Phục hồi | Spring context fixture mặc định tắt, bật, tắt lại, bật lại | FAQ local vẫn chạy, không phát lại lựa chọn R01 từ context đã đóng |
| Hồi quy liên quan | Assistant/T5/T3 | JUnit và UI nêu rõ phạm vi test |

Các ảnh được tạo trực tiếp tại `testInfo.outputPath(...)` khi ca Playwright đã xác nhận hành vi. Tìm trong outputDir của Playwright. Các ảnh `r01-*.png`, `g1-preview.png`, `scope-warning.png`, `g5-*.png` là bằng chứng từ UI mock, không phải bản ghi nghiệp vụ thật.

## 3. Demo và khôi phục ở local

Nếu cần chạy tay, chuẩn bị MySQL thử riêng và tài khoản HR tổng hợp theo [phiếu Toàn](03-TOAN.md). Bật fixture ở tiến trình Spring Boot trên host bằng đối số riêng cho lần chạy, giữ cloud tắt và log nội dung câu hỏi tắt.

```sh
# Terminal 1 ở gốc repo
python -B ai-local-assistant/qa/mock.py

# Terminal 2 ở gốc repo (sau khi nạp datasource thử)
AI_EXTERNAL_LLM_ENABLED=false ASSISTANT_LOG_QUERY_TEXT=false ./mvnw spring-boot:run '-Dspring-boot.run.arguments=--app.ai.assistant.fixture.enabled=true'

# Terminal 3
cd web-demo
API_PROXY_TARGET=http://127.0.0.1:8080 npm run dev
```

Thử R01-1 phiên bản 0.1 → Còn hạn nộp? → R01-3 → hỏi tiếp. Sau đó thử 5 Java, sửa 7, xem trước và hủy. Thử câu “Thử model bận” hoặc dừng riêng mock local rồi gửi lại câu mẫu. Không dùng tài liệu thật khi chưa duyệt upload.

### Khôi phục cấu hình

1. Dừng tiến trình Spring Boot fixture và mock Python của phiên demo. Giữ database thử và cấu hình đã chuẩn bị.
2. Khởi động lại Spring Boot với chính cấu hình datasource thử đó, đặt rõ cờ fixture=false, giữ cloud và log câu hỏi tắt.

```sh
AI_EXTERNAL_LLM_ENABLED=false ASSISTANT_LOG_QUERY_TEXT=false ./mvnw spring-boot:run '-Dspring-boot.run.arguments=--app.ai.assistant.fixture.enabled=false'
```

3. Tải lại Portal và mở Assistant, hỏi FAQ hướng dẫn trang hiện tại. Kiểm câu trả lời engine local, vùng nguồn mẫu và preview fixture không còn xuất hiện từ các câu trả lời mới.
4. Nếu cần bật lại fixture, khởi động lại đúng lệnh ở trên với true. Mở phiên chat mới và chọn lại R01. Không tái dùng lựa chọn trong memory của tiến trình cũ.

`AssistantTest.fixtureCanBeDisabledAndReenabledWithoutReusingConversationOrChangingLocalFaq` kiểm việc đóng/mở Spring context, có/không có hai bean fixture, FAQ qua Controller và lựa chọn R01 mất khi mở context mới. Đây là hồi quy tự động theo cấu hình, chưa phải biên bản rollback toàn stack với DB, model và Portal thật.

## 4. Các điều kiện để nghiệm thu G5

- Hậu M04/M05 cung cấp model, revision, lệnh tái lập và lỗi provider thật.
- Hưng R05 cung cấp retrieval, metadata, source mapping và lọc quyền tài liệu thực tế từ Java. T1 duyệt upload.
- T5 cấp sandbox, danh mục và quyền để xác minh đúng một DRAFT trong Java/MySQL sau khi xác nhận và retry.
- Quang chạy lại độc lập từ mã đã khóa, ghi môi trường, SHA/tree, tử số/mẫu số, phục hồi và minh chứng. Holdout do Quang quản lý độc lập.
- Thuận review và quyết định trạng thái nghiệm thu. Khi chưa có bằng chứng trên bản thật, trạng thái chuẩn bị G5 là REVIEW.

Bàn giao kèm SHA commit cá nhân, log từng suite, ảnh, hướng dẫn chạy và các giới hạn. Cấu hình production, contract chung, schema và quy trình xác nhận nghiệp vụ giữ nguyên theo phân công.

## 5. Kết quả chuẩn bị G5 trên máy Toàn

Lượt hồi quy ngày 24/12/2026 trên macOS Intel với JDK 21, Python 3.12.16, Node 24 và Chrome:

| Bộ kiểm | Kết quả |
| --- | --- |
| Python mock qua HTTP loopback | 8/8 đạt |
| JUnit Assistant, T5, T3 (10 lớp test) | 259/259 đạt, gồm ca phục hồi cấu hình mới |
| Playwright Assistant/T5 | 14/14 đạt |
| Build frontend và typecheck test | Đạt |

Đã lưu 17 ảnh UI trong quá trình kiểm thử fixture. Vite có cảnh báo kích thước chunk sau minify vượt 500 kB, build vẫn thành công. Không đổi bundling trong task này. Chờ chạy độc lập và đầu vào thật trước khi Thuận chốt G5.
