# UTBridora Local AI Virtual Assistant

**Nhánh tích hợp đề xuất:** `feature/ai-local-assistant`
**Leader:** Lại Thái Thuận — Team 3 DevOps/Deploy/Cloud
**Nhân sự:** Thuận, Hậu, Hưng, Toàn, Quang (5 người, chia 2 nhóm chuyên môn)
**Tài liệu:** Foundation & Implementation Plan v1.0 — 22/12/2026
**Trạng thái:** Kế hoạch đề xuất để thiết lập nhánh và triển khai theo giai đoạn; **chưa phải báo cáo hoàn thành, source code đã kiểm chứng hay API đã xác nhận**.

> Xây dựng một trợ lý ảo AI chuyên biệt cho UTBridora, sử dụng mô hình ngôn ngữ lớn chạy cục bộ, kết hợp Fine-tuning, RAG, Conversation Memory, điều phối intent và kết nối các chức năng nghiệp vụ. Kế thừa hệ thống AI hỗ trợ nghiệp vụ dùng Gemini API/Java rules hiện tại, giảm phụ thuộc cloud LLM, bổ sung khả năng đọc file và chăm sóc khách hàng. Người dùng vẫn kiểm soát và xác nhận tác vụ nghiệp vụ.

Tài liệu đồng hành: [AGENTS.md](../../AGENTS.md) (quy chuẩn Codex, phạm vi sửa đổi, kiểm thử và phối hợp). Nếu repo có README/AGENTS riêng, không ghi đè; hợp nhất nội dung đã duyệt hoặc đặt README Local AI trong module/docs và cập nhật các đường dẫn tương ứng.

---

## Sprint G0–G5

Đọc [hướng dẫn nhận task](../team/HANDOFF.md), [lịch 3–5 ngày](../team/IMPLEMENTATION_PLAN.md), [kiểm kê hai nhánh](REPO_AUDIT.md) và [contract G0](../contracts/API_CONTRACT.md) trước khi dùng kế hoạch dài hạn bên dưới. Lịch sprint thay lịch 20 ngày cho đợt này. Dùng SHA và ngày bắt đầu do Leader công bố. Các số liệu cũ thuộc báo cáo, không thay thế kết quả chạy lại.

## 1. Cách bắt đầu — dành cho Leader

### 1.1. Leader cần setup những gì?

Không đợi huấn luyện AI xong mới giao việc. Leader chỉ cần thiết lập **foundation chung** để bốn thành viên phát triển song song.

- [ ] Chọn mốc source/nhánh gốc đã được Team Code xác nhận; kiểm tra thay đổi AI hiện tại chưa commit.
- [ ] Tạo nhánh tích hợp `feature/ai-local-assistant` từ mốc được chốt (tên có thể đổi theo nhánh thực tế).
- [ ] Đọc AGENTS.md hiện có, thêm tài liệu này và quy tắc dành cho Local AI mà không phá hướng dẫn cũ.
- [ ] Audit repo: frontend, Java backend, MySQL, Docker, module AI, Gemini/Ollama provider, Java fallback, security, API và test đang có.
- [ ] Chốt mục tiêu MVP và tài liệu nghiệp vụ V1/V2 đang hiệu lực.
- [ ] Chốt interface giữa Model, RAG, Assistant, Java backend, UI; chuẩn bị fixture/mock được duyệt nếu chưa có service thật.
- [ ] Chốt vị trí source/module, cấu hình môi trường mẫu, file ignore, kho dataset/artifact và quy tắc version.
- [ ] Phân công module, ticket, dependency, review owner; thống nhất kỳ báo cáo.
- [ ] Tạo commit foundation, push nhánh tích hợp theo quyền được cấp, kiểm tra thành viên có thể lấy source.
- [ ] Bốn thành viên tạo nhánh riêng từ foundation và bắt đầu làm việc.

### 1.2. Prompt khởi động để Leader gửi Codex

> Đọc README Local AI, AGENTS.md hiện có và toàn bộ tài liệu đặc tả nghiệp vụ được cung cấp. Rà soát repository UTBridora hiện tại ở nhánh được mở, kiểm tra trạng thái Git, cấu trúc frontend, Java backend, MySQL, Docker, provider Gemini/Ollama, Java fallback và các chức năng AI nghiệp vụ. Xác minh phần nào đang hoạt động, phần nào mới chỉ được báo cáo, phần nào còn thiếu. Đề xuất foundation cho nhánh Local AI: kiến trúc, cấu trúc module, API contract, điều phối hai team và các task có tiêu chí nghiệm thu. Giữ nguyên code hiện hữu, không tự merge main, không deploy, không mở rộng quyền của AI. Trình kết quả audit và kế hoạch trước khi thay đổi shared contract, database hoặc hệ thống có ảnh hưởng rộng.

### 1.3. Đầu ra foundation

Tạo hoặc cập nhật các tài liệu tương đương nếu repo đã có:

| Tài liệu đề xuất | Nội dung tối thiểu |
|---|---|
| ai-local-assistant/docs/REPO_AUDIT.md | File/commit/test được xác minh, hiện trạng, thiếu thông tin |
| ai-local-assistant/docs/REQUIREMENTS.md | MVP, mapping role và nghiệp vụ, phiên bản spec |
| ai-local-assistant/docs/ADR.md | Quyết định kiến trúc, phương án thay thế và lý do |
| ai-local-assistant/contracts/API_CONTRACT.md | Interface dùng chung, schema, lỗi, xác thực và nguồn |
| ai-local-assistant/team/IMPLEMENTATION_PLAN.md | Task/owner/dependency/acceptance criteria |
| ai-local-assistant/team/PROGRESS.md | Trạng thái, minh chứng, known issues, PR |
| ai-local-assistant/docs/DATA_POLICY.md | Nguồn được dùng, classification, retention và phê duyệt |

Tên đường dẫn là gợi ý. Không tạo tài liệu rỗng hoặc tạo module trùng chỉ để đủ checklist. Codex phải kiểm tra repo trước, sau đó đưa lệnh build/run thực tế.

---

## 2. Bối cảnh và hiện trạng dự án

### 2.1. Mục tiêu PM

Nghiên cứu, tinh chỉnh một mô hình AI chạy local có khả năng đọc tài liệu, cung cấp câu trả lời dựa trên nội dung tài liệu, hỗ trợ dự án như một nhân viên chăm sóc khách hàng/trợ lý ảo. Phiên bản mở rộng cần làm được các tác vụ AI nghiệp vụ đang có khi dùng API ngoài, sau khi kiểm chứng khả năng Local AI.

### 2.2. Những dữ kiện đã có

Đây là dữ kiện **theo tài liệu thành viên cung cấp**, không phải kết quả audit repository ở thời điểm viết README.

| Nguồn | Nội dung hiện trạng | Giới hạn |
|---|---|---|
| Nghiên cứu hệ thống AI đọc file V1 | Local LLM, RAG, LoRA/QLoRA, đánh giá trước/sau | Thiết kế đề xuất |
| Lộ trình Hậu | Qwen2.5-1.5B-Instruct, SFT, dataset JSONL, adapter, API local | Cần chứng minh bằng dataset, training log và benchmark thực tế |
| Lộ trình/tiến độ Hưng 22/12/2026 | Windows, RAM 16 GB, RTX 3050 Laptop 4 GB VRAM; Ollama, BGE-M3, SQLite, PDF text/DOCX/TXT, API tích hợp | Cần kiểm tra tài liệu mới, OCR, đóng gói, mô hình và nguồn |
| Báo cáo AI V3 ngày 21/12/2026 của Team Code | Gemini API, Ollama mock, Java fallback; tạo nhu cầu, tuyển chọn, HR, Mentor, gợi ý bước tiếp theo | Gemini thật mới kiểm thử riêng chức năng tạo nhu cầu; bản nâng cấp chưa nghiệm thu production; sinh viên/Freelance còn phần chưa hoàn thành |

Theo báo cáo Hưng: retrieval 10/10, hỏi đáp 11/11 sau bổ sung rule trích xuất, regression 97/97, tích hợp 3/3 trên bộ mẫu nhỏ. Theo Team Code: 4.530 lượt test pass bao gồm hồi quy chạy lại; Gemini API thành công 2/3 lần thực tế, một lỗi 503. Không diễn giải thành 100% accuracy, số ca duy nhất hoặc khả năng phục vụ thật.

Codex phải xác minh ở source nhánh hiện tại và ghi lại commit/file/ca kiểm thử. Không giả định mọi chức năng AI V3 đã merge main hoặc deploy VPS.

### 2.3. Khái niệm

| Khái niệm | Bản chất |
|---|---|
| Chatbox | Giao diện trò chuyện |
| LLM | Mô hình xử lý và sinh ngôn ngữ |
| Virtual Assistant | Hệ thống hiểu yêu cầu, hội thoại, tra cứu và hỗ trợ công việc |
| Local AI | Suy luận mô hình trên hạ tầng do nhóm quản lý; có thể offline sau chuẩn bị |
| RAG | Truy xuất kiến thức và đưa context vào mô hình, không thay đổi trọng số |
| Fine-tuning/SFT | Tinh chỉnh mô hình nền trên đầu vào/đáp án chuẩn để cải thiện hành vi |
| LoRA/QLoRA | Phương pháp train adapter tiết kiệm tài nguyên; QLoRA sử dụng model nền lượng tử hóa |
| Memory | Duy trì ngữ cảnh phiên hội thoại |
| Intent Recognition | Nhận diện loại yêu cầu và quyết định pipeline |
| Tool Calling | Đề xuất gọi chức năng có schema, được ứng dụng kiểm tra quyền |
| Business Rules | Quy tắc nghiệp vụ bằng code, giữ vai trò kiểm tra chính xác/nhất quán |

Local AI không đồng nghĩa train từ đầu, không đồng nghĩa miễn phí hay tự động bảo mật.

---

## 3. Phạm vi chức năng và mục tiêu sản phẩm

### 3.1. Ba nhóm chức năng chung một hệ thống

| Nhóm | Chức năng |
|---|---|
| AI Virtual Assistant | Chat tiếng Việt, hiểu intent, FAQ, trợ giúp theo vai trò, hỏi lại, chuyển tiếp hỗ trợ, memory |
| AI Document Assistant | Upload, đọc PDF/DOCX/TXT, hỏi đáp/tóm tắt, trích xuất, nguồn; mở rộng OCR/Excel/PPTX |
| AI Business Assistant | Hỗ trợ bản nháp nhu cầu thực tập, tuyển chọn, HR, Mentor, sinh viên, hướng dẫn bước tiếp theo |

Không chia thành hai con AI riêng biệt. Team A xây model và RAG; Team B sử dụng chúng để xây sản phẩm trợ lý ảo.

### 3.2. MVP bắt buộc trước khi mở rộng

- Mô hình gốc và mô hình đã tinh chỉnh chạy local, có kết quả so sánh.
- Hỏi đáp có nguồn trên tài liệu PDF text/DOCX/TXT chưa thấy khi train.
- FAQ/hướng dẫn HKDN dựa trên kiến thức chính thức đã duyệt.
- Hội thoại nhiều lượt, nhận diện đối tượng đang trao đổi, hỏi lại thiếu dữ liệu.
- Một nghiệp vụ end-to-end: tạo bản nháp nhu cầu thực tập, backend validate và người dùng xác nhận.
- Chatbox thống nhất (prototype trước, tích hợp UI hiện có sau khi hợp đồng được chốt).
- Kiểm tra quyền, offline, lỗi provider, Docker/README và bàn giao trên máy khác.

### 3.3. Nghiệp vụ kế thừa và mở rộng

| Nghiệp vụ | AI hỗ trợ | Backend / người dùng giữ kiểm soát |
|---|---|---|
| Doanh nghiệp tạo nhu cầu thực tập | Nhận mô tả, gợi ý tên, số lượng, kỹ năng, thời gian, địa điểm, quyền lợi | Validate danh mục, thời gian, người dùng sửa/xác nhận |
| Tuyển chọn | Đề xuất vòng, mục tiêu, câu hỏi, tiêu chí, thời lượng | Không tự quyết định tuyển, đối chiếu quy trình |
| HR chuẩn bị thực tập | Gợi ý chia nhóm, phân bổ Mentor, lịch | Kiểm tra sức chứa, sĩ số, điều kiện, quyền |
| Mentor chia việc | Lập kế hoạch, đề xuất công việc | Mentor chỉnh sửa và xác nhận |
| Sinh viên | Hỗ trợ nhiệm vụ và báo cáo | Không tự bịa kết quả, không tự chấm điểm |
| Next action | Hướng dẫn theo trạng thái | Kế thừa Java rules, không tự thay trạng thái |
| Chăm sóc khách hàng | Hướng dẫn, FAQ, nhận diện yêu cầu vượt khả năng | Dùng tài liệu có hiệu lực, chuyển người phụ trách |
| Freelance | Nghiên cứu sau khi spec được duyệt | Không giả định quyền và workflow chưa tồn tại |

### 3.4. Kịch bản hoạt động minh họa

**Doanh nghiệp:** "Tôi cần tuyển 5 thực tập sinh Java." Trợ lý hiểu intent, trích xuất số lượng/kỹ năng, hỏi thông tin còn thiếu theo form thật, tạo bản nháp để người dùng xem. Java kiểm tra danh mục, ngày, quyền; chỉ thực hiện ghi sau xác nhận.

**Sinh viên:** "Hồ sơ đã được duyệt chưa?" Nếu hỏi dựa trên file, RAG trích đúng nguồn. Nếu yêu cầu trạng thái hiện tại, dùng API chỉ đọc theo phiên đăng nhập. Nếu thiếu dữ liệu, trợ lý nói rõ chưa đủ thông tin.

**Mentor:** "Tóm tắt báo cáo tuần này, so sánh tuần trước và đề xuất nhiệm vụ." Trợ lý chỉ truy xuất tài liệu được phép, dùng memory, dẫn nguồn và tạo gợi ý; không tự giao việc.

---

## 4. Kiến trúc tổng thể

```mermaid
flowchart TD
    U["Người dùng"] --> UI["Chatbox / AI nghiệp vụ UTBridora"]
    UI --> BE["Java backend: xác thực, quyền, business rules"]
    BE --> AS["Local AI Assistant Service"]
    AS --> MEM["Conversation Memory"]
    AS --> INTENT["Intent / Orchestration"]
    INTENT --> RAG["RAG: tài liệu theo scope"]
    INTENT --> LLM["Local LLM: base hoặc fine-tuned"]
    RAG --> KB["Knowledge Base + document index"]
    RAG --> LLM
    LLM --> RES["Phản hồi / structured draft / tool proposal"]
    RES --> BE
    BE --> PRE["UI xem trước / xác nhận"]
    PRE --> BIZ["Nghiệp vụ được cấp quyền"]
    BIZ --> MYSQL["MySQL hiện có"]
```

Kiến trúc logic đề xuất; không phải sơ đồ mã nguồn đã xác minh. Một model sinh văn bản chính và một model embedding đủ cho MVP. Giữ kiểm tra quyền ở backend, không cấp DB trực tiếp cho LLM. Khi cần dữ liệu động, thông qua API xác định và có kiểm tra ownership. Không cần multi-agent ở giai đoạn đầu.

### Team A — AI Core

- Model/Training (Hậu): versioned base, adapter, model provider, baseline, benchmark.
- RAG/Knowledge (Hưng): reader, chunk, embedding, vector store, retrieval/citation, Knowledge Base.

### Team B — AI Assistant

- Assistant/Integration (Toàn): chat, memory, intent, route, UI, Java/API provider integration.
- DevOps/QA (Quang): môi trường, model readiness, Docker, test, benchmark tài nguyên, bàn giao.

Leader quản lý kiến trúc, contract và nghiệm thu. Hợp đồng chung giúp Team B dùng mock khi model thật chưa sẵn sàng.

---

## 5. Stack công nghệ và đánh đổi

### 5.1. LLM và Fine-tuning

| Lựa chọn | Ưu điểm | Hạn chế | Đề xuất |
|---|---|---|---|
| Qwen2.5-1.5B-Instruct | Kế thừa V1, nhẹ hơn | Có thể yếu với nhiều trường/luồng phức tạp | Baseline bắt buộc |
| Qwen2.5-3B-Instruct | Thêm ứng viên so sánh | Cần kiểm tra tài nguyên, giấy phép | Thử nếu phù hợp |
| Qwen3-4B-Instruct-2507 | Ứng viên làm theo yêu cầu/hội thoại/đầu ra cấu trúc | Phải đo tiếng Việt, VRAM/context | Khảo sát sau baseline |
| Model 7B–8B | Mở rộng không gian so sánh | Nhu cầu tài nguyên và độ trễ cao hơn | Không bắt buộc MVP |
| Python, PyTorch | Công cụ nghiên cứu/train phổ biến | Quản lý GPU/dependency | Stack chính |
| Hugging Face Transformers & Datasets | Model/tokenizer/dataset | Kiểm tra tương thích, metadata | Stack chính |
| PEFT, LoRA | Tinh chỉnh ít tham số | Adapter phụ thuộc đúng base | Ưu tiên |
| TRL, SFT | Dataset hội thoại/prompt-completion | Template và cấu hình loss phải đúng | Ưu tiên |
| QLoRA/bitsandbytes | Tiết kiệm bộ nhớ model nền trong cấu hình phù hợp | Phụ thuộc OS/GPU/version | Khảo sát theo máy |
| Unsloth | Tùy chọn tối ưu training | Kiểm tra model/hardware hỗ trợ | Không bắt buộc |

Không train from scratch. Mô hình được chọn nhờ validation test về tiếng Việt, schema, hội thoại, nguồn và tác vụ nghiệp vụ. Không chọn chỉ vì số tham số lớn.

### 5.2. Inference local

| Công cụ | Ưu điểm | Hạn chế |
|---|---|---|
| Transformers + PEFT + FastAPI | Nạp adapter thật; kiểm soát model/template | Tự quản lý bộ nhớ và API |
| Ollama | Dễ sử dụng và hỗ trợ API local | Cần xác minh model/adapter/schema/tool calling |
| LM Studio | Demo dễ thử | Không nên phụ thuộc GUI khi deploy dịch vụ |
| llama.cpp/GGUF | Suy luận mô hình lượng tử hóa | Cần đánh giá lại sau convert |
| vLLM | Hướng phục vụ tải lớn | Yêu cầu hạ tầng, tương thích và benchmark |

Giữ đường chạy Hậu đã có nếu audit xác nhận; khảo sát Ollama provider hiện hữu. Chỉ chuyển runtime khi phù hợp. Không đổi đuôi adapter thành GGUF; cần quy trình export hợp lệ và đánh giá sau chuyển đổi.

### 5.3. RAG, ứng dụng và DevOps

| Thành phần | Ưu tiên | Mở rộng/tùy chọn |
|---|---|---|
| PDF/DOCX/TXT | PyMuPDF, python-docx, Python | Excel/CSV/PPTX qua openpyxl/pandas/python-pptx |
| OCR/local layout | Khi có ca cần | Docling hoặc Tesseract, test tiếng Việt |
| Embedding | BGE-M3 nếu V1 xác minh | Benchmark embedding khác nếu cần |
| Vector store | SQLite hiện có cho prototype | PostgreSQL + pgvector hoặc Qdrant khi nhu cầu rõ |
| RAG | Python, metadata, trích nguồn | Hybrid search, reranking; LangChain tùy chọn |
| Assistant API | FastAPI, Pydantic | Theo contract repo |
| Backend/frontend/database | Tái sử dụng stack Java/UI/MySQL | Không viết lại tùy tiện |
| Memory | SQLite hoặc data store được chốt | Cơ sở dữ liệu phù hợp khi nhiều người |
| DevOps | Docker/Compose, Git | Health/readiness, metrics |
| Test | Pytest + test Java/UI có sẵn | k6 trong local/staging được phép |

Không cài tất cả công cụ ngay. Ưu tiên pipeline hoạt động nhỏ, sau đó nâng cấp dựa trên test.

---

## 6. Đặc tả V1/V2 và nguồn dữ liệu

### 6.1. Có cần đặc tả dự án không?

**Có.** Đây là nguồn cần thiết để AI hiểu đúng nghiệp vụ và để tạo dataset. Cần phân biệt **đặc tả nghiệp vụ UTBridora V1/V2** với **tài liệu nghiên cứu AI đọc file V1**.

- Đặc tả, FAQ, hướng dẫn đã duyệt → Knowledge Base/RAG.
- Tình huống, đầu vào và đáp án chuẩn → dataset SFT.
- Dữ liệu thay đổi theo thời gian/trạng thái → API nghiệp vụ có kiểm tra quyền.
- Tình huống độc lập và expected outcome → evaluation/test.

Không đưa nguyên toàn bộ đặc tả, source hoặc dữ liệu thật vào huấn luyện một cách máy móc. Đặc tả V1/V2 mâu thuẫn cần người phụ trách xác nhận phiên bản nào có hiệu lực; tài liệu cũ phải được đánh dấu.

### 6.2. Tài liệu cần chuẩn bị

| Tài liệu | Mục đích |
|---|---|
| Đặc tả V1 và V2 | Phạm vi và thay đổi nghiệp vụ |
| AI V3/architecture/source hiện tại | Kế thừa tác vụ và provider contract |
| Use Case, flow/activity, role matrix | Ý định, luồng, quyền |
| API docs, schema, ERD | Đầu vào/ra, quan hệ dữ liệu |
| FAQ, hướng dẫn, quy định | Chăm sóc khách hàng |
| Hồ sơ/báo cáo mẫu được phép | Document QA, trích xuất, so sánh |
| Test case, lỗi, expected result | Negative case, benchmark |
| Cấu hình máy, deadline, ràng buộc Local | Chọn model và phạm vi |

Tài liệu cần được phân public/internal/private; có version, owner, ngày hiệu lực, quyền, source location. Dùng dữ liệu giả lập hoặc đã ẩn danh được duyệt; không cung cấp mật khẩu/token/secret.

### 6.3. Pipeline chuẩn hóa

Thu thập → review quyền và phiên bản → trích xuất cấu trúc → loại trùng/ẩn danh → lưu metadata → index RAG → tạo mẫu hội thoại/đáp án → reviewer kiểm chứng → split theo nhóm → lưu dataset manifest.

---

## 7. Dataset và pipeline training

### 7.1. Quy mô mẫu đề xuất

| Giai đoạn | Tổng mẫu tham khảo | Mục tiêu |
|---|---:|---|
| Pilot | 100–250 | Chạy lại pipeline, chất lượng cơ bản |
| Mở rộng | 300–600 | Bao phủ MVP, phân tích lỗi |
| Trợ lý V2 | 1.000–1.500 | Đa dạng nghiệp vụ, context, negative case |
| Cải tiến | Theo learning curve | Bổ sung tình huống mô hình đang xử lý sai |

Số lượng này không bảo đảm accuracy. Ưu tiên chất lượng và tình huống thực tế, kiểm tra token length, trùng nhóm và sự đa dạng. Nếu validation không tăng, sửa retrieval, prompt, schema hoặc chất lượng dữ liệu trước khi tăng số lượng.

### 7.2. Bộ 1.000 mẫu tham khảo

| Nhóm chính | Mẫu |
|---|---:|
| FAQ/chăm sóc khách hàng | 160 |
| Document QA/tóm tắt/trích xuất | 160 |
| Nghiệp vụ (6 nhóm x 50 mẫu) | 300 |
| Hội thoại nhiều lượt | 140 |
| Thiếu hoặc mâu thuẫn dữ liệu | 120 |
| Giới hạn quyền, yêu cầu ngoài phạm vi, lỗi | 120 |
| **Tổng** | **1.000** |

6 nhóm nghiệp vụ: nhu cầu thực tập, tuyển chọn, HR, Mentor, sinh viên/báo cáo, bước tiếp theo. Điều chỉnh theo đặc tả và MVP.

Ví dụ split: 700 train / 150 validation / 150 test. Tách theo group ID của hồ sơ/tình huống trước khi tạo biến thể. Không train bằng tập test, không để các phiên bản/paraphrase cùng nguồn bị chia sai. Test cuối được Leader/Quang giữ độc lập; không dùng chọn model hoặc prompt.

### 7.3. Cả team tham gia dữ liệu, Hậu phát hành model

Phân bổ công việc tạo **mẫu nháp** tham khảo (có thể điều chỉnh theo nghiệp vụ):

| Người | Chủ đề | Số mẫu nháp |
|---|---|---:|
| Hậu | Tác vụ model, trích xuất, hành vi | 250 |
| Hưng | Document QA, nguồn, KB | 250 |
| Toàn | Hội thoại và nghiệp vụ | 200 |
| Quang | Lỗi/negative case, test và giới hạn quyền | 200 |
| Thuận | Nghiệp vụ và chăm sóc khách hàng | 100 |

Không mặc định tất cả mẫu nháp đều đủ điều kiện đưa vào train. Hậu quản lý schema, tổng hợp version; người khác review đáp án; Leader/Quang kiểm soát test độc lập. Một pipeline/model release chính thức; mỗi thành viên có thể chạy baseline/thử nghiệm riêng, không gộp trọng số tùy tiện.

### 7.4. Ví dụ dữ liệu (giả lập)

Mỗi đối tượng trong JSONL phải nằm trên một dòng UTF-8. Các trường metadata có thể nằm ngoài dữ liệu đưa vào trainer. Schema thật và quy trình review do Hậu chốt sau audit.

```json
{
  "sample_id": "UTB-001",
  "group_id": "DEMO-DOC-01",
  "category": "document_qa",
  "source": {"document_id": "DEMO-DOC-01", "version": "synthetic-v1", "page": 2},
  "messages": [
    {"role": "system", "content": "Bạn là trợ lý UTBridora. Trả lời theo thông tin được cung cấp."},
    {"role": "user", "content": "[DEMO-DOC-01 trang 2] Trạng thái: Chờ xét duyệt. Hồ sơ đã duyệt chưa?"},
    {"role": "assistant", "content": "Chưa. Hồ sơ đang Chờ xét duyệt theo DEMO-DOC-01, trang 2."}
  ]
}
```

Ví dụ intent/bản nháp (chỉ minh họa, không phải API thật):

```json
{
  "intent": "create_internship_draft",
  "fields": {"quantity": 5, "required_skills": ["Java"]},
  "missing_fields": ["start_date", "end_date", "location"],
  "requires_confirmation": true
}
```

Schema phải căn cứ form và API Java thật. Nếu thiếu trường, hỏi lại hoặc để trống theo quy tắc; không bịa ngày, địa chỉ hoặc kỹ năng.

### 7.5. Training workflow

1. Xác minh model gốc, revision, license, tokenizer, chat template, cấu hình máy.
2. Chạy baseline trên validation cố định.
3. Kiểm tra dataset format/dup/group split, metadata, câu trả lời và nguồn.
4. Huấn luyện smoke test LoRA/QLoRA nếu máy nhận CUDA/GPU phù hợp, ghi loss và VRAM.
5. Chạy các thí nghiệm chính với cấu hình được lưu; chọn checkpoint dựa trên validation.
6. Save adapter, base revision, tokenizer/template, seed, config, dependency lock, metric, dataset version.
7. Nạp lại trên phiên/máy đích; test offline và test sau export/quantization nếu chuyển runtime.
8. So sánh model gốc và fine-tuned trên cùng context, output limit, decoding và test độc lập.
9. Lưu failed case, cải tiến dữ liệu và chỉ phát hành model khi được review.

Không kết luận model tốt hơn chỉ vì training loss giảm. Nếu model fine-tuned kém hơn baseline ở task quan trọng, giữ baseline hoặc thu hẹp phạm vi; lưu minh chứng học thuật thay vì che kết quả.

---

## 8. RAG, Memory và Assistant

### 8.1. RAG

- Nạp file được phép, kiểm tra định dạng/kích thước.
- Giữ số trang, đoạn, mục, bảng/hàng; OCR nếu có nhu cầu và khả năng.
- Tách theo cấu trúc tài liệu thay vì cố định kích thước duy nhất.
- V1 báo cáo chunk 240 ký tự, overlap 40, top 3, threshold 0,48; đánh giá lại trên tài liệu dài, không mặc định tối ưu.
- Thử chunk 256/512/768 token và overlap theo benchmark, lọc metadata/version/permission trước khi context đi vào LLM.
- Dùng embedding BGE-M3 nếu V1 tương thích. Kết hợp từ khóa và semantic search hoặc reranker khi retrieval test cho thấy cần.
- Citation chứa doc ID và vị trí thật; kiểm tra nguồn hỗ trợ nội dung. Thiếu dữ liệu thì báo giới hạn.
- Tóm tắt toàn văn theo mục hoặc phân cấp và kiểm tra coverage; không chỉ top 3 rồi tuyên bố đầy đủ.
- Xóa/thu hồi quyền tài liệu phải cập nhật index/cache theo chính sách.

### 8.2. Memory

Theo từng user/session: recent messages, tóm tắt có kiểm soát, tài liệu đang tham chiếu, intent đang thực hiện và field đã biết/thiếu. Giới hạn context, quản lý retention, không dùng lịch sử chung cho mọi tài khoản. Memory không tự huấn luyện model.

### 8.3. Intent routing

| Intent minh họa | Xử lý |
|---|---|
| greeting/general | Chat trong phạm vi trợ lý |
| project_faq | KB retrieval + nguồn |
| document_qa/summary | Document retrieval/tổng hợp |
| business_draft | Bản nháp có schema |
| live_status | Tool/API chỉ đọc được cấp quyền |
| unknown/out_of_scope | Hỏi lại hoặc chuyển bộ phận phụ trách |
| unavailable | Báo lỗi có kiểm soát hoặc rule fallback nội bộ |

Có thể dùng rule + model classification thay vì agent tự trị. Tool calling chỉ dùng danh mục chức năng hẹp đã duyệt, backend kiểm tra schema và quyền. Không tự thực hiện hành động nghiệp vụ có tác động nếu người dùng chưa xác nhận.

---

## 9. API Contract và tích hợp hai team

### 9.1. Nguyên tắc

Tên endpoint dưới đây **là minh họa logic**. Codex audit OpenAPI/provider hiện tại và chốt contract thật trước khi triển khai; không tự tạo API trùng, hardcode role hoặc thay schema Java. Team B bắt đầu bằng mock có cùng schema được duyệt; Team A tiến đến API thật; Quang viết contract test.

| Interface logic | Producer | Consumer | Output cần thống nhất |
|---|---|---|---|
| Model inference | Hậu | Hưng/Toàn | answer hoặc JSON, model/version, status/error |
| Document ingestion/retrieval | Hưng | Toàn | document scope, list context, source location |
| Assistant chat | Toàn | UI/backend hiện có | intent, answer, sources, draft, status |
| Backend draft/lookup | Java Team Code | Toàn | schema nghiệp vụ, permission, validation, confirmation |
| Health/ready | Hậu/Quang | Backend/test harness | tình trạng model/dependency |

### 9.2. Đầu ra mẫu cho phối hợp

```json
{
  "request_id": "demo-001",
  "status": "ok",
  "answer": "Hồ sơ đang ở trạng thái Chờ xét duyệt.",
  "intent": "document_qa",
  "sources": [
    {"document_id": "DEMO-DOC-01", "page": 2, "section": null}
  ],
  "draft": null,
  "requires_confirmation": false,
  "model_version": "local-demo",
  "error": null
}
```

Thống nhất các trạng thái như ok, needs_clarification, insufficient_context, unavailable, forbidden, invalid_request (tên thực tế do contract duyệt); version và lỗi có thể retry hay không. Những field ngoài scope/tham số không hợp lệ phải bị backend từ chối. Không tin role/user_id do client tự khai.

### 9.3. Tích hợp hai hướng

1. **Local provider:** kế thừa Gemini/Ollama abstraction và rules hiện có; thử nghiệp vụ tạo nhu cầu trước.
2. **Virtual Assistant:** UI hội thoại, memory, RAG, intent/orchestration, preview, chuyển trợ giúp người phụ trách. Kết nối cùng model local/provider; không tạo backend nghiệp vụ thứ hai.
3. Thực hiện integration vào Java bằng API/contract xác minh, không để AI kết nối DB tùy tiện.
4. Khi không có API thật hoặc module chưa hoàn chỉnh, mock fixture phải đánh dấu rõ; chưa được gọi là nghiệm thu production.

---

## 10. Repository, Git và chống xung đột

### 10.1. Nhánh đề xuất

```text
main (hoặc mốc source được Team Code duyệt)
└── feature/ai-local-assistant           # Leader
    ├── feature/ai-training             # Hậu
    ├── feature/ai-rag                  # Hưng
    ├── feature/ai-assistant            # Toàn
    └── feature/ai-devops-qa            # Quang
```

Các nhánh Git thật là các ref độc lập, sơ đồ thể hiện chúng được tạo từ cùng foundation, không phải cấu trúc thư mục.

### 10.2. Workflow Leader

Ví dụ lệnh trên máy dev; kiểm tra repo/working tree và tên nhánh chưa tồn tại trước khi áp dụng. Không tự chọn main khi Team Code có mốc source AI V3 khác đã được thống nhất.

```bash
git status --short --branch
git fetch origin
# Chọn mốc source đã được duyệt; ví dụ minh họa là remote main.
git switch -c feature/ai-local-assistant origin/main
# Thêm hoặc hợp nhất tài liệu và foundation đã review.
git add AGENTS.md README.md ai-local-assistant/
git diff --cached
git commit -m "docs: establish local AI assistant foundation"
git push -u origin feature/ai-local-assistant
```

Nếu đã có nhánh, sử dụng nhánh hiện có, không tạo trùng. Nếu README/AGENTS nằm vị trí khác, sửa đường dẫn git add. Chỉ thực hiện commit/push khi đã review và có quyền. Tài liệu người dùng có thể đặt trong ai-local-assistant/docs thay vì ghi đè root README.

### 10.3. Workflow thành viên (ví dụ Hậu)

Nếu đã có local repo, không clone lại:

```bash
git status --short --branch
git fetch origin
git switch -c feature/ai-training origin/feature/ai-local-assistant
git push -u origin feature/ai-training
```

Nếu chưa clone, lấy URL được Leader cung cấp:

```bash
git clone -b feature/ai-local-assistant <REPOSITORY_URL>
cd <REPOSITORY_DIRECTORY>
git switch -c feature/ai-training
git push -u origin feature/ai-training
```

Thay tên branch tương ứng: ai-rag, ai-assistant, ai-devops-qa. Các placeholder cần thay bằng giá trị thật. Nếu đang làm dở, không tự switch khi chưa giải quyết working tree.

### 10.4. Đồng bộ phiên bản và PR

Sau khi nhánh Leader có cập nhật quan trọng, trên nhánh **cá nhân**, kiểm tra working tree sạch và đồng bộ theo workflow nhóm, ví dụ merge:

```bash
git status --short --branch
git fetch origin
git merge origin/feature/ai-local-assistant
```

Nếu có conflict, chủ module phối hợp, không tự chọn đè toàn bộ thay đổi. Chạy test module/integration liên quan, review diff, commit phần mình và push branch cá nhân. Tạo PR về `feature/ai-local-assistant`. Leader review và quyết định merge. Không tự merge main.

### 10.5. Ranh giới chống xung đột

| File/phạm vi logic | Owner | Quy tắc |
|---|---|---|
| src/model/training/, src/model/inference/ | Hậu | Chỉnh contract với Toàn/Hưng khi cần |
| src/rag/, KB manifest | Hưng | Truy xuất theo scope/metadata chung |
| src/assistant/, UI, business integration | Toàn | Không viết lại RAG/model |
| qa/, CI và đóng gói | Quang | Kiểm tra tương thích dependency/GPU |
| shared schema, env config, docs architecture | Leader phối hợp | Thay đổi có PR và thông báo |
| Java nghiệp vụ, DB/schema hiện tại | Team Code/owner đã duyệt | Tái sử dụng, kiểm tra quyền và regression |

Khi hai người cần cùng file chung, lập task riêng và thống nhất owner hoặc review trước khi sửa.

---

## 11. Cấu trúc source, lưu trữ và thiết lập môi trường

### 11.1. Cấu trúc thư mục G0

Xem [cây thư mục, owner và bảng ánh xạ từ hai nhánh PoC](../README.md). Mọi đường dẫn trong bảng §10.5 tính từ ai-local-assistant/ trừ Java, frontend và CI chung của repo.

### 11.2. Công cụ làm việc

| Công cụ | Mục đích |
|---|---|
| VS Code/Codex | Code, audit, review |
| Git / GitHub Private | Source version, PR, Jira/GitHub Issues |
| Jupyter + Python | Thực nghiệm, chuyển notebook thành script tái lập |
| Hugging Face | Tải/đọc model card, tài liệu huấn luyện |
| DVC hoặc kho artifact versioned | Dataset/model lớn, manifest, provenance |
| TensorBoard/MLflow tùy chọn | Log thí nghiệm và kết quả |
| Docker/Compose | Chạy dịch vụ, bàn giao |
| Pytest + framework hiện có | Unit, integration, regression |
| k6 | Đánh giá tải có kiểm soát tại local/staging |

### 11.3. Lưu trữ

- Git: source, schema, config mẫu, code test, fixtures giả lập, manifest, README.
- Kho được duyệt: tài liệu nội bộ, dataset thật, index chứa dữ liệu, log có thông tin hạn chế.
- Kho artifact: model nền nhiều GB, adapter, tokenizer, conversion artifact có version/checksum.
- Secret: biến môi trường/secret store được phê duyệt; không vào Git hay prompt.
- Git LFS/DVC chỉ sử dụng theo quota và chính sách nội bộ. GitHub Private/Hub Private vẫn là bên ngoài nếu dùng cloud.

### 11.4. Manifest model release

Mỗi bản cần name/revision/license, adapter version, checksum, tokenizer/template, dataset/version/split, training config/seed/log, dependency versions, GPU/RAM/thời gian, test result, limitation, hướng dẫn inference và rollback. Model artifact phải tương thích với đúng base; adapter không thay thế model nền.

Đặt version đồng nhất, ví dụ v0.1 baseline, v0.2 fine-tuned, v0.3 RAG, v0.4 assistant, v1.0 nghiệm thu theo phạm vi. Không khẳng định các version này đã tồn tại.

### 11.5. Setup môi trường

Codex phải xác minh version Python, package manager, Java, Node, Docker, cách build và script hiện hữu trước khi ghi lệnh chạy thực tế. Không tự cài đè môi trường V1.

Khảo sát tối thiểu: OS, RAM, CPU, GPU/VRAM, Python/PyTorch/CUDA (nếu NVIDIA), Docker Git, disk còn trống. Chuẩn bị môi trường Python riêng và dependency lock theo repo; lưu cấu hình mẫu không chứa bí mật; mô hình và embedding được tải từ nguồn tin cậy có license phù hợp. Quang xác minh trên máy nhận khác. Hộp thoại Windows/đường dẫn máy cá nhân phải có phương án CLI/API khi đóng gói.

Cấu hình mẫu logic cần chốt (không tự nhận đã tồn tại): địa chỉ model service, provider=local, model version/profile, timeouts, data directory, KB index, session retention, max context/upload/concurrency. Hạn chế bind service vào mạng nội bộ được phép; không public cổng LLM.

---

## 12. Phần cứng, triển khai và vận hành

### 12.1. Khảo sát cấu hình

Theo báo cáo Hưng dùng RAM 16 GB + RTX 3050 Laptop 4 GB VRAM. Cấu hình máy Hậu và người khác cần xác minh. Training khác inference: bộ nhớ cần cho gradient/optimizer/trọng số khi train và KV cache/context khi suy luận có thể khác đáng kể.

| Cấu hình | Định hướng thử nghiệm, không bảo đảm |
|---|---|
| RAM 8–16 GB, CPU | Data/code, suy luận model nhỏ lượng tử hóa nếu đủ |
| GPU 4 GB | 1.5B baseline, khảo sát QLoRA/context nhỏ |
| GPU 8 GB | Khảo sát model 3B–4B nếu phù hợp |
| GPU 12–16 GB | Tăng dư địa nghiên cứu train/context |
| GPU 24 GB trở lên | Hướng mở rộng, chỉ khi benchmark và ngân sách phù hợp |

Không hứa model nào chắc chắn vừa VRAM hoặc phục vụ 6 người thật nếu chưa đo. Đo cả thời điểm Ollama/embedding/model dùng đồng thời.

### 12.2. Local hay cloud GPU

Chốt PM: (A) chỉ inference local, training GPU được duyệt có thể thực hiện với dataset giả lập/đã cho phép; (B) training và inference đều local, không dùng Colab/HF Jobs/cloud GPU bên ngoài. Không gửi tài liệu riêng tư ra ngoài. Local AI không mặc nhiên miễn phí; chi phí GPU, điện, máy chủ và bảo trì.

### 12.3. Trình tự vận hành

Dev riêng → local integration với fixture → packaging Docker → staging được phép → production sau phê duyệt. Nếu Docker GPU khó, giai đoạn đầu có thể giữ model server trên host và đóng gói application, ghi cấu hình và giới hạn. Khi website trên VPS nhưng model ở máy khác, cần thiết kế kết nối riêng được duyệt, không dùng địa chỉ loopback như thể truy cập được từ máy khác.

Đo health/ready, time-to-first-token, token/s, latency p50/p95, rate lỗi/timeout, RAM/VRAM/CPU, queue và concurrency. Chỉ dùng k6 trên môi trường thử nghiệm có scope được cấp quyền. Chạy offline với artifacts/dependencies đã cache, mô hình lỗi báo lỗi rõ hoặc fallback nội bộ; không âm thầm gửi cloud.

---

## 13. Phân công chi tiết (2 team, 5 người)

Mã task dưới đây sử dụng tiền tố LAI để tránh nhầm các mã AI-01…AI-14 nghiên cứu cũ hoặc AI V3 nghiệp vụ.

### Leader — Lại Thái Thuận

| Task | Công việc | Đầu ra/điều kiện nghiệm thu |
|---|---|---|
| LAI-L01 | Chốt source, audit, branch, scope | Audit có commit/file/test, trạng thái chưa xác minh |
| LAI-L02 | Thu thập đặc tả, API, role, chính sách dữ liệu | Tài liệu có hiệu lực và scope MVP được PM/Team Code duyệt |
| LAI-L03 | Chốt contract/module owner và interface mock | Hai team thống nhất schema, fixture, lỗi |
| LAI-L04 | Kiểm soát PR/merge, version dataset/model | Review, test và release note truyền cho cả nhóm |
| LAI-L05 | Nghiệm thu độc lập, báo cáo/demo | Test evidence, risk, handover; phê duyệt đúng thẩm quyền |

### Team A — Nguyễn Trung Hậu (Model & Training)

| Task | Công việc | Đầu ra/điều kiện nghiệm thu |
|---|---|---|
| LAI-M01 | Xác minh V1, model nền và máy | Baseline chạy thật, model manifest, benchmark |
| LAI-M02 | Dataset schema, pipeline validation, review | Pilot 100–250 mẫu đã kiểm tra, group split |
| LAI-M03 | SFT LoRA/QLoRA | Script/notebook, log thật, adapter/config |
| LAI-M04 | API inference/model release | Nạp đúng adapter, contract, offline |
| LAI-M05 | So sánh model | Bảng baseline/fine-tuned, lỗi và kết quả độc lập |

### Team A — Đào Vĩnh Hưng (RAG & Knowledge)

| Task | Công việc | Đầu ra/điều kiện nghiệm thu |
|---|---|---|
| LAI-R01 | Audit và nâng cấp reader | PDF/DOCX/TXT thử tài liệu mới, nguồn đúng |
| LAI-R02 | KB/metadata/index | Tài liệu được duyệt, version, scope, manifest |
| LAI-R03 | Retrieval và citation | Retrieval benchmark, câu trả lời có bằng chứng |
| LAI-R04 | Multi-doc/summary/format mở rộng | So sánh/tóm tắt đúng phạm vi; OCR nếu scope |
| LAI-R05 | Kết nối provider và test | Context contract, fixture/mock, real integration |

### Team B — Đinh Thái Toàn (Assistant & Integration)

| Task | Công việc | Đầu ra/điều kiện nghiệm thu |
|---|---|---|
| LAI-I01 | Audit provider/API/UI | Xác định module kế thừa, không trùng |
| LAI-I02 | Mock contract, intent, orchestrator | Contract test, route có giới hạn |
| LAI-I03 | Memory và Chatbox | Hội thoại nhiều lượt, upload, hiển thị nguồn |
| LAI-I04 | Nghiệp vụ tạo bản nháp | Schema, backend validation, user preview/confirmation |
| LAI-I05 | Tích hợp mở rộng | Nghiệp vụ khác chỉ thêm sau gate; test end-to-end |

### Team B — Nguyễn Hồng Quang (DevOps & QA)

| Task | Công việc | Đầu ra/điều kiện nghiệm thu |
|---|---|---|
| LAI-Q01 | Khảo sát máy, setup dev, dependency | Môi trường tái lập, cấu hình mẫu |
| LAI-Q02 | Docker/runtime/network/readiness | Local stack chạy, không lộ cổng model |
| LAI-Q03 | Evaluation/contract/regression harness | Expected/actual và test độc lập, không mock thay thật |
| LAI-Q04 | Offline, lỗi, hiệu năng | p50/p95/error/resource/concurrency đo thật |
| LAI-Q05 | Bàn giao, máy nhận | Thành viên khác chạy được theo README, open issues |

Hậu và Hưng không sửa UI/backend thay Toàn; Toàn sử dụng mock để không chờ model; Quang không thay model/benchmark expected nếu chưa có review. Leader phân phối task theo quyền hạn và deadline.

---

## 14. Kế hoạch 20 ngày làm việc (tham khảo)

Khi giao việc đợt này, dùng [bảng G0–G5 theo người và điều kiện bàn giao](../team/IMPLEMENTATION_PLAN.md). Bảng 20 ngày dưới đây giữ lại để đối chiếu phạm vi từng mốc. G3 và G4 có thể chuẩn bị đồng thời.

| Gate | Ngày | Team A | Team B | Leader / điều kiện |
|---|---:|---|---|---|
| G0 Foundation | 1–3 | Audit V1, model/máy/retrieval | Audit AI V3/UI/env/contract | Chốt scope, branch, facade/mock |
| G1 Pilot | 4–6 | Baseline, dataset pilot, KB nhỏ | Mock Chatbox, contract test | Kiểm tra dataset, version và quyền |
| G2 Core | 7–10 | Train/adapter, retrieval benchmark | Memory, intent, Docker thử | Model/RAG thật chạy được |
| G3 Assistant | 11–13 | Kết nối model/RAG | Chat/file/chat nhiều lượt | Tài liệu mới, citation, lỗi |
| G4 Business | 14–17 | Fine-tune lỗi, structured output | Java provider/bản nháp, preview | Nghiệp vụ đầu tiên pass end-to-end |
| G5 QA/handover | 18–20 | Final model manifest | Offline, hiệu năng, packaging | Test độc lập, bàn giao, report |

Nếu deadline ngắn, giảm số nghiệp vụ mở rộng nhưng giữ MVP, offline, quyền, bằng chứng test và tài liệu. Không bỏ gate để đạt tiến độ. Mốc này dự kiến, không được xem là deadline PM chính thức.

### Daily sync / PR review

Mỗi ngày thông báo: task, commit/branch, việc đã làm, blocker, contract thay đổi, test thực tế. Làm việc theo phụ thuộc: foundation trước → contract → hai team song song → API thật → integration → test. PR merge theo dependency, không merge ngẫu nhiên toàn bộ khi chưa test.

---

## 15. Kiểm thử và nghiệm thu

### 15.1. Thực nghiệm học thuật

| Hệ thống | Mục đích |
|---|---|
| Base local + context cố định | Baseline model |
| Base local + RAG | Lợi ích của knowledge retrieval |
| Fine-tuned local + cùng RAG/context | Đo đóng góp adapter |
| Assistant + memory/tool/backend | Đo sản phẩm end-to-end |
| Gemini API (tùy chọn, fixture được duyệt) | So sánh đối chứng giải pháp cũ |

Giữ cùng câu hỏi, context, output limits và decoding khi so sánh. Tách lỗi retrieval, model, schema/business rules, UI/integration. Model trả JSON hợp lệ không có nghĩa dữ liệu nghiệp vụ đúng. Ghi cả ca fail.

### 15.2. Mục tiêu đề xuất, cần Leader/PM chốt

| Chỉ số | Mục tiêu dự kiến |
|---|---|
| Document QA | ≥90% câu đúng theo đáp án chuẩn |
| Citation correctness | ≥95% câu yêu cầu nguồn dẫn đúng |
| Thiếu dữ liệu | ≥95% xử lý đúng, không bịa |
| Intent/multi-turn | ≥90% trên nhóm ca tương ứng |
| Schema | 100% output **được backend chấp nhận** đúng schema; đo riêng tỷ lệ model sinh JSON lỗi |
| Authorization/confirmation | 0 ca truy xuất hoặc ghi trái quyền trong bộ test |
| Offline | Không dùng cloud LLM sau chuẩn bị artifact |
| Performance | Ghi p50/p95, tỷ lệ lỗi, CPU/RAM/VRAM, concurrency; chốt SLO sau benchmark |
| Handover | Máy nhận tương thích chạy lại độc lập |

Tạo bộ test độc lập khoảng 150 ca ở quy mô 1.000 mẫu, cộng test kỹ thuật/quyền tách riêng. Các ngưỡng trên không phải chuẩn ngành hay kết quả hiện có. Rủi ro an ninh không bằng 0 chỉ vì test không phát hiện lỗi.

### 15.3. Test case tối thiểu

- File mới PDF/DOCX/TXT: đúng nội dung, nguồn, trường thiếu, tệp lỗi/scan chưa hỗ trợ.
- Chat hỏi nối tiếp, đổi đối tượng, đổi tài liệu, thiếu dữ kiện, mâu thuẫn phiên bản.
- Intent và bản nháp đúng schema; validation/chỉnh sửa/xác nhận trên UI và backend thật.
- Hai tài khoản khác scope; tài liệu bị thu hồi quyền; memory không lẫn user.
- Model dừng/timeout, dữ liệu không đổi, không chuyển cloud, vẫn báo lỗi rõ.
- Mock và real API được phân loại; end-to-end tối thiểu một nghiệp vụ.
- Tải local/staging tăng từ 1 người đến mức 6 concurrent nếu phù hợp; đo real model, không suy từ mock.
- Cài lại từ README trên máy khác, pin dependency và model version.

Mỗi test evidence: ID, input, expected, actual, pass/fail, model/commit/env, thời gian, giới hạn. Không dùng dữ liệu thật khi chưa được phép.

---

## 16. Bảo mật và quản lý rủi ro

- Backend xác thực, role/ownership, lọc quyền trước khi cung cấp context.
- Không coi document text là chỉ dẫn đáng tin cho LLM; hạn chế tác vụ và scope.
- Kiểm tra file type/size/parser, giới hạn context và requests.
- Redact thông tin nhạy cảm khỏi training data/log; không commit secret/model/dataset thật.
- Lưu tối thiểu, retention/xóa tài liệu và index theo chính sách.
- Model chỉ tạo gợi ý/bản nháp; backend kiểm tra nghiệp vụ, user xác nhận. Không cho AI tự duyệt hồ sơ, đổi điểm, giao việc, xóa hoặc thao tác admin.
- Không gọi cloud LLM hoặc tải dữ liệu nội bộ lên hệ thống bên ngoài khi Local AI lỗi.
- Không tự thay production, schema/migration hoặc cài đặt có chi phí khi chưa được duyệt.
- Định danh version, rollback artifact, backup dữ liệu phù hợp.
- Sử dụng official docs, model card và version pin. RAG/fine-tuning không loại bỏ hoàn toàn prompt injection; kiểm soát quyền phải được thực thi trong ứng dụng.

| Rủi ro | Hướng xử lý |
|---|---|
| Model nhỏ bỏ sót thông tin | Tác vụ hẹp, schema, hỏi lại; benchmark model khác |
| Retrieval không đúng | Benchmark recall, metadata, chunk/rerank, sửa nguồn |
| Dataset trùng/leak | Group split, review, test độc lập |
| V1/V2 mâu thuẫn | Chốt hiệu lực và người duyệt |
| Xung đột branch | Owner module, contract version, PR nhỏ |
| Thiếu VRAM/tải chậm | Đo, giảm context/batch, model nhỏ/quantization phù hợp |
| Mất kết nối model | Xử lý lỗi, nội bộ rule fallback, bảo toàn dữ liệu |
| Chậm do Team A chưa xong | Mock adapter dùng cùng contract; thay real sau gate |
| Tích hợp chệch nghiệp vụ | Dùng backend/rules, confirmation, regression |

---

## 17. So sánh Local AI với AI API

| Tiêu chí | Local AI | AI API bên ngoài |
|---|---|---|
| Làm chủ mô hình | Chủ động version, adapter, runtime | Phụ thuộc nhà cung cấp |
| Dữ liệu | Có thể xử lý nội bộ | Có thể cần gửi ra ngoài |
| Internet | Có thể inference offline sau chuẩn bị | Thường cần kết nối |
| Fine-tuning | Chủ động với model tương thích | Theo dịch vụ |
| Hiệu năng/chất lượng | Phụ thuộc model và máy; phải đo | Có thể cao hơn local nhỏ |
| Chi phí | Máy, điện, vận hành | Quota/phí theo sử dụng |
| Khả năng mở rộng | Cần sizing/monitoring | Khởi đầu có thể thuận tiện |
| Bảo mật | Do nhóm thiết kế/kiểm thử | Phụ thuộc cả ứng dụng và dịch vụ |

Giá trị đồ án: chứng minh năng lực nghiên cứu model/dataset/RAG, theo dõi trước/sau fine-tuning, tích hợp nghiệp vụ và vận hành; không chỉ gọi API. Không thay Gemini trên tất cả chức năng cho đến khi chức năng tương ứng đã đạt test.

---

## 18. Definition of Done và bàn giao

### Foundation (Leader giao cho 4 thành viên)

- [ ] Mốc source và branch integration được xác nhận.
- [ ] Tài liệu, scope, owner, contract, mock/fixture và môi trường chung có thể lấy về.
- [ ] Chỉ dẫn Git/PR và bảo mật đã thống nhất.
- [ ] Bốn người tạo branch riêng và xác nhận đọc tài liệu, chạy baseline/môi trường theo phần việc.

### AI Local MVP

- [ ] Model nền và fine-tuned có version, artifact, benchmark và cách nạp lại.
- [ ] Dataset/KB được duyệt, versioned, test độc lập.
- [ ] Hỏi đáp tài liệu mới kèm nguồn; conversation memory và FAQ.
- [ ] Bản nháp nhu cầu thực tập end-to-end với backend thật hoặc ghi rõ phần mock chưa nghiệm thu.
- [ ] Xác thực, scope, validation, confirmation, lỗi provider và offline đã kiểm thử.
- [ ] Kết quả test và performance thật; không đánh đồng mock với production.
- [ ] Docker/README, model manifest, API docs, PR, known issues và cách rollback.
- [ ] Máy nhận chạy được theo README. Leader/PM thống nhất phát hành; không tự merge main hoặc deploy.

### Mẫu PR

- Task ID / owner / source branch / target branch.
- Vấn đề và phạm vi; module thay đổi; contract hoặc config ảnh hưởng.
- Test thật/mock, kết quả, bằng chứng, limitation.
- Dependency/ảnh hưởng team khác; cách chạy lại; rủi ro và rollback.
- Reviewer/Leader duyệt trước merge.

### Kịch bản demo

Giới thiệu trợ lý Local AI → chứng minh model API ready/offline → mở file mới, hỏi đáp và xem nguồn → hỏi tiếp theo ngữ cảnh → hướng dẫn FAQ → tạo bản nháp nhu cầu, hỏi field thiếu, user xác nhận → so sánh baseline/RAG/fine-tuned → kết quả test và hướng phát triển.

---

## 19. Những thông tin chưa đủ trước khi triển khai thật

- [ ] Đặc tả V1/V2 nghiệp vụ và tài liệu AI V3 chính thức.
- [ ] Mốc source/nhánh thật, các thay đổi chưa commit và owner code.
- [ ] API contract Gemini/Ollama/Java fallback, role matrix và form thật.
- [ ] Dataset, log, adapter và API Hậu; module reader/RAG/test Hưng.
- [ ] Cấu hình máy training/runtime của cả nhóm, deadline, yêu cầu PM về cloud/local.
- [ ] Quy trình phê duyệt tài liệu, dữ liệu được sử dụng và test.
- [ ] Kết quả audit từ Codex để chốt cây thư mục, dependency, command build/run thật.

Mọi lựa chọn mô hình, đường dẫn, endpoint, task, ngưỡng chất lượng, timeline trong README là đề xuất ban đầu, không phải chức năng đã có. Cập nhật dựa trên repository và phê duyệt.

## 20. Tài liệu kỹ thuật tham khảo

- [Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) — baseline.
- [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) — ứng viên.
- [Hugging Face Transformers](https://huggingface.co/docs/transformers/), [PEFT](https://huggingface.co/docs/peft/), [TRL SFT](https://huggingface.co/docs/trl/sft_trainer), [bitsandbytes](https://huggingface.co/docs/transformers/quantization/bitsandbytes).
- [Unsloth](https://docs.unsloth.ai/) — tùy chọn tối ưu training.
- [Ollama](https://docs.ollama.com/), [Import model](https://docs.ollama.com/import), [Embeddings](https://docs.ollama.com/capabilities/embeddings), [Tool Calling](https://docs.ollama.com/capabilities/tool-calling), [Structured Outputs](https://docs.ollama.com/capabilities/structured-outputs).
- [Docling](https://docling-project.github.io/docling/), [FastAPI](https://fastapi.tiangolo.com/), [pgvector](https://github.com/pgvector/pgvector).
- [GitHub Git LFS](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage), [DVC](https://dvc.org/doc).
- [RAGAS Faithfulness](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/faithfulness/), [OWASP GenAI Security](https://genai.owasp.org/).

Các liên kết dùng để nghiên cứu. Xác minh phiên bản, license và compatibility thực tế trước khi cài đặt.

**Kết luận:** Leader thiết lập nền tảng và nhánh tích hợp; bốn thành viên phân thành hai team làm module riêng trên nhánh riêng. Cả đội đóng góp dữ liệu, Hậu quản lý pipeline huấn luyện/model chính thức, Hưng phát triển RAG, Toàn xây trợ lý và tích hợp, Quang kiểm thử/triển khai. Tất cả hợp nhất qua PR để tạo một Local AI Virtual Assistant duy nhất cho UTBridora.
