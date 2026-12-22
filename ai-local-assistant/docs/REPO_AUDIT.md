# LAI-L01 • Kiểm kê ngày 22/12/2026

Base G0 và main đối chiếu GitHub tại e5b2cc2. G0 chỉ bàn giao hợp đồng thử và tooling. Đường dẫn Hậu và Hưng dưới đây nằm trên các ref nghiên cứu. Dùng git show với đúng commit, tránh nhập nguyên cây nghiên cứu, dữ liệu và outputs.

| Bằng chứng | Có thể dùng | Phần cần kiểm tra |
|---|---|---|
| Java tại src/main/java/vn/utbridora/auth/partner, web-demo/src/components/PortalAssistant.tsx, web-demo/public/partner-network/landing.js | Chat public/portal tách riêng, 6 lượt history từ UI, FAQ, intent TF-IDF, live stats, feedback | Memory theo phiên và tổ chức, nguồn, đính kèm, preview |
| ml/assistant, src/main/resources/assistant, modules/internship/ai | TrainedIntentModel, QA index, task planner, weekly draft, review và Java fallback | Gemini và Ollama dùng cấu hình chung, chưa chứng minh AI V3 tạo nhu cầu trên SHA này |
| modules/cooperation, web-demo/src/modules/cooperation/demand, docs/contracts/t5-demand.openapi.json | DemandInput, DemandValidator, saveDemand và OperationLedger | Thử tài khoản thật trên fixture có học kỳ, danh mục và taxonomy. Tài liệu T5 cũ nói thiếu provider, mã hiện có AcademicCatalogService nhưng vẫn cần dữ liệu |
| files/FileService.java, FileContracts.java, FileUploadPolicy.java | Kiểm quyền và trạng thái CLEAN, CONVERSATION/CHAT_ATTACHMENT | Chưa có purpose riêng cho trợ lý. compose.local.yaml mặc định tắt quét. Cần T1 duyệt binding và scanner |
| ai-service/app và ai-service/model-lock.json | Mẫu FastAPI, validation, X-AI-Token, offline E5 384 chiều | Scope T4 riêng. Không tái sử dụng dữ liệu hay token cho Assistant |
| pom.xml, web-demo/package.json, .github/workflows/verify.yml | Spring Boot 4.1.2/JDK 21, MySQL 8.4, Flyway, React 19, Vite 7, Node 24, CI Python 3.12 | Java 17 và Node 26 trên máy Leader lệch chuẩn, chưa chạy full stack |

## Hậu • feature/ai-finetuning-hau tại 238eda6

Đọc ml/document-reader/api/local_api.py, configs/model_revision.txt, reports/AI07_TEST_REPORT.md và reports/comparison_1797847715057013600.json. Qwen/Qwen2.5-1.5B-Instruct revision 989aa7980e4cf806f80c7fef2b1adb7bc71aa306. Có script QLoRA, adapter, train/validation/test 40/5/5 và /v1/analyze. Lock một inference, bận trả 503. Gói model ngoài repo và biến UTBRIDORA_MODEL_PACKAGE cần kiểm tra trên máy nhận. Điểm 12/20 → 17/20 theo báo cáo, JSON vẫn chờ manual review. Chưa chạy model tại G0.

## Hưng • feature/ai-local-dao-vinh-hung tại 01c0e19

ai-service/ai-local là thư mục. Nhánh thêm 40 file. Đường dẫn dưới đây tính từ V1/AI_Document_Assistant.

- app/document_reader.py chọn parser PDF text, DOCX và TXT. app/chunker.py mặc định 240 ký tự, overlap 40. app/embedding.py dùng bge-m3 qua Ollama 11434/api/embed. app/vector_store.py lưu SQLite theo chunk_id, file_name, page_number, chunk_index, offsets, content, model và vector.
- app/semantic_search.py gọi get_all rồi lọc theo tên. Chưa đủ cho nhiều người. Phải giới hạn tập bản ghi theo scope và phiên bản ở tầng lưu trữ trước xếp hạng. Hai file trùng tên cần hai ID độc lập.
- app/rag_engine.py có rule trích trường, kiểm nguồn/evidence và đường Ollama chat. scripts/demo_ai14_v3.py đã nối /v1/analyze cổng 18092, dùng top 3, min 0.48, ánh xạ DOC001… sang chunk. Mặc định min_score trong semantic_search là -1.0. Giữ ngưỡng theo cấu hình caller và đo lại.
- scripts/auto_report_v8.py có CLI file theo vị trí và chế độ --offline trích trực tiếp. Chạy có AI phải xem api_check.status. local_match khác selected. Tóm tắt tự do toàn văn còn mở.
- V2/AI_Advisory là demo riêng xếp hạng trên dữ liệu giả lập, cổng embedding 11435. Tạm dừng theo README Hưng. Kết quả 97/97 V1 và 33/33 V2 là báo cáo máy Hưng.

## Kiểm tra trực tiếp G0

Trích V1 từ git archive 01c0e19 vào thư mục tạm. Python 3.12 chạy unittest cho test_chunker, test_docx_txt_reader, test_embedding, test_semantic_search, test_vector_store. 64/64 qua. Thiếu pymupdf trong runtime audit nên chưa chạy test_pdf_reader, test_document_reader và test_text_preprocessor. Đây là bộ con, chưa thử Ollama hoặc model thật. Mock G0 có 8 test HTTP loopback qua. Xem PROGRESS trước khi nhận việc.
