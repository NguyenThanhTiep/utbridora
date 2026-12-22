# Hưng • Team A • Document Reader & RAG • LAI-R01–R05

**Nhánh feature/ai-rag** · Xem [setup](../../docs/SETUP.md), [lịch bàn giao](../../team/IMPLEMENTATION_PLAN.md) và [contract](../../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-rag --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../../README.md)

[Trang giao việc và mẫu PR](../../team/HANDOFF.md) · [Các mốc G0–G5](../../team/IMPLEMENTATION_PLAN.md)

## Các task theo thứ tự thực hiện

**Bắt đầu LAI-R01.** PR đầu đưa reader và unit test đã rà soát vào `src/rag/` của Local AI. Index, retrieval và tích hợp provider tách tiếp để Toàn có thể nhận fixture sớm. Dùng Python 3.12 và dependency từ PoC đã kiểm tra.

### LAI-R01 · Reader PDF text, DOCX, TXT · G0–G1

1. Dùng commit `01c0e19` tại thư mục `ai-service/ai-local/V1/AI_Document_Assistant`. Đưa các phần liên quan trong `app/`, test parser và dependency đã rà soát sang thư mục của mình. Giữ import chạy được. V2 Advisory, index, outputs và dữ liệu nghiên cứu giữ ở nơi đang được quản lý.
2. Tạo ba file giả lập mới đã duyệt. PDF text phải có giá trị ở trang xác định, DOCX có mục hoặc bảng, TXT UTF-8 có dấu. Ghi expected về trang, mục hoặc dòng. Thử file rỗng, lỗi và bản scan, mô tả giới hạn OCR.
3. Chạy unit test reader với PyMuPDF và dependency cần thiết. Tách kết quả trên máy của mình khỏi số liệu nghiên cứu trước đó.

**Đạt khi** ba loại file trả đúng văn bản và vị trí, lỗi có thông báo. **Giao D1 12h** một đoạn có nguồn cho Hậu, Toàn. **D1 17h** giao Quang kết quả ba định dạng và lệnh tái lập.

### LAI-R02 · KB và scope · G1–G2

1. Lập manifest với document ID, version, nguồn, owner/scope, hiệu lực và vị trí. Tách KB công khai và tài liệu phiên. Chỉ tạo index từ nguồn được duyệt.
2. Dùng BGE-M3 trên Ollama local theo PoC và SQLite. Java cấp danh sách ID/version được phép sau kiểm quyền. Tầng lưu trữ lọc theo tập này trước khi xếp hạng. Bỏ luồng `get_all` rồi lọc tên dùng chung.
3. Kiểm hai file trùng tên khác scope, thay version và thu hồi. Chặn nguồn cũ trên request kế tiếp và xử lý index, cache, tham chiếu theo chính sách.

**Đạt khi** fixture chỉ lấy đúng tập ID/version được cấp và không trả đoạn bị thu hồi. **Giao** Toàn cách truyền scope, Quang bảng dữ liệu giả lập và ca hồi quy.

### LAI-R03 · Retrieval và trích dẫn · G2–G3

1. Đối chiếu chunk 240 ký tự, overlap 40, top 3 và ngưỡng 0,48 với caller và cấu hình thật trước khi đo. Chốt budget theo độ dài và giới hạn API model. Đo recall@k trên câu có nguồn chuẩn và tách ca thiếu dữ kiện.
2. Giữ ánh xạ chunk → document/version/vị trí/bằng chứng. Dẫn đúng đoạn chứng minh nội dung. Trả thiếu căn cứ nếu kết quả không đủ thay vì lấy đoạn gần nhất bất kể điểm.

**Đạt khi** QA kiểm lại được tử số/mẫu số, vị trí và scope đúng. **Giao** Quang báo cáo retrieval/citation, Toàn ví dụ nguồn để hiển thị.

### LAI-R04 · Tóm tắt theo phạm vi và xử lý lỗi · G3–G5

1. Dùng các mục đầu, giữa, cuối để lập phạm vi tóm tắt. Ghi mục được đọc, mục thiếu và vị trí dẫn chứng. Không dùng top-k làm đại diện cho cả tài liệu.
2. Thử dữ liệu mâu thuẫn, version cũ, câu không có đáp án và file được thu hồi. Nếu phạm vi còn thiếu ở điều kiện gần giới hạn, trả thông báo giới hạn. Để OCR và đa tài liệu nâng cao ngoài sprint.

**Đạt khi** ca Q02, Q03 và Q10 có nguồn đúng, mô tả độ bao phủ và từ chối đúng. **Giao** Quang báo cáo, người nhận hướng dẫn dựng lại và dọn KB.

### LAI-R05 · Nối context qua Hậu và Toàn · G1–G5

1. G1 giao fixture truy xuất sớm để Toàn dựng UI. Dùng `scripts/demo_ai14_v3.py` tham chiếu mapping. Chỉ gửi cho model 1–4 context hợp lệ và lưu version, scope, score ở phía module gọi.
2. G2 nối khi /ready của Hậu sẵn sàng. Test bằng baseline được phép nếu adapter chưa kịp. Đối chiếu ID trả về với passage gốc, kiểm thiếu context và ID lạ. Ghi tách kết quả rule và model thật.
3. G3 kiểm context thực tế đi qua Java/orchestrator cùng Toàn. Nếu dùng file cho G4, chờ T1 duyệt và đánh giá quyền như G3. G5 khóa manifest KB/index và phiên bản parser, embedding.

**Đạt khi** Toàn nhận nguồn hợp lệ, Hậu nhận context đúng schema và Quang tái lập được. **Giao** mẫu context D1 17h và bản thử nối D2 17h.

## Kiểm tra và bàn giao

Lệnh kiểm tra từ repo sau fetch:

```powershell
git log -1 --oneline origin/feature/ai-local-dao-vinh-hung
git ls-tree -r --name-only 01c0e19 -- ai-service/ai-local/V1/AI_Document_Assistant
```

Trong checkout V1 tại ai-service/ai-local/V1/AI_Document_Assistant, dùng môi trường Python 3.12 riêng đã cài requirements.txt. Chạy unit test và kiểm tra nhanh bằng `data/fixture.txt` giả lập đã duyệt.

```powershell
python -X utf8 -m unittest discover -s tests -p "test_*.py"
python -X utf8 -m scripts.auto_report_v8 --offline data/fixture.txt
```

Với pipeline dưới đây, PoC gốc trỏ tới tên file cố định và đáp án mẫu. Khi thử ba file mới, đổi đầu vào và kỳ vọng trong bản thử để khớp fixture đã duyệt. Bước export_embeddings cần BGE-M3 trong Ollama local 11434. demo_ai14_v3 cần Hậu ready 18092.

```powershell
python -X utf8 -m scripts.export_preprocessed
python -X utf8 -m scripts.export_chunks
python -X utf8 -m scripts.export_embeddings
python -X utf8 -m scripts.build_vector_store
python -X utf8 -m scripts.demo_ai14_v3
```

Đọc scripts/demo_ai14_v3.py để tái dùng mapping DOC001 → đoạn gốc khi nối Hậu ở 18092. Trong app/semantic_search.py thay thiết kế get_all + lọc tên bằng truy xuất theo scope và version ngay tại storage. Không trộn index giữa tài khoản. V8 offline kiểm tra trích xuất trực tiếp, chưa chứng minh model hoạt động. Gửi Hậu và Quang fixture gồm câu hỏi, source ID, vị trí chuẩn, context thực tế, expected, actual và phiên bản parser/embedding. Có ca hai người khác quyền, file bị thu hồi, hai bản khác ngày, file rỗng và câu không có đáp án.

## Prompt cho agent sau khi đọc tài liệu

Thay `<MÃ TASK>` bằng mã được giao ở trên, ví dụ mã bắt đầu của mình. Dùng lại cho từng task.

> Tôi là Hưng, đang nhận <MÃ TASK> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và điều kiện mốc liên quan trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Dùng mẫu bàn giao tại ai-local-assistant/team/HANDOFF.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Đối chiếu PoC 01c0e19, kiểm tra phạm vi trước truy xuất, version và vị trí nguồn. Dùng file giả lập đã duyệt. Không tạo UI chat hay thay T4. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
