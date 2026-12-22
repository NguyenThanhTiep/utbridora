# UTBridora Local AI Virtual Assistant

> Tài liệu nghiên cứu. Khi triển khai, dùng [đường dẫn G0](../README.md) và [lịch sprint](../team/IMPLEMENTATION_PLAN.md). Các sơ đồ và nhánh trong §10 là ví dụ ban đầu.

## Bản định hướng kỹ thuật, dữ liệu huấn luyện và kế hoạch phát triển dành cho Codex

**Phiên bản tài liệu:** 1.0 — Đề xuất kỹ thuật
**Ngày soạn:** 22/12/2026
**Dự án:** UTBridora — Hệ thống hỗ trợ học kỳ doanh nghiệp (HKDN)
**Đội thực hiện dự kiến:** Team Devops-Deploy — Lại Thái Thuận (Leader), Nguyễn Trung Hậu, Đào Vĩnh Hưng, Đinh Thái Toàn, Nguyễn Hồng Quang.
**Trạng thái:** Tài liệu đầu vào cho nghiên cứu, rà soát repository, lập kế hoạch và triển khai từng giai đoạn; chưa phải đặc tả nghiệp vụ được PM/Team Code phê duyệt hoặc kết quả triển khai thực tế.

> Mục tiêu: Xây dựng một trợ lý ảo AI chạy cục bộ (Local AI Virtual Assistant), có thể giao tiếp bằng tiếng Việt, đọc hiểu tài liệu, chăm sóc khách hàng và hỗ trợ những nghiệp vụ UTBridora tương tự hệ thống AI dùng Gemini API hiện tại. Tận dụng tối đa mã nguồn, quy tắc Java và chức năng đã có; không xây dựng lại toàn bộ website.

---

## Mục lục

1. [Chỉ dẫn khởi động dành cho Codex](#1-chỉ-dẫn-khởi-động-dành-cho-codex)
2. [Bối cảnh và phạm vi](#2-bối-cảnh-và-phạm-vi)
3. [Yêu cầu chức năng](#3-yêu-cầu-chức-năng)
4. [Kiến trúc tổng thể](#4-kiến-trúc-tổng-thể)
5. [Công nghệ và phương án lựa chọn](#5-công-nghệ-và-phương-án-lựa-chọn)
6. [Nguồn kiến thức và đặc tả V1/V2](#6-nguồn-kiến-thức-và-đặc-tả-v1v2)
7. [Thiết kế dataset và huấn luyện](#7-thiết-kế-dataset-và-huấn-luyện)
8. [RAG, bộ nhớ và điều phối nghiệp vụ](#8-rag-bộ-nhớ-và-điều-phối-nghiệp-vụ)
9. [Tích hợp website và API](#9-tích-hợp-website-và-api)
10. [Repository, môi trường và quản lý artifact](#10-repository-môi-trường-và-quản-lý-artifact)
11. [Phần cứng, triển khai và vận hành](#11-phần-cứng-triển-khai-và-vận-hành)
12. [Phân công đội 5 người](#12-phân-công-đội-5-người)
13. [Lộ trình và các mốc bàn giao](#13-lộ-trình-và-các-mốc-bàn-giao)
14. [Kiểm thử và tiêu chí nghiệm thu](#14-kiểm-thử-và-tiêu-chí-nghiệm-thu)
15. [Bảo mật, dữ liệu cá nhân và rủi ro](#15-bảo-mật-dữ-liệu-cá-nhân-và-rủi-ro)
16. [So sánh Local AI với AI API](#16-so-sánh-local-ai-với-ai-api)
17. [Danh mục tài liệu cần bổ sung](#17-danh-mục-tài-liệu-cần-bổ-sung)
18. [Tài liệu tham khảo](#18-tài-liệu-tham-khảo)
19. [Checklist nghiệm thu cuối và bước tiếp theo](#19-checklist-nghiệm-thu-cuối-và-bước-tiếp-theo)

---

## 1. Chỉ dẫn khởi động dành cho Codex

README này mô tả **định hướng kỹ thuật**; không khẳng định các tên module, API, bảng database hoặc cấu hình đề xuất đã tồn tại trong repository. Codex phải xác minh hiện trạng mã nguồn trước khi triển khai. Tuân thủ AGENTS.md và các quy định của repository đang mở.

### 1.1. Nhiệm vụ đầu tiên: audit repository, không sửa hàng loạt

1. Kiểm tra nhánh Git, trạng thái working tree, cấu trúc thư mục, các tài liệu hướng dẫn và đặc tả nghiệp vụ. Không ghi đè thay đổi đang làm của thành viên khác.
2. Xác định frontend, backend, database, cơ chế đăng nhập/phân quyền, môi trường local, Docker Compose và cách khởi động theo chính repository.
3. Tìm các module AI hiện có, abstraction/provider Gemini/Ollama, Java fallback, request/response schema, test và cấu hình quota. Xác minh các chức năng bằng mã nguồn và test, không chỉ dựa trên README.
4. Tìm module nghiên cứu AI của Hậu, Hưng nếu đã tích hợp vào repo. Xác định mô hình nền, adapter, API FastAPI, bộ đọc tài liệu, embedding, kho vector và khả năng chạy lại.
5. Đối chiếu đặc tả V1/V2, tài liệu AI V3 và quy tắc nghiệp vụ đang có hiệu lực. Nếu thiếu tài liệu, ghi rõ câu hỏi cần Leader hoặc PM xác nhận.
6. Đề xuất phương án tích hợp ít thay đổi nhất: tái sử dụng provider abstraction và các dịch vụ Java hiện tại, bổ sung lớp trợ lý hội thoại/RAG nếu thiếu.
7. Lập bản kiểm kê **Đã xác minh / Theo báo cáo / Chưa xác minh / Đề xuất**; trình Leader duyệt phạm vi, kế hoạch, rủi ro và các mốc nghiệm thu trước thay đổi lớn.
8. Chỉ triển khai trên nhánh feature hoặc môi trường thử nghiệm được cấp quyền; không tự merge main, tự deploy production, tự thay đổi cơ sở dữ liệu thật hoặc xuất dữ liệu riêng tư.

### 1.2. Sản phẩm đầu ra của đợt audit

Đề xuất tạo trong workspace dự án (điều chỉnh theo quy chuẩn hiện hữu):

- `ai-local-assistant/docs/REPO_AUDIT.md`: bảng hiện trạng, đường dẫn file đã kiểm tra, mô-đun và giới hạn.
- `ai-local-assistant/docs/REQUIREMENTS.md`: chức năng, vai trò, luồng nghiệp vụ, phạm vi MVP.
- `ai-local-assistant/docs/ADR.md`: các quyết định kiến trúc, lý do, lựa chọn thay thế.
- `ai-local-assistant/contracts/API_CONTRACT.md`: hợp đồng API thực tế, xác thực, JSON schema và lỗi.
- `ai-local-assistant/team/IMPLEMENTATION_PLAN.md`: task, người phụ trách, dependency, acceptance criteria.
- `ai-local-assistant/team/PROGRESS.md`: trạng thái, minh chứng test, commit, vấn đề còn mở.

Không tạo hàng loạt file rỗng; mỗi tài liệu phải có nội dung có thể kiểm chứng. Nếu đã có tài liệu tương đương, cập nhật thay vì tạo trùng.

### 1.3. Prompt có thể giao trực tiếp cho Codex

> Đọc toàn bộ README này và AGENTS.md của repository UTBridora. Hãy rà soát repository hiện tại để xác minh các module AI nghiệp vụ, Gemini/Ollama provider, Java fallback, xác thực, database và cách chạy local. So sánh với mục tiêu UTBridora Local AI Virtual Assistant, chỉ ra chức năng nào có thể tái sử dụng, phần nào thiếu và phương án tích hợp ít rủi ro nhất. Trước khi sửa code, hãy đưa bảng hiện trạng có bằng chứng, kiến trúc mục tiêu, kế hoạch theo giai đoạn, task và tiêu chí nghiệm thu. Không giả định API hoặc schema chưa tồn tại; không đưa tài liệu nội bộ, khóa bí mật hoặc dữ liệu cá nhân vào dịch vụ bên ngoài. Giữ nguyên chức năng đang hoạt động. Ưu tiên bản thử nghiệm local có thể tái lập và kiểm thử độc lập, sau đó mới mở rộng.

---

## 2. Bối cảnh và phạm vi

### 2.1. Mục tiêu PM

PM yêu cầu nghiên cứu, tinh chỉnh mô hình AI chạy local có khả năng tiếp nhận tài liệu, hiểu nội dung, trả lời câu hỏi dựa trên tài liệu và hỗ trợ UTBridora như một trợ lý ảo/chuyên viên chăm sóc khách hàng.

Phiên bản mở rộng phải tiến xa hơn AI đọc file đơn thuần: có khả năng hội thoại theo ngữ cảnh, hiểu nhu cầu, hỗ trợ nghiệp vụ và kết nối các chức năng trên website, dưới sự kiểm soát của người dùng.

### 2.2. Hiện trạng theo tài liệu đã cung cấp

Các dữ kiện sau lấy từ tài liệu/báo cáo đã đọc, **không phải kết quả audit trực tiếp repository hiện tại**.

| Nguồn | Nội dung đã ghi nhận | Giới hạn |
| --- | --- | --- |
| Nghiên cứu và phát triển hệ thống AI đọc file v1.docx | Đề xuất Local LLM, RAG, SFT LoRA/QLoRA, so sánh mô hình trước/sau | Bản nghiên cứu định hướng |
| Lo_trinh_AI_Local_Nguyen_Trung_Hau.docx | Qwen2.5-1.5B-Instruct, dữ liệu JSONL, phương pháp fine-tuning và bàn giao | Chủ yếu là lộ trình, cần log huấn luyện và kết quả đo thực tế |
| Lo_trinh_AI_Local_Dao_Vinh_Hung.docx | Windows, RAM 16 GB, RTX 3050 Laptop 4 GB; Ollama, BGE-M3, SQLite, PDF/DOCX/TXT; báo cáo tích hợp API local và adapter QLoRA | Chưa đóng gói Docker hoàn chỉnh; ca thử nhỏ, cần thử trên tài liệu độc lập; chưa OCR scan |
| Báo cáo Team Code ngày 21/12/2026 (AI V3) | Backend Java, Gemini API, chuẩn bị Ollama, Java fallback, hỗ trợ nhu cầu thực tập/tuyển chọn/HR/Mentor | Gemini thật mới được báo cáo kiểm thử cho tạo nhu cầu; Ollama mock, chưa nghiệm thu thật; bản nâng cấp chưa triển khai VPS theo báo cáo |

Hưng ghi nhận trên bộ mẫu: truy xuất đoạn đầu 10/10, hỏi đáp 11/11 sau bổ sung quy tắc trích xuất, hồi quy 97/97, tích hợp 3/3. Cần phân biệt kết quả toàn pipeline với độ chính xác riêng của mô hình. Ngoài ra, Team Code ghi nhận 4.530 lượt PASS (bao gồm hồi quy chạy lại), 2/3 lần gọi Gemini thật thành công, một lần HTTP 503. Không diễn giải các con số trên thành cam kết độ chính xác hoặc khả năng phục vụ production.

### 2.3. Khái niệm cần thống nhất

| Khái niệm | Ý nghĩa trong dự án |
| --- | --- |
| Chatbox | Khung giao diện tương tác với người dùng |
| AI chatbot | Hệ thống xử lý hội thoại bằng AI |
| AI Virtual Assistant | Trợ lý hiểu yêu cầu, duy trì ngữ cảnh, tra cứu và hỗ trợ giải quyết công việc |
| Local LLM | Mô hình ngôn ngữ chạy trên máy tính/server do nhóm quản lý |
| RAG (Retrieval-Augmented Generation) | Truy xuất thông tin liên quan rồi đưa vào ngữ cảnh mô hình; không thay đổi trọng số LLM |
| Fine-tuning | Tinh chỉnh mô hình đã huấn luyện sẵn để cải thiện hành vi/tác vụ |
| SFT (Supervised Fine-tuning) | Tinh chỉnh có giám sát bằng dữ liệu đầu vào và đáp án chuẩn |
| LoRA/QLoRA | Phương pháp tinh chỉnh tham số hiệu quả thông qua adapter; QLoRA dùng mô hình nền lượng tử hóa |
| Tool Calling | Mô hình đề xuất gọi chức năng theo hợp đồng; ứng dụng kiểm tra quyền và thực thi an toàn |
| Business Rules | Các quy tắc nghiệp vụ xác định bằng code, không nên thay bằng suy đoán của LLM |

**Local không đồng nghĩa với huấn luyện từ đầu, không đồng nghĩa với hoàn toàn miễn phí, cũng không mặc nhiên bảo mật hoặc hoạt động chính xác hơn AI API.**

### 2.4. Phạm vi MVP và phạm vi nâng cao

MVP cần hoàn thành trước:

- Hội thoại tiếng Việt có lưu ngữ cảnh phiên; trợ lý hỏi lại khi thông tin thiếu.
- FAQ, hướng dẫn sử dụng UTBridora và quy trình HKDN có nguồn.
- Đọc PDF có text, Word (DOCX), TXT; hỏi đáp, tóm tắt và trích xuất dữ liệu.
- Tạo bản nháp nhu cầu thực tập có cấu trúc thông qua chức năng nghiệp vụ đã xác minh.
- Chạy mô hình nền và mô hình fine-tuned ở local; đo so sánh công bằng.
- Giao diện chat thống nhất trên môi trường thử nghiệm.
- Kiểm soát quyền, lỗi và chứng minh suy luận không phụ thuộc API LLM bên ngoài.

Phạm vi mở rộng sau MVP:

- Lập kế hoạch tuyển chọn; hỗ trợ HR phân nhóm/phân bổ Mentor; hỗ trợ Mentor chia việc; báo cáo sinh viên; gợi ý bước tiếp theo.
- Tra cứu dữ liệu nghiệp vụ theo phiên đăng nhập.
- OCR tiếng Việt, Excel/CSV/PPTX, so sánh nhiều tài liệu, xếp hạng truy xuất nâng cao.
- Quản lý kho kiến thức, phiên bản tài liệu, tiếp nhận phản hồi và chuyển nhân viên hỗ trợ.
- Freelance chỉ triển khai khi nghiệp vụ và quyền được xác định.
- Giọng nói, avatar 3D, multi-agent, hành động tự động nhiều bước không bắt buộc trong MVP.

---

## 3. Yêu cầu chức năng

### 3.1. Ba nhóm chức năng thống nhất

| Nhóm | Chức năng |
| --- | --- |
| Virtual Assistant | Chat tiếng Việt, giải đáp, xác định ý định, hỏi lại, lưu ngữ cảnh, hướng dẫn theo vai trò, chuyển yêu cầu cho người phụ trách |
| Document Assistant | Upload/đọc file, tóm tắt, hỏi đáp có nguồn, trích xuất trường, so sánh, phát hiện dữ liệu thiếu hoặc mâu thuẫn |
| Business Assistant | Tạo gợi ý/bản nháp cho nhu cầu thực tập, tuyển chọn, HR, Mentor, sinh viên và bước tiếp theo; tái sử dụng Java rules và luồng hiện có |

### 3.2. Ma trận nghiệp vụ kế thừa

Mã nghiệp vụ dưới đây là mô tả logic, không phải danh sách endpoint. Xác minh vai trò/quyền thật bằng đặc tả và code.

| Nghiệp vụ | Năng lực cần hỗ trợ | Nguyên tắc |
| --- | --- | --- |
| Doanh nghiệp — tạo nhu cầu | Nhận mô tả tiếng Việt, tạo tên, số lượng, kỹ năng, địa điểm, thời gian, mô tả và quyền lợi | Trường thiếu để trống hoặc hỏi lại; kiểm tra danh mục; xem trước và xác nhận |
| Tuyển chọn | Gợi ý vòng, mục tiêu, câu hỏi, tiêu chí, lịch dự kiến | Dựa theo ràng buộc hiện có, không tự quyết định tuyển |
| HR | Gợi ý chia nhóm, phân bổ Mentor, lịch | Java kiểm tra sĩ số, điều kiện và sức chứa |
| Mentor | Đề xuất kế hoạch, nhiệm vụ theo tuần/giai đoạn | Mentor sửa và chọn việc cần giao; không ghi dữ liệu tự động |
| Sinh viên | Hướng dẫn nhiệm vụ, tổng hợp minh chứng và báo cáo tuần | Không tạo kết quả/điểm số giả; chỉ dùng dữ liệu được phép |
| Bước tiếp theo | Giải thích bước phù hợp với trạng thái và vai trò | Giữ cơ chế Java rules hiện có; AI diễn giải kết quả |
| Chăm sóc khách hàng | Hướng dẫn sử dụng, trả lời FAQ, nhận diện yêu cầu cần hỗ trợ thủ công | Dùng tài liệu chính thức, không tự bịa quy định |
| Freelance | Nghiên cứu sau khi đặc tả và module sẵn sàng | Không giả định luồng nghiệp vụ |

### 3.3. Luồng minh họa end-to-end

**Tình huống A — tạo nhu cầu thực tập**

1. Doanh nghiệp nhắn: "Tôi muốn tuyển 5 thực tập sinh Java."
2. Trợ lý nhận diện ý định, lấy quantity=5 và skills=["Java"].
3. Nếu thiếu ngày bắt đầu, kết thúc hoặc địa điểm (theo yêu cầu thật), hỏi lại hoặc ghi trường còn thiếu.
4. Dịch vụ AI trả bản nháp theo schema đã thống nhất.
5. Backend kiểm tra quyền, danh mục, thời gian, dữ liệu hợp lệ.
6. Giao diện hiển thị bản nháp; người dùng xem, sửa và xác nhận theo luồng hiện có.
7. Chỉ backend nghiệp vụ được phép lưu dữ liệu sau xác nhận.

**Tình huống B — đọc hồ sơ**

1. Người dùng tải DOCX/PDF được phép xử lý.
2. Hệ thống phân tích, tách đoạn, lưu chính xác vị trí nguồn.
3. Người dùng hỏi: "Hồ sơ đã được duyệt chưa?".
4. RAG lấy đoạn có trạng thái, LLM trả lời dựa trên nguồn.
5. Câu hỏi tiếp theo "Vậy cần làm gì?" sử dụng ngữ cảnh, quy trình có hiệu lực và quyền hiện tại.
6. Nếu không có dữ liệu đủ mạnh, trợ lý nêu rõ giới hạn.

**Tình huống C — chăm sóc khách hàng và hỗ trợ chuyển tiếp**

Người dùng hỏi về đăng ký HKDN. Trợ lý xác định vai trò, tra cứu FAQ/quy trình đã duyệt, hướng dẫn từng bước. Khi yêu cầu mang tính quyết định hoặc không đủ thông tin, hướng dẫn kênh hỗ trợ/person-in-charge đã xác minh; chưa tích hợp chức năng tạo ticket thật thì chỉ đề xuất hoặc soạn nháp.

---

## 4. Kiến trúc tổng thể

### 4.1. Nguyên tắc

- **Một dịch vụ AI chính**, không phải năm chatbot tách rời.
- Phân biệt mô hình sinh văn bản và mô hình embedding; có thể dùng một mô hình sinh chính và một embedding riêng.
- Không viết lại backend Java/MySQL hoặc frontend đang hoạt động nếu không có lý do đã được duyệt.
- Không cần multi-agent phức tạp để đạt mục tiêu MVP.
- Mô hình đề xuất, backend xác minh quyền và quy tắc; người dùng giữ quyền quyết định.

### 4.2. Sơ đồ kiến trúc logic (đề xuất)

```mermaid
flowchart TD
    U["Người dùng UTBridora"] --> UI["Chatbox / AI nghiệp vụ trong UI hiện có"]
    UI --> BE["Backend Java: xác thực, phân quyền, business rules"]
    BE --> ORC["AI Assistant Service: FastAPI, điều phối"]
    ORC --> MEM["Memory: ngữ cảnh hội thoại"]
    ORC --> RAG["RAG: truy xuất tài liệu đã cấp quyền"]
    ORC --> LLM["Local LLM: mô hình nền hoặc fine-tuned"]
    RAG --> KB["Kho kiến thức đã duyệt / tài liệu người dùng"]
    ORC --> OUT["Đầu ra có cấu trúc / đề xuất gọi chức năng"]
    OUT --> VAL["Backend xác thực và kiểm tra nghiệp vụ"]
    VAL --> PRE["Giao diện xem trước / người dùng xác nhận"]
    PRE --> BIZ["Chức năng nghiệp vụ đã được cấp quyền"]
    BIZ --> DB["MySQL hiện có"]
```

Không cho LLM truy cập tùy ý database. Với yêu cầu tra cứu dữ liệu thực tế, dùng API backend hẹp đã kiểm tra quyền trên từng đối tượng; dữ liệu động được trả về cho trợ lý theo đúng phạm vi. Sơ đồ thể hiện luồng logic, cách hiện thực hợp đồng và thứ tự gọi phải được xác minh khi audit repo.

### 4.3. Trách nhiệm từng lớp

| Lớp | Trách nhiệm |
| --- | --- |
| UI | Tin nhắn, upload, trạng thái xử lý, trích dẫn, xem trước và xác nhận |
| Backend Java | Phiên đăng nhập, vai trò và ownership; nghiệp vụ, validation, lưu dữ liệu |
| AI Assistant Orchestrator | Xử lý ý định, dựng ngữ cảnh, gọi retrieval và model provider, chuẩn hóa phản hồi |
| Model Provider | Interface thống nhất cho mô hình gốc/fine-tuned chạy local, cấu hình timeout/model version |
| RAG | Trích xuất, chunk, embed, tìm kiếm, lọc quyền và giữ nguồn |
| Memory | Lịch sử hội thoại theo user/session, tài liệu đang tham chiếu, giới hạn context |
| Tool Registry | Danh mục chức năng có schema rõ ràng, được backend cho phép |
| Training/Evaluation | Dataset, adapter, log, benchmark, tiêu chí nghiệm thu |
| Deployment | Môi trường tái lập, health/readiness, giám sát tài nguyên |

---

## 5. Công nghệ và phương án lựa chọn

### 5.1. Mô hình ngôn ngữ

| Phương án | Ưu điểm | Nhược điểm | Quyết định sơ bộ |
| --- | --- | --- | --- |
| Qwen2.5-1.5B-Instruct | Kế thừa Hậu/Hưng, ít tài nguyên hơn | Có thể thiếu năng lực khi tác vụ phức tạp hoặc hội thoại dài | Baseline bắt buộc |
| Qwen2.5-3B-Instruct | Thêm lựa chọn khảo sát | Tốn tài nguyên hơn; kiểm tra giấy phép phiên bản cụ thể | Ứng viên đối chứng |
| Qwen3-4B-Instruct-2507 | Ứng viên hỗ trợ làm theo yêu cầu và hội thoại; giấy phép Apache 2.0 | Cần kiểm chứng tiếng Việt, bộ nhớ và khả năng Tool Calling | Ưu tiên khảo sát sau baseline |
| Llama/Gemma hoặc mô hình 7B–8B phù hợp | Thêm lựa chọn so sánh khi có GPU tốt | Chi phí, bộ nhớ, độ trễ; điều khoản model khác nhau | Không bắt buộc MVP |

Qwen3-4B-Instruct-2507 có khoảng 4 tỷ tham số theo model card. Đây là ứng viên, không phải kết luận rằng mô hình mới chắc chắn tốt hơn trên UTBridora. Chọn model dựa trên bộ validation nghiệp vụ tiếng Việt, tốc độ, bộ nhớ, giấy phép và khả năng đóng gói.

### 5.2. Training

| Công nghệ | Vai trò | Ưu điểm | Hạn chế / lưu ý |
| --- | --- | --- | --- |
| Python | Ngôn ngữ AI chủ đạo | Hệ thư viện rộng | Pin phiên bản, dùng môi trường riêng |
| PyTorch | Tính toán và huấn luyện | Linh hoạt | Cần GPU/CUDA phù hợp khi train |
| Transformers | Tokenizer, model, inference | Hỗ trợ nhiều kiến trúc | Yêu cầu tương thích phiên bản |
| Datasets | Nạp và quản lý dataset | Tái lập split/preprocessing | Không tự giải quyết chất lượng dữ liệu |
| PEFT | LoRA/adapter | Ít tham số cần cập nhật hơn full fine-tuning | Adapter phụ thuộc base model |
| TRL | SFT pipeline | Hỗ trợ conversation/prompt-completion | Cần schema, chat template, config đúng |
| bitsandbytes | 4-bit/8-bit quantization | Giảm bộ nhớ mô hình nền | Kiểm tra hệ điều hành/GPU/phiên bản |
| Unsloth | Tối ưu thực nghiệm fine-tune | Có thể giảm thời gian/bộ nhớ | Chỉ dùng nếu tương thích; không bắt buộc |
| Jupyter | Khám phá dữ liệu và thí nghiệm | Dễ giải thích minh chứng | Cần chuyển notebook thành script tái lập |
| TensorBoard / MLflow | Theo dõi loss, run, config, metric | So sánh các lượt chạy | Cần tránh log dữ liệu nhạy cảm |

**Phương pháp khuyến nghị:** SFT với LoRA, chuyển QLoRA nếu GPU phù hợp và cần tiết kiệm bộ nhớ. Không mặc định QLoRA tốt hơn LoRA về chất lượng; kiểm tra kết quả. Không training from scratch trong phạm vi này.

### 5.3. Inference local

| Công cụ | Ưu điểm | Nhược điểm | Vai trò |
| --- | --- | --- | --- |
| Transformers + PEFT + FastAPI | Nạp trực tiếp base + adapter, dễ giữ pipeline ban đầu | Tự quản lý hiệu năng và tài nguyên | Giữ đường chạy hiện tại của Hậu nếu xác minh được |
| Ollama | Dễ thử và chạy API local, hỗ trợ các khả năng tuỳ model | Kiểm tra hỗ trợ adapter/GGUF, schema/tool calling | Ưu tiên khảo sát đóng gói và nối provider |
| LM Studio | Dễ thử model qua giao diện | Hạn chế nếu quy trình vận hành phụ thuộc desktop | Công cụ thử nghiệm tùy chọn |
| llama.cpp | Suy luận mô hình GGUF | Cần chọn quantization/ngữ cảnh phù hợp | Tùy chọn tối ưu triển khai |
| vLLM | Phục vụ nhiều yêu cầu, batching | Đòi hỏi hạ tầng và tương thích phù hợp | Khảo sát khi tải thực tế tăng |

Không bắt buộc chuyển adapter sang GGUF nếu Transformers + PEFT đang hoạt động. Nếu chuyển đổi, lưu base revision, tokenizer và chat template; kiểm thử lại sau chuyển đổi. Không đổi đuôi adapter thành GGUF.

### 5.4. RAG và dữ liệu

| Thành phần | Công nghệ chọn trước | Hướng mở rộng |
| --- | --- | --- |
| Trích xuất PDF | PyMuPDF | Docling khi cần layout/bảng phức tạp |
| DOCX | python-docx | Giữ vị trí đoạn văn/bảng/hàng |
| TXT/CSV | Python, pandas | Chuẩn hóa encoding và metadata |
| XLSX | openpyxl, pandas | Trích xuất theo sheet/hàng/cột |
| PPTX | python-pptx | Slide và textbox |
| PDF scan | OCR local (Docling/Tesseract), kiểm tra tiếng Việt | Đánh giá sai số, review thủ công |
| Embedding | BGE-M3 hiện có | Benchmark nếu cần đổi |
| Vector store | SQLite hiện có để MVP | PostgreSQL + pgvector hoặc Qdrant khi cần |
| Truy xuất | Semantic search + metadata | Hybrid search/reranking sau benchmark |
| Điều phối | Python + FastAPI | LangChain/LlamaIndex tùy nhu cầu; không bắt buộc |

SQLite dễ triển khai, phù hợp prototype nhỏ; khi cần nhiều người dùng, chức năng quản lý tài liệu và đồng thời, xác định nhu cầu mới trước khi chuyển vector store. PostgreSQL + pgvector giảm số dịch vụ nếu đã dùng PostgreSQL cho AI nhưng dự án nghiệp vụ đang dùng MySQL; không thay MySQL chỉ để dùng vector.

### 5.5. Application, DevOps và kiểm thử

| Công nghệ | Mục đích |
| --- | --- |
| Java/stack frontend hiện có | Giữ chức năng nghiệp vụ, tích hợp UI |
| FastAPI, Pydantic | AI service; validate dữ liệu và kiểm tra schema |
| SQLite/PostgreSQL | Memory và metadata AI, chọn theo phạm vi |
| MySQL | Dữ liệu nghiệp vụ chính giữ nguyên |
| Streamlit | Prototype/demo độc lập nếu cần, không phải frontend production bắt buộc |
| Docker/Compose | Môi trường tái lập và đóng gói |
| Pytest + test framework Java/frontend sẵn có | Unit/integration/regression |
| Grafana k6 | Kiểm tra tải trong môi trường thử nghiệm được phê duyệt |
| Metrics/logging, TensorBoard/MLflow | Theo dõi AI và thí nghiệm |

**Stack ưu tiên:** Python + PyTorch + Transformers/PEFT/TRL + FastAPI; PyMuPDF/python-docx/BGE-M3 + vector store hiện có; Java backend/MySQL/frontend UTBridora hiện hữu; GitHub, Docker Compose và test. Các công cụ còn lại là tùy chọn theo benchmark, không phải danh sách buộc cài hết.

---

## 6. Nguồn kiến thức và đặc tả V1/V2

### 6.1. Có cần cung cấp đặc tả V1 và V2?

**Có.** Cần cung cấp chính thức đặc tả nghiệp vụ UTBridora V1 và V2, đồng thời báo cáo AI V3, đặc tả API, ma trận vai trò và biểu mẫu. Tuy nhiên không bỏ nguyên toàn bộ đặc tả vào training rồi gọi đó là đã dạy mô hình biết dự án.

- Knowledge Base/RAG: lưu kiến thức có thể thay đổi, tài liệu có hiệu lực, FAQ, hướng dẫn, quy định và các đoạn nguồn.
- SFT dataset: dạy hành vi, hội thoại, trích xuất, hướng dẫn, tạo bản nháp, hỏi lại, từ chối suy đoán và đầu ra có cấu trúc.
- API nghiệp vụ: đọc dữ liệu động đúng quyền, ví dụ trạng thái hồ sơ hoặc thông báo, không dùng trọng số mô hình làm nơi lưu dữ liệu động.
- Test dataset: đáp án chuẩn và tình huống độc lập để chấm chất lượng.

V1/V2 phải được đối chiếu mâu thuẫn. Xác định tài liệu có hiệu lực, người duyệt, ngày, phiên bản và quy tắc ưu tiên. Không tự coi V2 đã triển khai đầy đủ nếu tài liệu còn dự kiến; nếu chưa xác định được, trợ lý phải báo giới hạn.

### 6.2. Danh mục tài liệu

| Tài liệu | Công dụng | Mức ưu tiên |
| --- | --- | --- |
| Đặc tả nghiệp vụ V1 và V2 | Hiểu phạm vi, thay đổi quy trình, vai trò | Rất cao |
| AI V3 / tài liệu phát triển hiện tại | Kiểm kê chức năng và tái sử dụng | Rất cao |
| Use Case, Activity/Sequence Diagram | Tình huống và thứ tự công việc | Cao |
| OpenAPI/Swagger, schema thực tế | Hợp đồng tích hợp và validation | Rất cao |
| Ma trận role/permission, ownership | Phân quyền trợ lý và dữ liệu | Rất cao |
| ERD/schema database | Hiểu quan hệ nghiệp vụ, không cấp DB trực tiếp cho LLM | Cao |
| FAQ, user guide, văn bản quy định | Knowledge Base chăm sóc khách hàng | Rất cao |
| Mẫu CV/JD, hồ sơ, báo cáo HKDN | Tài liệu đọc hiểu; dùng mẫu giả lập/đã ẩn danh | Cao |
| Test case, lỗi đã biết | Tình huống difficult/negative | Cao |
| Dữ liệu tổng hợp đã được duyệt | Huấn luyện và đánh giá | Cao |

### 6.3. Quy trình chuẩn hóa tài liệu

1. Kiểm kê và phân loại public/internal/private, kiểm tra quyền xử lý.
2. Xác định `document_id`, tên file, phiên bản, ngày hiệu lực, owner, quyền truy cập.
3. Trích xuất văn bản/bảng, lưu cấu trúc tiêu đề/trang/đoạn/hàng.
4. Loại bản trùng, nhận diện tài liệu lỗi/scan, ẩn dữ liệu cá nhân không cần thiết.
5. Xử lý phiên bản mâu thuẫn và đánh dấu tài liệu cũ.
6. Lập chỉ mục cho RAG; tạo cặp hỏi đáp/ca nghiệp vụ dựa trên nguồn đã duyệt.
7. Người khác người tạo mẫu kiểm tra đáp án và nguồn.
8. Ghi lại phiên bản dataset/knowledge base; cập nhật lại index khi tài liệu thay đổi.

Không tự tạo quy định HKDN chưa có trong đặc tả. AI có thể giúp sinh mẫu nháp nhưng con người phải kiểm chứng nội dung. Không upload toàn bộ source repo hoặc tài liệu riêng tư lên dịch vụ bên ngoài chỉ để sinh dữ liệu.

---

## 7. Thiết kế dataset và huấn luyện

### 7.1. Bao nhiêu dữ liệu là đủ?

Không có số mẫu bảo đảm chất lượng. Dự án dùng model pretrained nên không cần huấn luyện LLM từ đầu. Các mốc đề xuất dưới đây là quy mô thực nghiệm, điều chỉnh theo deadline, loại câu hỏi, độ khó và kết quả validation.

| Mốc | Tổng số mẫu đã chuẩn hóa (tham khảo) | Mục tiêu |
| --- | ---: | --- |
| Pilot | 100–250 | Xác minh training/inference và dữ liệu |
| Khảo sát | 300–600 | Bao phủ nghiệp vụ MVP; phân tích lỗi |
| V2 | 1.000–1.500 | Tăng đa dạng tác vụ và hội thoại |
| Sau V2 | Theo learning curve | Bổ sung lỗi thực tế, không tăng số lượng mù quáng |

Định nghĩa một mẫu: một tình huống có đầu vào, context nếu cần, đầu ra mong đợi và nhãn/nguồn phục vụ review. Một cuộc hội thoại nhiều lượt có thể là một mẫu. Không đếm các bản paraphrase gần trùng như nhiều tình huống độc lập.

### 7.2. Đề xuất bộ 1.000 mẫu đầy đủ

| Nhóm chính (mỗi mẫu gán một nhóm ưu tiên) | Số mẫu |
| --- | ---: |
| Chăm sóc khách hàng, hướng dẫn nghiệp vụ, FAQ | 160 |
| Đọc, hỏi đáp, trích xuất, tóm tắt tài liệu | 160 |
| Hỗ trợ nghiệp vụ website | 300 |
| Hội thoại nhiều lượt, tham chiếu ngữ cảnh | 140 |
| Thiếu, mâu thuẫn hoặc không xác định thông tin | 120 |
| Giới hạn quyền, lỗi dịch vụ, chuyển tiếp hỗ trợ | 120 |
| **Tổng cộng** | **1.000** |

Trong 300 mẫu hỗ trợ nghiệp vụ: 50 tạo nhu cầu, 50 tuyển chọn, 50 HR, 50 Mentor, 50 sinh viên/báo cáo, 50 bước tiếp theo. Nếu nghiệp vụ chưa sẵn sàng, điều chỉnh phân bổ và ghi lý do. Không dạy model thực hiện tác vụ ngoài quyền.

### 7.3. Chia dataset

Ví dụ: 700 train, 150 validation, 150 test (70/15/15). Test độc lập; chia **theo nhóm tài liệu/hồ sơ và tình huống**, không chia ngẫu nhiên các câu gần trùng. Giữ các phiên bản và paraphrase của cùng nguồn trong một tập. Chỉ dùng validation để chọn prompt, checkpoint, config; mở test sau khi chốt.

Giai đoạn pilot có thể dùng bộ nhỏ hơn nhưng phải luôn có validation/test. Sau khi đã dùng test để cải tiến, xây dựng một bộ test cuối mới hoặc lock benchmark mới; không biến test thành train mà tiếp tục tuyên bố kết quả độc lập.

### 7.4. Cấu trúc mẫu và metadata

Ví dụ minh họa dạng JSON (tài liệu giả lập, không chứa hồ sơ thật). Khi xuất JSONL, mỗi đối tượng nằm trên một dòng UTF-8. Giữ metadata riêng hoặc loại trường metadata trước khi đưa vào SFTTrainer theo định dạng thư viện.

```json
{
  "sample_id": "UTB-DOC-001",
  "group_id": "FAKE-HS01",
  "category": "document_qa",
  "source_document": "FAKE-HS01",
  "source_location": "trang 2",
  "document_version": "synthetic-v1",
  "messages": [
    {"role": "system", "content": "Bạn là trợ lý UTBridora. Chỉ trả lời dựa trên thông tin đã được cung cấp."},
    {"role": "user", "content": "Nguồn [FAKE-HS01, trang 2]: Trạng thái: Chờ xét duyệt. Hồ sơ này đã được duyệt chưa?"},
    {"role": "assistant", "content": "Chưa. Hồ sơ đang ở trạng thái Chờ xét duyệt [FAKE-HS01, trang 2]."}
  ]
}
```

Ví dụ dữ liệu hành vi theo hội thoại nhiều lượt (schema chỉ minh họa):

```json
{
  "messages": [
    {"role": "system", "content": "Bạn là trợ lý UTBridora. Không suy đoán dữ liệu chưa được cung cấp."},
    {"role": "user", "content": "Tôi muốn tuyển 5 sinh viên biết Java."},
    {"role": "assistant", "content": "Tôi đã ghi nhận số lượng 5 sinh viên và kỹ năng Java. Bạn cho biết thời gian và địa điểm thực tập để chuẩn bị bản nháp nhé?"},
    {"role": "user", "content": "Tôi chưa biết thời gian."},
    {"role": "assistant", "content": "Tôi có thể giữ thông tin đã cung cấp. Thời gian sẽ để trống hoặc chờ bạn bổ sung theo quy định của biểu mẫu; tôi không tự điền ngày."}
  ]
}
```

Ví dụ đầu ra cấu trúc đề xuất (không phải contract hiện có):

```json
{
  "intent": "create_internship_draft",
  "fields": {
    "quantity": 5,
    "required_skills": ["Java"]
  },
  "missing_fields": ["start_date", "end_date", "location"],
  "requires_confirmation": true
}
```

Schema thực tế phải lấy từ backend. Tạo đầy đủ ca đúng, thiếu field, mâu thuẫn, vai trò sai, tài liệu không đọc được, trạng thái thay đổi, câu hỏi tiếp nối và yêu cầu ngoài phạm vi. Không huấn luyện model ghi nhớ dữ liệu cá nhân, thông tin xác thực hay quyết định của Admin.

### 7.5. Pipeline huấn luyện đề xuất

1. Pin model nền (tên, revision, tokenizer, giấy phép), nguồn tải và môi trường.
2. Chạy mô hình gốc trên bộ validation có cấu trúc, giữ baseline chưa fine-tune.
3. Tạo dataset đã duyệt; validation schema, lỗi Unicode, trùng nhóm, độ dài token, nguồn và dữ liệu nhạy cảm.
4. Chuẩn bị chat template trùng với định dạng inference. Kiểm tra loss được tính trên phần đáp án thích hợp theo phiên bản TRL.
5. Thử một lượt ngắn (smoke training) với LoRA/QLoRA, đo VRAM/RAM và loss.
6. Chạy thí nghiệm chính từ model nền; tham số học, batch size, sequence length và số epoch chọn bằng validation.
7. Lưu adapter, base model revision, tokenizer, chat template, training config, seed, dependency versions, training log.
8. Nạp lại adapter trong phiên mới, chạy offline (sau khi đã chuẩn bị artifact).
9. So sánh base với fine-tuned trên cùng đoạn context, decoding, output limit và tập test.
10. Nếu xuất sang GGUF hoặc runtime khác, đánh giá lại; lưu cả ca model fine-tuned kém hơn baseline.
11. Đóng gói phiên bản model đã được chọn và khả năng rollback; giữ audit trail nguồn dữ liệu.

### 7.6. Chọn quy mô mẫu bằng thực nghiệm

Chạy các thí nghiệm trên tập train tăng dần, ví dụ 250 → 600 → 1.000 mẫu tổng quy mô (giữ validation giống nhau khi có thể, không lẫn test). Quan sát độ cải thiện từng nhóm chức năng và lỗi còn tồn tại. Nếu chất lượng không tăng, ưu tiên sửa dữ liệu, retrieval, schema/prompt hoặc model trước khi tạo thêm mẫu.

Số mẫu chỉ là một yếu tố. Số token, độ đa dạng nguồn, độ khó, coverage, đáp án chuẩn và chất lượng dữ liệu có ảnh hưởng trực tiếp. Loss giảm không chứng minh câu trả lời đúng.

---

## 8. RAG, bộ nhớ và điều phối nghiệp vụ

### 8.1. Nâng cấp RAG từ V1

Hưng đang báo cáo chunk 240 ký tự, overlap 40, top 3, cosine threshold 0,48. Không mặc định các giá trị này phù hợp tài liệu dài.

- Chunk theo mục/tiêu đề/câu/đoạn, giữ cấu trúc bảng và vị trí gốc.
- Thực nghiệm chunk 256/512/768 token với overlap khác nhau; đo retrieval recall và thời gian. Các cấu hình chỉ là điểm bắt đầu.
- Metadata: `doc_id`, `version`, `owner_scope`, `source_type`, `page`/`section`/`row`, trạng thái tài liệu.
- Lọc quyền và tài liệu hợp lệ trước khi lấy đoạn cho model; không dựa vào việc model tự từ chối để thay thế authorization.
- Thử hybrid search khi cần kết hợp mã hồ sơ/từ khóa chính xác với semantic search.
- Reranking chỉ bổ sung khi benchmark thể hiện cần thiết.
- Kiểm tra nguồn hỗ trợ luận điểm, không chỉ kiểm tra source ID tồn tại.
- Không xác minh được bằng chứng thì trả lời giới hạn hoặc hỏi lại, không tạo citation giả.
- Xử lý tóm tắt dài bằng tổng hợp theo mục/tài liệu; không chỉ chọn top-k nhỏ rồi gọi đó là tóm tắt toàn bộ.
- Khi xóa tài liệu hoặc đổi quyền, cập nhật index, cache, memory tham chiếu và khả năng truy xuất theo chính sách.

### 8.2. Memory và Intent Recognition

Memory cần quản lý theo user/session, không dùng một lịch sử toàn cục:

- Lịch sử gần nhất và bản tóm tắt hội thoại có kiểm soát.
- Tài liệu đang tham chiếu; mã đối tượng nghiệp vụ đã được xác minh.
- Ý định đang xử lý, trường đã biết và trường còn thiếu.
- Giới hạn token và vòng đời dữ liệu; người dùng có thể xóa lịch sử theo chính sách.
- Không tự học từ tin nhắn người dùng hoặc tái huấn luyện mà chưa được duyệt.

Intent Recognition có thể bắt đầu bằng rule + phân loại có cấu trúc:

| Ý định | Module |
| --- | --- |
| Chào hỏi / trao đổi thường | Chat |
| FAQ/hướng dẫn | RAG Knowledge Base |
| Đọc file/tóm tắt | Document Assistant |
| So sánh tài liệu | Retrieval nhiều tài liệu |
| Tạo bản nháp | Business tool schema |
| Tra cứu dữ liệu đang thay đổi | API chỉ đọc có kiểm tra quyền |
| Không rõ hoặc ngoài phạm vi | Hỏi lại / chuyển hỗ trợ |

### 8.3. Tool Calling và quy tắc nghiệp vụ

Tool Calling không có nghĩa mô hình tự được phép chạy bất kỳ code hoặc SQL nào.

- Danh mục tool hẹp, mỗi tool có mục đích, input/output schema, vai trò, kiểm tra quyền backend, timeout, xử lý lỗi.
- Mô hình chỉ đề xuất loại tác vụ và tham số. Ứng dụng xác minh tham số, quyền truy cập và trạng thái.
- MVP: chỉ đọc dữ liệu và chuẩn bị bản nháp; không tự duyệt hồ sơ, tuyển người, thay điểm, giao việc hoặc xóa dữ liệu.
- Xem trước và xác nhận theo luồng Java đã có. Không thay business validation bằng output LLM.
- Khi model trả JSON sai hoặc provider lỗi, xử lý lỗi rõ ràng và bảo toàn dữ liệu người dùng.
- Giới hạn số lượt gọi trong một yêu cầu; trả lời hoặc chuyển sang hỗ trợ thủ công nếu không giải quyết được.
- Đối chiếu quy tắc Tool Calling với runtime/model thực tế; nếu không hỗ trợ tốt, dùng phân loại ý định kết hợp route cố định và schema validation.

---

## 9. Tích hợp website và API

### 9.1. Hai hướng tích hợp song song

**A. Local AI Provider:** Tìm interface provider Gemini/Ollama đã có, bổ sung hoặc sửa adapter tương thích để một số chức năng AI hiện có sử dụng model local. Không tự chuyển toàn bộ chức năng trước khi benchmark.

**B. Virtual Assistant:** Thêm UI hội thoại và lớp điều phối để có chức năng chat, RAG, đọc file và kết nối nghiệp vụ. Nếu có UI hoặc service tương tự trong repo, tái sử dụng.

### 9.2. Hợp đồng dịch vụ minh họa

Tên endpoint chỉ là đề xuất. Codex phải đối chiếu OpenAPI và code, không tự tạo endpoint trùng.

| Endpoint logic | Mục đích |
| --- | --- |
| GET /health | Tiến trình còn sống |
| GET /ready | Model và dependency cần thiết sẵn sàng |
| POST /v1/chat | Hội thoại, intent, trả lời, nguồn, gợi ý |
| POST /v1/documents | Nạp tài liệu khi được cấp quyền |
| POST /v1/retrieval | Truy xuất đoạn nguồn trong scope được xác minh |
| POST /v1/analyze | Tương thích hoặc bọc endpoint nghiên cứu Hậu/Hưng nếu có |
| POST /v1/draft | Chuẩn bị bản nháp nghiệp vụ nếu provider contract cần |

Dịch vụ AI không nên trở thành API public trực tiếp. Backend xác minh identity và role/ownership trước khi chuyển yêu cầu đến mạng nội bộ; AI không tin user_id/role do client tùy ý gửi. Quy định về token và xác thực service-to-service phải do Team Code thống nhất.

Response mẫu (chỉ minh họa):

```json
{
  "request_id": "demo-request-001",
  "status": "needs_clarification",
  "intent": "create_internship_draft",
  "answer": "Bạn vui lòng bổ sung thời gian thực tập.",
  "sources": [],
  "draft": null,
  "needs_confirmation": false,
  "model_version": "local-demo",
  "error": null
}
```

Ghi rõ status, nguồn, missing fields, lỗi có thể thử lại và trạng thái model. Lỗi nghiệp vụ vẫn do backend xử lý. Không để AI tự ghi database hoặc dùng API chưa được phê duyệt.

### 9.3. Luồng triển khai offline

Sau khi tải model, tokenizer, embedding và dependencies được phép, chạy thử model API, RAG và website local khi mạng ngoài bị ngắt. Không tự fallback sang Gemini hoặc dịch vụ đám mây khi yêu cầu Local nghiêm ngặt. Nếu mô hình không sẵn sàng, báo lỗi hoặc chuyển rule-based fallback nội bộ đã có. Kiểm tra log và cấu hình để chứng minh không gửi tài liệu ra ngoài.

---

## 10. Repository, môi trường và quản lý artifact

### 10.1. Công cụ làm việc

- VS Code: code, review, debug.
- Git/GitHub Private: quản lý mã nguồn, nhánh, PR. Nếu bắt buộc nội bộ tuyệt đối, dùng Git server được phê duyệt thay vì GitHub Cloud.
- Jupyter Notebook/JupyterLab: thí nghiệm; duy trì script training có thể chạy lại.
- Hugging Face: tra cứu/tải mô hình và thư viện; không tự push dữ liệu nội bộ lên Hub dù private.
- DVC (optional): phiên bản dữ liệu/model, liên kết tới kho lưu trữ được phép.
- TensorBoard hoặc MLflow (optional): log train/validation, tham số và artifact.
- Docker Compose: tích hợp, tái lập môi trường.
- Jira/GitHub Issues: task và nghiệm thu.

### 10.2. Chiến lược nhánh (đề xuất)

Từ mốc source đã được Leader/Team Code thống nhất:

```text
feature/utbridora-local-ai-assistant
├── feature/ai-model-training
├── feature/ai-rag-knowledge
├── feature/ai-business-integration
├── feature/ai-deployment-qa
└── feature/ai-docs-evaluation
```

Tên nhánh chỉ gợi ý. Xác định nhánh AI V3 còn thay đổi chưa commit trước khi tích hợp; không xóa, reset, force push hoặc merge main khi chưa được duyệt. Review PR, test regression và giữ commit rollback.

### 10.3. Cấu trúc thư mục logic

Điều chỉnh theo hiện trạng repo; không thay đổi đường dẫn/module cũ hàng loạt.

```text
ai-local-assistant/
├── README.md
├── .env.example
├── .gitignore
├── pyproject.toml hoặc requirements-lock.txt
├── assistant/
│   ├── orchestration/
│   ├── prompts/
│   ├── memory/
│   └── tools/
├── model/
│   ├── inference/
│   └── config/
├── training/
│   ├── train.ipynb
│   ├── train.py
│   └── training_config.yaml
├── datasets/              # Chỉ mẫu được phép; dữ liệu thật ở kho riêng
│   ├── README.md
│   ├── train.jsonl
│   ├── validation.jsonl
│   └── test.jsonl
├── knowledge_base/        # Metadata/manifest; tài liệu riêng ở kho riêng
├── document_reader/
├── rag/
├── api/
├── evaluation/
├── tests/
├── deployment/
│   └── docker-compose.yml
└── docs/
```

Git quản lý code, config mẫu, schema, manifest, tài liệu, test fixture giả lập. Không commit mặc định `.env`, token, file DB, log riêng tư, file tải lên và folder checkpoint/model nhiều GB; xác định ignore theo chính sách repo.

### 10.4. Phân loại lưu trữ

| Loại | Nơi lưu đề xuất |
| --- | --- |
| Source code | GitHub Private hoặc Git nội bộ được phép |
| Dataset giả lập/ẩn danh được duyệt | Git hoặc DVC tại kho được phê duyệt |
| Dữ liệu/hồ sơ thật | Kho nội bộ có kiểm soát quyền và thời hạn lưu |
| Base model | Kho artifact chung, có revision và giấy phép |
| Adapter/quantized model | Kho model riêng; DVC hoặc cơ chế có version/hash |
| Log và benchmark | Kho kết quả có kiểm soát; không log toàn văn nhạy cảm |
| Secret | Biến môi trường quản lý hoặc secret store |
| README và báo cáo | Repo docs và tài liệu bàn giao |

Git LFS phù hợp một số tệp lớn được phép nhưng có giới hạn/quota theo dịch vụ. DVC có thể quản lý version thông qua remote storage được cấp quyền. Kho riêng không tự đồng nghĩa an toàn; kiểm tra quyền, sao lưu và cách xóa. Không push dữ liệu thật hoặc bí mật ra ngoài do ngầm định "private repo".

### 10.5. Artifact manifest

Mỗi phiên bản bàn giao cần ghi:

- Model name/revision, giấy phép, URL nguồn chính thức.
- Adapter ID, checksum, base model tương ứng, tokenizer, chat template.
- Dataset manifest/version, split, số mẫu, provenance đã ẩn danh.
- Dependency versions, hệ điều hành, GPU/RAM và cấu hình suy luận.
- Training config/seed/log, benchmark validation/test, known issues.
- Hướng dẫn tải/chạy local, mẫu đầu vào, demo và cách rollback.

Không coi notebook chạy trên một máy là sản phẩm hoàn chỉnh. Yêu cầu một thành viên khác cài từ README và chạy lại ca kiểm thử.

---

## 11. Phần cứng, triển khai và vận hành

### 11.1. Training khác inference

Training cần bộ nhớ cho forward/backward, gradient, optimizer và các trạng thái huấn luyện; inference vẫn cần trọng số, KV cache và tài nguyên xử lý đồng thời. Máy huấn luyện có thể khác máy vận hành.

| Cấu hình tham khảo | Hướng sử dụng |
| --- | --- |
| RAM 8 GB, CPU | Tìm hiểu, code, dữ liệu, thử model nhỏ nếu đủ tài nguyên |
| RAM 16 GB, CPU | Thử suy luận model nhỏ lượng tử hóa, có thể chậm |
| GPU 4 GB VRAM | Giữ baseline 1.5B; khảo sát QLoRA nhỏ và context ngắn nếu hỗ trợ |
| GPU 8 GB VRAM | Khảo sát 3B–4B lượng tử hóa và thực nghiệm fine-tuning phù hợp |
| GPU 12–16 GB VRAM | Dư địa thử model/context hoặc fine-tuning cao hơn |
| GPU 24 GB VRAM trở lên | Hướng mở rộng khi benchmark cho thấy cần thiết |

Đây là định hướng tham khảo, không bảo đảm mô hình sẽ vừa VRAM hay đạt tốc độ mong muốn. Đo peak VRAM/RAM trong cả inference và training, kiểm tra context length, bối cảnh có embedding/LLM cùng lúc, tốc độ sinh token và số yêu cầu đồng thời.

Đã biết máy Hưng RAM 16 GB, RTX 3050 Laptop 4 GB VRAM *theo báo cáo*. Cấu hình Hậu và các thành viên khác chưa được xác minh. Không mua GPU hay thuê server trước khi có benchmark và ngân sách.

### 11.2. Google Colab / GPU cloud

- Nếu PM yêu cầu chỉ **inference local**, cân nhắc huấn luyện trên GPU được cấp phép với dataset giả lập/đã được duyệt, rồi tải artifact về chạy local.
- Nếu PM yêu cầu **training và inference đều local**, không dùng Google Colab/HF Jobs/GPU cloud bên ngoài để huấn luyện.
- Không đưa hồ sơ thật lên nền tảng bên ngoài khi chưa có quyền. GPU miễn phí và quota không được bảo đảm.

### 11.3. Vận hành theo giai đoạn

1. Dev: chạy từng dịch vụ trên máy local, mock backend cho bài thử có kiểm soát.
2. Integration: môi trường local cách ly, dữ liệu fixture; kiểm tra Java backend + AI + UI.
3. Packaging: Docker Compose cho AI app, có thể giữ Ollama/LLM trên host ở đợt đầu nếu GPU passthrough phức tạp; xác minh lại kết nối và tài nguyên.
4. Staging: server nội bộ được phép, xác thực service, mạng riêng, kiểm thử quyền, lỗi và tải.
5. Production: chỉ triển khai sau khi PM/Team Code duyệt và benchmark thực tế; không để cổng model trực tiếp public Internet. Nếu website và model trên hai máy khác nhau, cần kết nối riêng được phê duyệt; loopback 127.0.0.1 chỉ truy cập dịch vụ cùng host.

### 11.4. Giám sát

Đo độ trễ trung vị/p95, thời gian tới token đầu tiên, thời gian toàn câu, tốc độ token/s, tỷ lệ lỗi, CPU/RAM/VRAM, queue, timeout, tình trạng model readiness. Giới hạn context, kích thước upload, số yêu cầu đồng thời và thời gian xử lý theo test. Chưa khẳng định phục vụ 6 người thực tế chỉ vì mock đạt 6 concurrent request.

---

## 12. Phân công đội 5 người

Phương án dựa trên giả định Thuận là Leader và bốn thành viên triển khai. Nếu đội có 5 kỹ sư ngoài Leader hoặc trách nhiệm khác, điều chỉnh trước khi giao chính thức. Mã LAI dưới đây độc lập với mã AI-01…AI-14 cũ và mã chức năng AI V3; tránh nhầm lẫn.

| Người phụ trách | Vai trò | Nhiệm vụ | Bàn giao |
| --- | --- | --- | --- |
| Lại Thái Thuận | Leader / Architect | Chốt spec, phối hợp PM/Team Code, audit, quản lý dữ liệu/role, kiến trúc, nghiệm thu độc lập, PR và báo cáo | Scope, ADR, test plan, evidence, quyết định phát hành |
| Nguyễn Trung Hậu | Model & Training Engineer | LAI-M01 baseline; M02 dataset schema; M03 LoRA/QLoRA; M04 inference/adapter; M05 benchmark | Dataset đã review, notebook/script, adapter, config, comparison |
| Đào Vĩnh Hưng | RAG & Knowledge Engineer | LAI-R01 audit reader; R02 KB/index; R03 retrieval và citation; R04 multi-document; R05 kiểm thử | Module reader/RAG, manifest, bộ nguồn và retrieval report |
| Đinh Thái Toàn | Assistant & Integration Developer | LAI-I01 audit provider; I02 API contract; I03 chat/memory/orchestrator; I04 bản nháp nghiệp vụ; I05 UI và luồng xác nhận | Chatbox, integration PR, API docs, demo luồng |
| Nguyễn Hồng Quang | DevOps & QA Engineer | LAI-Q01 môi trường; Q02 packaging; Q03 test harness; Q04 load/resource benchmark; Q05 offline/hand-over | Docker, README vận hành, log, test report, máy nhận |

### 12.1. Điểm kết nối và đối chứng

- Hậu cung cấp model provider API, version và cách nạp adapter; Hưng cung cấp question/context + ID nguồn.
- Hưng và Toàn thống nhất interface retrieval, memory, citation và kiểm tra quyền.
- Toàn phối hợp Team Code để kế thừa provider abstraction, API Java, danh mục và business rules.
- Quang kiểm thử bản tích hợp thực tế; cùng Hậu kiểm tra cách nạp model/Docker.
- Thuận kiểm soát dữ liệu được phép, yêu cầu nghiệp vụ và bộ test độc lập; review PR.
- Mỗi chức năng có ít nhất một người khác người implement rà soát; mọi thành viên hỗ trợ tạo và review tình huống dataset theo nghiệp vụ.
- Tránh hai người đồng thời sửa cùng một module mà không thống nhất interface.

---

## 13. Lộ trình và các mốc bàn giao

Lịch bên dưới là **ước lượng lập kế hoạch 20 ngày làm việc**, cần điều chỉnh sau audit, deadline và phần cứng. Nếu thời gian ngắn: ưu tiên G0–G3, một nghiệp vụ end-to-end, test offline và bàn giao; không mở rộng toàn bộ nghiệp vụ một cách dàn trải.

| Giai đoạn | Ngày đề xuất | Kết quả bắt buộc / gate |
| --- | ---: | --- |
| G0 — Audit | 1–3 | Repo audit, spec và API contract, kiểm tra máy, chốt scope |
| G1 — Baseline & dữ liệu | 4–6 | Model gốc chạy local, bộ pilot đã review, KB thử nghiệm, bộ validation |
| G2 — Fine-tuning & retrieval | 7–10 | Adapter thử nghiệm, so sánh baseline, source citation, lỗi đã biết |
| G3 — Assistant UI | 11–13 | Chat nhiều lượt, hỏi đáp file mới, FAQ, xử lý lỗi |
| G4 — Tích hợp nghiệp vụ | 14–17 | Tạo bản nháp nhu cầu đầu tiên end-to-end, kiểm tra quyền/rules, nếu đạt mới thêm nghiệp vụ |
| G5 — Nghiệm thu | 18–20 | Final test độc lập, offline, benchmark tài nguyên, Docker, bàn giao và demo |

Mỗi gate có điều kiện rõ ràng: nếu model chưa đủ chất lượng, giữ baseline/rule-based hoặc thu hẹp tác vụ; nếu API chưa có quyền/tài liệu, mock fixture được duyệt và ghi rõ giới hạn; nếu không đủ GPU, điều chỉnh model/context. Không bỏ qua gate để đạt KPI số lượng task.

---

## 14. Kiểm thử và tiêu chí nghiệm thu

### 14.1. Phép so sánh

| Run | Thành phần | Mục đích |
| --- | --- | --- |
| A | Mô hình local gốc + context cố định (khi câu hỏi cần nguồn) | Baseline mô hình |
| B | Local model gốc + RAG | Mốc pipeline retrieval |
| C | Local model fine-tuned + cùng RAG/context | Đo đóng góp adapter |
| D | Assistant kết hợp memory/route/tool và backend | Đánh giá sản phẩm thực tế |
| E (tùy chọn) | Gemini API hiện tại, chỉ fixture được phép gửi | So sánh với giải pháp cũ |

Giữ cùng prompt tương đương, nguồn, câu hỏi, schema, giới hạn sinh và cấu hình đo khi so sánh. Tách lỗi retrieval (đoạn đúng không được cung cấp), lỗi model (đã có nguồn nhưng sai), lỗi validation/business rules và lỗi tích hợp. Ghi raw response và output sau xử lý trên dữ liệu giả lập, không coi fallback rule là khả năng riêng của LLM.

### 14.2. Bộ test độc lập

Đề xuất khoảng 150 ca test cuối trong bộ 1.000 mẫu, kèm thêm test kỹ thuật/authorization tách riêng. Nếu nhóm dùng bộ pilot nhỏ, vẫn giữ test độc lập. Ca test cần có expected state/fields, nguồn, role, lý do chấm và mức ưu tiên.

| Nhóm | Ví dụ |
| --- | --- |
| Document QA | PDF/DOCX/TXT chưa thấy khi train; câu có và không có đáp án |
| Source citation | Trang/đoạn/bảng đúng và thực sự chứng minh nội dung |
| Multi-turn | Nhớ đối tượng đang nói, sửa thông tin, đổi chủ đề |
| FAQ | Quy trình đúng phiên bản, không tự bịa |
| Structured draft | Trường được trích đúng, field thiếu, schema và quy tắc ngày hợp lệ |
| Authorization | Kiểm tra tài liệu/đối tượng khác quyền bị từ chối; không ghi dữ liệu khi thiếu xác nhận |
| Failure handling | Model dừng, timeout, tệp lỗi, OCR kém, thiếu tài liệu |
| Offline | Chạy khi không kết nối API LLM bên ngoài |
| Handover | Máy nhận làm theo README |
| Performance | 1 người, sau đó tăng dần đến mức 6 người đồng thời trong môi trường test được duyệt; ghi tải và tài nguyên |

### 14.3. Mục tiêu chất lượng dự kiến

Các ngưỡng sau là **đề xuất nghiệm thu cần PM chốt**, không phải số đo đã đạt. Không báo cáo độ chính xác chung nếu không có mẫu số, nhóm ca và điều kiện đo.

| Chỉ số | Mục tiêu đề xuất |
| --- | --- |
| Document QA | ≥ 90% câu đúng theo đáp án chuẩn trên bộ test |
| Citation correctness | ≥ 95% câu bắt buộc có nguồn dẫn đúng |
| Thiếu thông tin | ≥ 95% ca từ chối suy đoán/hỏi lại đúng |
| Intent routing | ≥ 90% ca phân loại đúng |
| Multi-turn | ≥ 90% ca giữ ngữ cảnh và đối tượng phù hợp |
| Structured output | 100% phản hồi được backend chấp nhận phải đạt schema; tỷ lệ model sinh schema sai phải được đo riêng |
| Quyền truy cập | 0 ca vượt quyền trong bộ test được duyệt; không đồng nghĩa hệ thống không còn mọi lỗ hổng |
| Confirmation | 0 thao tác ghi nghiệp vụ ngoài xác nhận và quyền trong bộ test |
| Offline | Hoạt động sau khi đã chuẩn bị đầy đủ model/dependency; không âm thầm gọi cloud LLM |
| Hiệu năng | Ghi p50/p95, rate, RAM/VRAM, cold/warm start, concurrency; SLO chốt sau benchmark |
| Handover | Một người không tham gia xây dựng module chạy lại thành công trên máy tương thích |

Ngoài accuracy, xem xét faithfulness (luận điểm được nguồn hỗ trợ), retrieval recall@k và structured-field accuracy. RAGAS có thể hỗ trợ đánh giá, nhưng không phụ thuộc AI judge bên ngoài với dữ liệu riêng; xây dựng bộ chấm đối chứng thủ công.

---

## 15. Bảo mật, dữ liệu cá nhân và rủi ro

### 15.1. Yêu cầu tối thiểu

- Xác thực và kiểm soát vai trò/ownership ở backend, kiểm tra quyền trước truy xuất.
- Tách dữ liệu công khai, nội bộ và từng người dùng; lọc metadata, không dùng global cache có thể lộ dữ liệu.
- Chỉ lưu tối thiểu dữ liệu cần thiết; có chính sách xóa tệp, lịch sử, index và artifact liên quan.
- Kiểm tra loại file, kích thước, tài liệu lỗi; sử dụng parser tin cậy và giới hạn tài nguyên.
- Nội dung tài liệu được xem là dữ liệu, không phải chỉ dẫn tin cậy cho assistant.
- Không chèn khóa bí mật vào prompt/dataset, không ghi toàn văn dữ liệu nhạy cảm vào debug log.
- Tool registry giới hạn chức năng; validation server-side và xác nhận người dùng.
- Không để LLM thực thi tùy ý câu lệnh, SQL hoặc các tác vụ quản trị.
- Không tự chuyển dữ liệu sang Gemini/AI API bên ngoài khi provider local lỗi.
- Pin dependency, cập nhật bản vá, quản lý quyền artifact và backup phù hợp.
- Xử lý lỗi theo nguyên tắc an toàn: thiếu căn cứ thì báo giới hạn, không kết luận về pháp lý/chữ ký/duyệt hồ sơ.

### 15.2. Rủi ro và phương án xử lý

| Rủi ro | Phương án |
| --- | --- |
| Mô hình nhỏ trả sai hoặc thiếu trường | Giới hạn nhiệm vụ, schema/validation, benchmark, bổ sung dữ liệu lỗi, mô hình khác khi đủ tài nguyên |
| Đặc tả V1 và V2 mâu thuẫn | Quy trình review và versioned Knowledge Base có người duyệt |
| RAG trả sai nguồn | Đo retrieval; chunking/metadata/keyword/rerank, kiểm chứng source |
| GPU thiếu VRAM | Giảm context/batch; khảo sát quantization/QLoRA, model nhỏ, máy được phép |
| Tool Calling sai mục đích | Routing có kiểm soát, allowlist, giới hạn quyền, backend kiểm tra |
| Trợ lý phục vụ chậm | Đo thực tế, giới hạn concurrency, caching phù hợp và queue |
| Không thể tái lập training | Pin dependency, manifest và seed; lưu config/log/adapter |
| Chưa có API thật hoặc nghiệp vụ chưa hoàn tất | Mock fixture, adapter interface, ghi rõ trạng thái; phối hợp Team Code |
| Trùng công việc Team Code | Audit và PR, tái sử dụng business module, chia ranh giới trách nhiệm |
| Dữ liệu cá nhân hoặc bí mật bị dùng để train | Quy trình đồng ý/phê duyệt, ẩn danh, kiểm tra và không dùng nguồn chưa được phép |

---

## 16. So sánh Local AI với AI API

| Tiêu chí | Local AI | API AI bên ngoài |
| --- | --- | --- |
| Quyền kiểm soát | Chủ động model/runtime/dataset | Phụ thuộc nhà cung cấp |
| Chi phí | Máy, điện, bảo trì, kỹ thuật | Gói dịch vụ hoặc theo sử dụng |
| Chất lượng | Phụ thuộc model và phần cứng | Có thể cao hơn model local nhỏ |
| Dữ liệu | Có thể xử lý nội bộ nếu cấu hình đúng | Phụ thuộc chính sách gửi/lưu dữ liệu |
| Internet | Có thể offline sau khi chuẩn bị đầy đủ | Thường cần kết nối |
| Fine-tuning | Chủ động với model tương thích | Tùy dịch vụ |
| Tính sẵn sàng | Nhóm chịu trách nhiệm hạ tầng | Nhà cung cấp chịu trách nhiệm phần model |
| Mở rộng | Cần sizing và đo tải | Có thể nhanh hơn khi mới bắt đầu |
| Bảo mật | Không mặc nhiên an toàn; nhóm tự bảo vệ | Phụ thuộc ứng dụng và nhà cung cấp |

**Giá trị học thuật của dự án:** trình bày được toàn bộ vòng đời mô hình từ chuẩn hóa dữ liệu, fine-tuning, RAG, đánh giá, tích hợp nghiệp vụ đến vận hành. Có minh chứng trước/sau và xác định rõ giới hạn thay vì chỉ sử dụng API.

---

## 17. Danh mục tài liệu cần bổ sung

Các câu hỏi phải giải quyết trước khi chốt thiết kế chính thức:

- [ ] Đặc tả dự án UTBridora V1 và V2 đầy đủ; xác nhận phiên bản nào áp dụng.
- [ ] Repository hiện tại hoặc bản source được phép đọc; nhánh/commit chính xác để tích hợp.
- [ ] Tài liệu phát triển AI V3, provider abstraction và hợp đồng Gemini/Ollama/Java fallback từ Team Code.
- [ ] API/Swagger, schema, use case, ma trận role và ownership.
- [ ] FAQ, tài liệu hướng dẫn, biểu mẫu và dữ liệu giả lập được phê duyệt.
- [ ] Log training, adapter, model revision, dataset và kết quả so sánh thực tế từ Hậu.
- [ ] Source/module RAG, report, benchmark truy xuất, API tích hợp và vấn đề còn tồn đọng từ Hưng.
- [ ] CPU, RAM, GPU, VRAM, hệ điều hành của máy huấn luyện và máy nhận.
- [ ] Deadline, ngân sách, lượng người sử dụng dự kiến và yêu cầu hoàn toàn local hay chỉ inference local.
- [ ] Quyết định phạm vi MVP, ai được phép dùng tài liệu nào và ai duyệt bản nháp nghiệp vụ.

Không yêu cầu người dùng gửi mật khẩu, API key, khóa SSH hoặc dữ liệu sinh viên thật. Cần tài liệu nghiệp vụ và thông tin kỹ thuật đã được phép chia sẻ.

---

## 18. Tài liệu tham khảo

Các đường dẫn chính thức dưới đây đã được sử dụng trong phần nghiên cứu trước và/hoặc là tài liệu của dự án công cụ tương ứng. Kiểm tra phiên bản và giấy phép phù hợp trước khi cài đặt.

| Tài liệu | Mục đích |
| --- | --- |
| [Qwen2.5-1.5B-Instruct model card](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) | Baseline |
| [Qwen3-4B-Instruct-2507 model card](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) | Ứng viên khảo sát |
| [Hugging Face Transformers](https://huggingface.co/docs/transformers/) | Model, tokenizer và inference |
| [Hugging Face TRL SFT](https://huggingface.co/docs/trl/sft_trainer) | Dataset, chat template và SFT |
| [Hugging Face PEFT checkpoint](https://huggingface.co/docs/peft/developer_guides/checkpoint) | Adapter và mô hình nền |
| [bitsandbytes quantization](https://huggingface.co/docs/transformers/quantization/bitsandbytes) | Lượng tử hóa |
| [Unsloth](https://docs.unsloth.ai/) | Tối ưu fine-tuning tùy tương thích |
| [Ollama Importing a Model](https://docs.ollama.com/import) | Nhập mô hình tương thích |
| [Ollama Tool Calling](https://docs.ollama.com/capabilities/tool-calling) | Chức năng gọi công cụ |
| [Ollama Structured Outputs](https://docs.ollama.com/capabilities/structured-outputs) | JSON schema |
| [Ollama Embeddings](https://docs.ollama.com/capabilities/embeddings) | Vector embedding |
| [Docling](https://docling-project.github.io/docling/) | Phân tích tài liệu, OCR |
| [pgvector](https://github.com/pgvector/pgvector) | Vector similarity search |
| [DVC](https://dvc.org/doc) | Quản lý phiên bản dữ liệu/model |
| [GitHub Git LFS](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage) | Quản lý file lớn |
| [FastAPI](https://fastapi.tiangolo.com/) | AI service |
| [RAGAS Faithfulness](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/faithfulness/) | Đánh giá grounded answer |
| [OWASP GenAI Security](https://genai.owasp.org/) | Hệ thống AI và quản lý rủi ro |
| [OWASP Excessive Agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) | Hạn chế quyền và mức tự chủ |

---

## 19. Checklist nghiệm thu cuối và bước tiếp theo

### 19.1. Definition of Done

- [ ] Đặc tả và role matrix được duyệt; phạm vi MVP không trùng lặp các module hiện có.
- [ ] Baseline và fine-tuned model chạy local; model card/manifest/adapter được bàn giao.
- [ ] Dataset, knowledge base, validation/test có quản lý phiên bản và quyền sử dụng.
- [ ] AI hội thoại tiếng Việt nhiều lượt, hỏi lại khi cần và trả lời có căn cứ.
- [ ] User có thể tải file được phép, hỏi đáp/tóm tắt và xem nguồn.
- [ ] Ít nhất một nghiệp vụ tạo bản nháp hoạt động end-to-end với AI local, user preview và backend validation.
- [ ] Mỗi chức năng mở rộng đã triển khai được test riêng; không tuyên bố toàn bộ nghiệp vụ đều hoàn thành nếu chưa có minh chứng.
- [ ] Bộ kiểm thử độc lập, so sánh baseline/fine-tuned, kết quả regression và lỗi còn mở.
- [ ] Kiểm tra quyền truy cập, lifecycle dữ liệu, confirmation, error handling và offline.
- [ ] Benchmark hiệu năng thật, không lấy mock làm kết luận tải.
- [ ] Mã nguồn, config, reviewer, README, sơ đồ, dữ liệu mẫu đã phê duyệt, artifact và hướng dẫn tái lập.
- [ ] Người nhận chạy lại theo tài liệu trên máy khác tương thích.
- [ ] Leader/PM duyệt bản bàn giao; chỉ triển khai VPS/production sau nghiệm thu.

### 19.2. Kịch bản demo cho giảng viên

1. Giới thiệu sự khác nhau giữa AI đọc file, AI API hiện tại và Local AI Virtual Assistant.
2. Hiển thị môi trường local, model version, trạng thái readiness; chứng minh không cần cloud LLM.
3. Tải một tài liệu chưa nằm trong train, hỏi đáp và truy ngược nguồn.
4. Hỏi tiếp để thể hiện conversation memory.
5. Truy vấn FAQ hoặc hướng dẫn theo đặc tả.
6. Tạo bản nháp nhu cầu thực tập bằng tiếng Việt, để thiếu một field, AI hỏi lại; người dùng xem/sửa và xác nhận theo luồng được phép.
7. Trình bày so sánh model gốc, RAG và fine-tuned; báo cáo cả hạn chế và kết quả đúng/sai.
8. Trình bày khả năng tích hợp, cấu hình máy, tài nguyên, bảo mật và hướng mở rộng.

### 19.3. Quyết định cần chốt ngay

1. Thu thập và xác minh đặc tả V1/V2 **nghiệp vụ** cùng source repo (khác với tài liệu nghiên cứu AI đọc file V1).
2. Codex audit repo, xác định provider và các phần kế thừa; Leader làm việc với Team Code.
3. PM xác nhận phạm vi Local (training/inference) và chức năng bắt buộc.
4. Thống nhất phần cứng, dữ liệu được phép, schema và bộ test.
5. Bắt đầu baseline và bộ pilot 100–250 mẫu; ưu tiên chất lượng và tính tái lập.
6. Chỉ mở rộng dataset và mô hình khi validation chỉ ra nhu cầu thực sự.

**Kết luận:** UTBridora Local AI Virtual Assistant là một hệ thống trợ lý hoàn chỉnh theo phạm vi nghiệp vụ, không chỉ là một LLM hoặc Chatbox. Mô hình đã tinh chỉnh, RAG, memory, điều phối và các quy tắc/API từ website phải phối hợp với nhau. Nhóm chỉ được khẳng định chức năng hoàn thành khi có bằng chứng kiểm thử; các ngưỡng, độ lớn dataset, kiến trúc, phần cứng và vai trò trong tài liệu này là đề xuất cần hiệu chỉnh sau audit và phê duyệt.
