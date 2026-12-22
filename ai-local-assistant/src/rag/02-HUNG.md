# Hưng • Team A • Document Reader & RAG • LAI-R01–R05

**Nhánh feature/ai-rag** · Xem [setup](../../docs/SETUP.md), [lịch bàn giao](../../team/IMPLEMENTATION_PLAN.md) và [contract](../../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-rag --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../../README.md)

## Phần việc của Hưng theo G0–G5

Bấm vào mốc để xem ai cần kết quả của mình và điều kiện qua mốc. Làm phần độc lập trước. Báo Thuận khi thiếu đầu vào, ghi vào [bảng theo dõi](../../team/PROGRESS.md).

| Mốc và hạn đề xuất | Task và việc bắt đầu | Điều kiện cho bước tiếp theo | Đầu ra và người nhận |
|---|---|---|---|
| [G0](../../team/IMPLEMENTATION_PLAN.md#g0) · 22/12 → 23/12 09h | **R01** · Đọc V1 tại 01c0e19. Kiểm tra Python 3.12, PyMuPDF, BGE-M3 và ba file mẫu giả lập. | Kiểm tra reader riêng nếu đủ môi trường. Chờ SHA để tạo nhánh và chạy mock chung. | Gửi Hậu, Toàn ví dụ đoạn có ID và trang hoặc mục. Báo Quang thư viện thiếu. |
| [G1](../../team/IMPLEMENTATION_PLAN.md#g1) · 23/12 12h và 17h | **R01, R02, R05** · 12h giao một đoạn có nguồn. Chạy đủ suite reader, thử PDF text, DOCX có bảng, TXT mới. Ghi rõ phần không đọc được. | Sau khi được duyệt nguồn, lập KB nhỏ có ID, version, scope, hiệu lực và vị trí. Thử lấy đoạn trên dữ liệu mẫu. | Trước 17h gửi Toàn, Hậu kết quả truy xuất mẫu. Gửi Quang câu có và thiếu đáp án cùng vị trí chuẩn. |
| [G2](../../team/IMPLEMENTATION_PLAN.md#g2) · 24/12 12h và 17h | **R02, R03, R05** · Lọc ID, scope và version trước truy xuất. Đo recall@k trên bộ phát triển, kiểm hai file trùng tên khác quyền và câu thiếu dữ kiện. | Khi dịch vụ của Hậu sẵn sàng thì gửi 1–4 đoạn hợp lệ, mỗi đoạn đúng một trong hai trường page hoặc section. Có thể thử với model nền trước adapter. | 12h gửi Toàn mapping ID về nguồn. 17h giao Quang kết quả đo và log thử nối ghi đúng phiên bản. |
| [G3](../../team/IMPLEMENTATION_PLAN.md#g3) · 24/12 chiều → 25/12 12h | **R03, R04, R05** · Dùng file mới và FAQ được duyệt. Kiểm bằng chứng từng trích dẫn, phiên bản cũ, thu hồi. Tóm tắt theo mục và ghi phần đã đọc. | Khi model sẵn sàng, đối chiếu nhãn với đoạn gốc. Nếu thiếu phần đầu, giữa hoặc cuối, báo giới hạn bao phủ. | Giao Toàn nguồn mở được trong phạm vi quyền. Giao Quang bảng câu hỏi, vị trí và phần tóm tắt còn thiếu. |
| [G4](../../team/IMPLEMENTATION_PLAN.md#g4) · Chuẩn bị từ 23/12 → 25/12 17h | **R04, R05** · Với câu nhập chữ, tiếp tục sửa lỗi nguồn G3, kiểm thu hồi và hướng dẫn dựng index. Không cần tạo tài liệu giả cho model. | Nếu dùng file hỗ trợ điền, chờ T1 và kiểm lại phạm vi trước khi đưa bằng chứng. Java quyết định mã danh mục. | Gửi Toàn dữ kiện có nguồn nếu cần. Gửi Quang ca tài liệu không đủ căn cứ và cách xóa index. |
| [G5](../../team/IMPLEMENTATION_PLAN.md#g5) · 26/12 → 27/12 17h | **R02, R03, R04, R05** · Chốt phiên bản KB, parser, embedding, cấu hình chunk và mapping. Viết cách dựng lại, thu hồi, xóa và kiểm tra cache. | Nhận kết quả chạy độc lập để phân loại lỗi nguồn, đo recall@k, citation và độ bao phủ theo phiên bản. | Gửi người nhận hướng dẫn dựng index và kiểm tra một nguồn mới. Gửi Thuận kết quả có tử số và mẫu số. |

## Trình tự thực hiện

1. R01 — Dùng `origin/feature/ai-local-dao-vinh-hung` tại 01c0e19, đưa phần đã review bên trong V1/AI_Document_Assistant vào `ai-local-assistant/src/rag/`, giữ app, scripts, tests và requirements.txt. Chỉ dùng mẫu được duyệt tại máy thử. V2 Advisory ở phạm vi riêng. Chạy lại reader trên PDF text, DOCX có bảng và TXT UTF-8 giả lập mới. Ghi trang, mục, hàng hoặc dòng thật. Tệp scan chưa hỗ trợ cần báo rõ.
2. R02 — Đề xuất manifest có document_id, version, source_type, owner_scope, hiệu lực, trạng thái và vị trí. Nhận danh sách được phép từ Java. Lọc quyền trước truy xuất và trước trả context. Tách KB công khai và tài liệu phiên. Xóa cache, index và tham chiếu khi quyền đổi.
3. R03 — Đo cấu hình hiện có rồi so sánh một thay đổi mỗi lần. Theo báo cáo ban đầu có BGE-M3, SQLite và chunk 240 ký tự, overlap 40, top 3, ngưỡng 0,48. Xác nhận theo code. Tính recall@k trên câu có nguồn chuẩn, ghi riêng ca thiếu dữ liệu. Tách rule trích xuất khỏi kết quả LLM.
4. R04 — Dùng các mục của tài liệu để tổng hợp và ghi coverage. Trả thiếu căn cứ nếu không có nguồn. Chứng minh trích dẫn bằng nội dung, không chỉ khớp nhãn. Hoãn OCR và so sánh nhiều tài liệu nâng cao khi MVP chưa đạt.
5. R05 — Giao Toàn kết quả retrieval trước D1 17h. Ánh xạ tối đa 4 context sang Hậu, mỗi đoạn có id, text và đúng một trong hai trường page hoặc section. Giữ version, scope, score ngoài payload PoC. Kiểm tra dữ liệu vượt token budget trước khi gọi.

## Kiểm tra và bàn giao

Lệnh kiểm tra từ repo sau fetch:

```powershell
git log -1 --oneline origin/feature/ai-local-dao-vinh-hung
git ls-tree -r --name-only origin/feature/ai-local-dao-vinh-hung -- ai-service/ai-local
```

Trong checkout V1 tại ai-service/ai-local/V1/AI_Document_Assistant, dùng môi trường Python 3.12 riêng đã cài requirements.txt. Dùng thư mục thử nghiệm riêng với 3 file mẫu được duyệt và outputs mới. Chạy tuần tự, dừng khi một bước lỗi. Bước export_embeddings cần BGE-M3 trong Ollama local 11434. demo_ai14_v3 cần Hậu ready 18092.

```powershell
python -X utf8 -m unittest discover -s tests -p "test_*.py"
python -X utf8 -m scripts.auto_report_v8 --offline data/HS002.txt
python -X utf8 -m scripts.export_preprocessed
python -X utf8 -m scripts.export_chunks
python -X utf8 -m scripts.export_embeddings
python -X utf8 -m scripts.build_vector_store
python -X utf8 -m scripts.demo_ai14_v3
```

Đọc scripts/demo_ai14_v3.py để tái dùng mapping DOC001 → đoạn gốc khi nối Hậu ở 18092. Trong app/semantic_search.py thay thiết kế get_all + lọc tên bằng truy xuất theo scope và version ngay tại storage. Không trộn index giữa tài khoản. V8 offline kiểm tra trích xuất trực tiếp, chưa chứng minh model hoạt động. Gửi Hậu và Quang fixture gồm câu hỏi, source ID, vị trí chuẩn, context thực tế, expected, actual và phiên bản parser/embedding. Có ca hai người khác quyền, file bị thu hồi, hai bản khác ngày, file rỗng và câu không có đáp án.

## Prompt cho agent sau khi đọc tài liệu

Thay `<G>` bằng mốc Thuận giao, ví dụ `G2`. Dùng lại cho từng mốc.

> Tôi là Hưng, đang nhận <G> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và mục tương ứng trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Đối chiếu PoC 01c0e19, kiểm tra phạm vi trước truy xuất, version và vị trí nguồn. Dùng file giả lập đã duyệt. Không tạo UI chat hay thay T4. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
