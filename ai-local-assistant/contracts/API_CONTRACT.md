# Hợp đồng G0 v0.1 • Nội bộ, thử nghiệm

[OpenAPI 3.1 JSON](openapi.json) và [fixture](examples/draft.json) là giao điểm thử giữa hai team. Thuận quản lý phiên bản. G0 có server mock cổng 18093. Java chưa gọi route mới. Bất kỳ thay đổi breaking cần trao đổi producer, consumer, Quang, Thuận và cập nhật fixture, test cùng PR.

## Giao diện và ranh giới

| Giao diện | Vào | Ra và trách nhiệm |
|---|---|---|
| UI → Java có sẵn, POST /api/v1/assistant/chat | message ≤800, history ≤6 lượt mỗi lượt ≤1800, currentPath, currentScreen, subRole và audienceHint theo DTO | reply, mode, intent, confidence, actions, suggestions, alternatives. Giữ tương thích. Phiên, CSRF, quyền và action do Java xác minh |
| Java → Toàn, POST /internal/v1/chat đề xuất | request_id, conversation_id do server quản lý, message, locale, history, context giới hạn quyền bởi backend | status, intent, answer, sources, draft, missing_fields, requires_confirmation, model_version, error. Adapter map answer → reply. Version hóa bổ sung UI sau review |
| Hưng → Toàn, hàm retrieval nội bộ | query, tập ID và version được Java cho phép, top_k theo budget | chunk_id, nội dung, điểm, document_id, version, page hoặc section và bằng chứng. Trả rỗng nếu thiếu căn cứ. Chưa chốt route upload hoặc retrieval |
| Hưng/Toàn → Hậu trên PoC 18092 | POST /v1/analyze, question 1–1000 ký tự, contexts 1–4, mỗi item chỉ id, text 1–6000 ký tự và đúng một page ≥1 hoặc section | status=success, model, answer, sources dạng nhãn, source_check, seconds, generated_tokens. Kiểm tra nhãn matched và bằng chứng, ánh xạ ID về nguồn thật trước hiển thị |
| UI → T5 có sẵn sau xác nhận | POST /api/v1/enterprise/demands, session, CSRF, X-Organization-Id, UUID Idempotency-Key, DemandInput | 201 DemandDto DRAFT. Validation và replay tại Java, gửi hợp tác là bước riêng |

API Hậu yêu cầu context. Giai đoạn chưa có model sinh draft phù hợp, chỉ mô phỏng proposal hoặc dùng rule đã duyệt và gắn nhãn. Không tự gọi Ollama /api/chat thay cho /v1/analyze. Chưa mở thêm API ghi, chưa cho UI gọi Python.

## Fixture chạy được

Dùng đúng nội dung JSON trong thư mục ai-local-assistant/contracts/examples. Mock chỉ so sánh payload cố định, trả 422 nếu khác. Không dùng mock như bộ kiểm tra quyền thật.

| Tệp | HTTP | Kết quả |
|---|---:|---|
| draft.json | 200 | needs_clarification, quantity 5, Java là ứng viên kỹ năng, cần xác nhận |
| question.json | 200 | ok, DEMO-001 synthetic-v1 trang 2, hạn nộp 14/05/2027 |
| absent.json | 200 | insufficient_context, không nguồn |
| forbidden.json | 403 | forbidden, không trả dữ liệu |
| busy.json | 503 | unavailable, retryable=true |
| Khóa mock sai hoặc thiếu | 401 | unauthorized |
| Sai JSON, thừa trường, ngoài fixture | 422 | invalid_request |

Mỗi lỗi ứng dụng có error.code, message an toàn và retryable. Request ID có thể null khi từ chối trước parse. 409 conflict cần tải lại version, 429 rate_limited cần chờ, 504 timeout giữ form. Ba trường hợp này thuộc thiết kế adapter thật, chưa mô phỏng. Khi draft khác null, bắt buộc requires_confirmation=true. Java từ chối output sai schema hoặc sai trạng thái. Không tự retry mutation.

## Kết nối và dữ liệu

- GET /health kiểm tiến trình, /ready kiểm khả năng theo mode. Mock luôn có model_version=mock-v0.1. Model thật dùng revision + adapter, khi chưa sẵn sàng trả 503. Mock dùng X-AI-Token demo-only tại loopback. Dịch vụ thật cần secret riêng do Team Code cấp và mạng riêng, không dùng token T4.
- Đề xuất ngân sách pilot 3 giây kết nối, 20 giây tổng, một lượt model mỗi request chat và một request đang chạy trên PoC. Bận hoặc timeout thì trả lỗi, giữ nội dung. Đo lại trên máy thật trước khi chốt. Chặn cloud và ghi rõ rule-based fallback nếu đã duyệt.
- Upload chỉ khi Java có binding, purpose, scanner, giới hạn kích thước được duyệt. Java chọn ID tài liệu sau kiểm tra. Cờ quyền từ client không có giá trị cấp phép. Cùng ID cần kiểm tra lại version, scope và hiệu lực cả khi cache hit.
- Draft v0.1 chỉ có quantity và skill_candidates. Form lấy schoolOrgId, termId, title, description, deadline, required.dateRange, majorCodes, skills, preferred và version danh mục từ luồng Java/UI. location và benefits có thể null. Không gán mã kỹ năng từ văn bản tự do. Dùng docs/contracts/t5-demand.openapi.json để đối chiếu.
