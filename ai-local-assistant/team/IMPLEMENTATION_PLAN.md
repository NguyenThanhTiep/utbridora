# Phân công G0–G5 cho UTBridora Local AI

**Thuận điều phối một trợ lý chung.** G là mốc kiểm tra đầu ra, D0 là lúc Thuận phát hành, D1–D5 là các ngày làm việc được đội chốt trong [trang giao việc](HANDOFF.md). Có thể bắt đầu một việc ngay khi đủ đầu vào của chính việc đó và được giao. Đến hạn mà chưa đạt thì ghi phần thiếu, người xử lý và giờ thử lại.

| Mốc | Hạn đề xuất, giờ Việt Nam | Làm song song | Phải theo thứ tự |
|---|---|---|---|
| [G0](#g0) Nền tảng | D0 → D1 09h | 5 người kiểm tra nguồn, máy và giao diện | Thuận công bố SHA trên remote → 4 người tách nhánh, chạy kiểm tra → Thuận xác nhận 4/4 |
| [G1](#g1) Pilot | D1 12h và 17h | Hậu chạy model nền, Hưng đọc file, Toàn dựng UI mẫu, Quang thử contract | Duyệt nguồn và tách nhóm trước khi tạo biến thể. Duyệt pilot trước khi train |
| [G2](#g2) Core | D2 12h và 17h | Train, retrieval, memory, Docker | Hưng có đoạn hợp lệ + Hậu ready → thử nối → Toàn và Quang kiểm kết quả |
| [G3](#g3) Trợ lý | D3 12h | Từng cặp thử trước, UI tiếp tục với mẫu | Hậu + Hưng → Toàn ghép với Java → Quang thử toàn luồng |
| [G4](#g4) Nghiệp vụ | D3 17h | Làm preview từ G1, thử T5 song song G3 | Chốt cách sinh nháp + T5 đủ quyền và danh mục → Toàn nối → Quang đo số bản ghi |
| [G5](#g5) Bàn giao | D4–D5 17h | Cả đội chuẩn bị tài liệu và test từ sớm | G3 và G4 đạt trên cùng bản → Thuận khóa phiên bản → Quang kiểm độc lập → người nhận dựng lại → Thuận kết luận |

**D3 là demo nội bộ.** D5 là mục tiêu có điều kiện. Thuận công bố ngày thực tế, khung giờ GPU, máy nhận và quyền thử với cả đội. Chỉ tính các ngày cuối tuần khi có lịch làm việc đã thống nhất. Đây là lịch đề xuất rút gọn từ [kế hoạch §13–14](../docs/PLAN.md). Giữ nguyên điều kiện nghiệm thu §18.

## Cách giao việc

1. Thuận gửi [README](../README.md) và mốc đang giao. Mỗi người đọc [AGENTS](../../AGENTS.md), mở phiếu của mình để lấy nhánh, vị trí mã, công nghệ, lệnh thử và prompt. Dùng [setup](../docs/SETUP.md) và [contract v0.1](../contracts/API_CONTRACT.md) làm điểm chung.
2. Đọc một hàng từ trái qua phải. Cột đầu vào chỉ chặn bước được nêu. Mã M01 viết gọn cho LAI-M01. Một mã có thể kéo dài nhiều mốc. LAI-Q03 là việc của Quang, còn “ca Q03” là phép thử trong [TEST_PLAN](../qa/TEST_PLAN.md).
3. 09h báo mục tiêu, 12h đổi mẫu hoặc SHA thử được, 17h cập nhật [PROGRESS](PROGRESS.md). Bàn giao kèm mốc, mã task, người nhận, SHA/PR, phiên bản, lệnh, dữ liệu mẫu, kỳ vọng, kết quả, chế độ và lỗi. Người nhận chạy lại rồi xác nhận.
4. Khi chờ quá 30 phút, báo Thuận người đang giữ đầu vào, ảnh hưởng và hạn cần. Báo ngay nếu sai quyền hoặc ghi ngoài xác nhận. Tiếp tục phần độc lập. Tách MOCK, RULE, REAL_MODEL, E2E và ghi rõ phần nào còn giả lập.
5. PR nhỏ từ nhánh cá nhân vào `feature/ai-local-assistant`. Hậu ↔ Hưng, Toàn ↔ Quang review chéo, Thuận duyệt. PR của Thuận cần người khác review. Thay đổi giao diện cần cả bên gửi và nhận đối chiếu. Không tự đổi API, schema, runtime, quyền hay Compose chung.

**Thuận cần lấy quyết định sớm** về dữ liệu được dùng cho KB và training, chính sách chạy local, ngưỡng chấm, SHA AI V3, quyền file T1, đường tạo nháp không có context và tài khoản T5. Ghi người duyệt, hạn trả lời và phạm vi bị chặn trong PROGRESS. Chỉ thử trên dữ liệu và môi trường được phép. Giữ OCR, nhiều tài liệu nâng cao, đổi model lớn, HR, Freelance và avatar ngoài đợt này.

## G0

**Nền tảng chung · D0 → D1 09h**

Cả năm bắt đầu cùng lúc. Thuận phát hành mốc nguồn trước khi bốn người tách nhánh. Mỗi người có thể bắt đầu phần G1 đã giao ngay khi xác nhận xong phần G0 của mình.

| Người và task | Có thể làm ngay khi nhận phần việc | Đầu vào cần chờ và bước tiếp theo | Giao gì cho ai |
|---|---|---|---|
| [Thuận](00-THUAN.md) · L01, L02, L03 | Đối chiếu 3 SHA, rà phạm vi, gửi PM/T1/T5 danh sách quyết định còn mở. Chốt v0.1 với cả đội. | Nhận phản hồi 4 người, kiểm tra gói, mock và checkout sạch. Sau khi G0 được đưa lên remote theo quyền, đối chiếu SHA. | Gửi cả đội nhánh, SHA G0, phiên bản contract và danh sách giới hạn. Thu 4 xác nhận. |
| [Hậu](../src/model/01-HAU.md) · M01 | Kiểm kê PoC 238eda6, model, tokenizer, adapter, checksum, GPU và CUDA. Báo rõ nếu thiếu gói. | Chạy thử PoC riêng khi có gói. Chờ SHA để tạo nhánh và chạy mock chung. | Gửi Thuận, Quang cấu hình máy và trạng thái gói. Gửi Hưng, Toàn giới hạn đầu vào. |
| [Hưng](../src/rag/02-HUNG.md) · R01 | Đọc V1 tại 01c0e19. Kiểm tra Python 3.12, PyMuPDF, BGE-M3 và ba file mẫu giả lập. | Kiểm tra reader riêng nếu đủ môi trường. Chờ SHA để tạo nhánh và chạy mock chung. | Gửi Hậu, Toàn ví dụ đoạn có ID và trang hoặc mục. Báo Quang thư viện thiếu. |
| [Toàn](../src/assistant/03-TOAN.md) · I01 | Lần theo PortalAssistant → AssistantController và DemandEditor. Liệt kê trường, session, quyền và giới hạn. | Trao đổi với Hậu về câu không có file. Chờ SHA để tạo nhánh và chạy mock chung. | Gửi Thuận, Quang bảng Chat/Answer, điểm nối T1/T5 và quyết định cần Team Code. |
| [Quang](../qa/04-QUANG.md) · Q01 | Thu cấu hình 5 máy, tìm máy train, máy demo và người dựng lại. Thử mock ngay từ checkout hoặc ZIP. | Chờ SHA để tạo nhánh, thử lại trên checkout sạch và đối chiếu kết quả của cả đội. | Gửi Thuận ma trận máy, lệnh, phiên bản và danh sách ai còn thiếu môi trường. |

**Điều kiện qua G0.** Thuận kiểm tra được SHA trên `origin/feature/ai-local-assistant`, 4/4 xác nhận đúng nhánh gốc, đọc phiếu, chạy 8/8 mock và kiểm tra môi trường phần mình. Mọi giới hạn có người xử lý. Thiếu SHA thì chỉ chuẩn bị ở máy riêng và thử ZIP, chưa tách nhánh từ mốc cũ.

Từng người gửi `nhánh cá nhân • SHA gốc • Python • mock đạt/tổng • kiểm tra module • vướng mắc`. Mock qua chỉ xác nhận giao diện mẫu. Thiếu quyền dữ liệu thật thì ghi chặn phần liên quan và dùng mẫu giả lập được duyệt.

## G1

**Chạy thử từng phần · D1 12h và 17h**

Bốn luồng độc lập sau khi nhận G0. Lúc 12h đổi mẫu đầu tiên để kiểm tra tương thích, 17h nộp kết quả. Hậu không cần chờ Hưng đọc xong ba file để chạy model nền.

| Người và task | Có thể làm ngay khi nhận phần việc | Đầu vào cần chờ và bước tiếp theo | Giao gì cho ai |
|---|---|---|---|
| [Thuận](00-THUAN.md) · L02, L03, L04 | Chỉ định người duyệt dữ liệu, chốt quyền KB và training riêng. Cùng Quang giữ riêng nhóm test trước khi sinh biến thể. | Nhận M02, R02 để kiểm mẫu và phân tách. Chốt với Team Code đường tạo nháp không có context, quyền file và tài khoản thử. | Gửi Hậu, Hưng danh sách nguồn và phiên bản được duyệt. Trả Toàn quyết định hoặc hạn trả lời. |
| [Hậu](../src/model/01-HAU.md) · M01, M02 | 12h thử /ready và một /v1/analyze có context mẫu. Ghi kết quả model nền, revision, cấu hình, lỗi và tài nguyên. | Chỉ dùng nguồn được duyệt. Chia theo nhóm trước khi sinh biến thể, rà 50 mẫu cũ, kiểm trùng, tách metadata, trình duyệt pilot 100–250 mẫu. | Gửi Hưng, Toàn mẫu vào/ra lúc 12h. 17h giao Thuận, Quang manifest, baseline và thống kê từng tập. |
| [Hưng](../src/rag/02-HUNG.md) · R01, R02, R05 | 12h giao một đoạn có nguồn. Chạy đủ suite reader, thử PDF text, DOCX có bảng, TXT mới. Ghi rõ phần không đọc được. | Sau khi được duyệt nguồn, lập KB nhỏ có ID, version, scope, hiệu lực và vị trí. Thử lấy đoạn trên dữ liệu mẫu. | Trước 17h gửi Toàn, Hậu kết quả truy xuất mẫu. Gửi Quang câu có và thiếu đáp án cùng vị trí chuẩn. |
| [Toàn](../src/assistant/03-TOAN.md) · I01, I02, I04 | 12h chạy fixture chat, map answer sang reply. Tách FAQ, tài liệu, tóm tắt, draft và hỏi lại. | Dùng fixture draft để hiển thị 5 Java, chưa ghi. Thử lỗi bận và từ chối. Chưa cần model hoặc RAG thật. | 17h giao Quang cách chạy UI mẫu, ảnh preview và trạng thái lỗi. Gửi Thuận các trường T5 còn thiếu. |
| [Quang](../qa/04-QUANG.md) · Q01, Q03 | Chạy mock trên máy thứ hai. Kiểm tra 5 fixture và lỗi sai khóa, sai JSON, thừa trường. Tạo bảng expected/actual. | Cùng Thuận tách trước nhóm test kín. Khi có UI và mẫu của A, đối chiếu giao diện, version và kết quả. | 17h báo cả đội ca Q01, sai lệch cần sửa và máy còn thiếu. Chỉ chia sẻ bộ phát triển. |

**Điều kiện qua G1.** Có baseline thật tái lập, pilot và KB có phiên bản được duyệt, bộ test độc lập tách riêng, ba loại file có vị trí nguồn, giao diện mock và ca Q01 qua. Chưa được duyệt pilot thì giữ M03 ở trạng thái chờ, các luồng khác tiếp tục.

Dùng đúng JSON trong `contracts/examples/` cho mock 18093. Câu tự do, memory, quyền thật và model thật cần bằng chứng riêng. Nếu chưa chốt đường tạo nháp, báo ngay ảnh hưởng G4.

## G2

**Model, truy xuất, hội thoại và môi trường · D2 12h và 17h**

M03 cần pilot đã duyệt. R03 cần KB và embedding. I03 dùng giao diện mẫu. Q02 dựng môi trường theo cấu hình đã thống nhất. Chỉ bước nối Hưng → Hậu cần hai bên cùng sẵn sàng.

| Người và task | Có thể làm ngay khi nhận phần việc | Đầu vào cần chờ và bước tiếp theo | Giao gì cho ai |
|---|---|---|---|
| [Thuận](00-THUAN.md) · L03, L04 | Rà PR từng module, phiên bản dữ liệu, quyền và kế hoạch ngắt mạng. Phân giờ GPU cho train và inference nếu dùng chung. | Nhận bằng chứng từng module, kiểm tra tương thích giao diện và kết quả thử nối. | 17h thông báo SHA từng PR, phiên bản dùng demo và các lỗi còn chặn G3 hoặc G4. |
| [Hậu](../src/model/01-HAU.md) · M03, M04, M05 | Khi có baseline, pilot duyệt và GPU, chạy thử SFT/QLoRA nhỏ, kiểm mask, seed, loss, VRAM rồi train. Chọn checkpoint bằng validation. | Nạp lại adapter trong tiến trình mới. Thử readiness, context hợp lệ, rỗng, quá giới hạn và khi bận. So cùng cấu hình trên validation. | 12h báo Hưng, Toàn phiên bản nào sẵn sàng. 17h gửi Quang checksum, lệnh nạp và so sánh sơ bộ. |
| [Hưng](../src/rag/02-HUNG.md) · R02, R03, R05 | Lọc ID, scope và version trước truy xuất. Đo recall@k trên bộ phát triển, kiểm hai file trùng tên khác quyền và câu thiếu dữ kiện. | Khi dịch vụ của Hậu sẵn sàng thì gửi 1–4 đoạn hợp lệ, mỗi đoạn đúng một trong hai trường page hoặc section. Có thể thử với model nền trước adapter. | 12h gửi Toàn mapping ID về nguồn. 17h giao Quang kết quả đo và log thử nối ghi đúng phiên bản. |
| [Toàn](../src/assistant/03-TOAN.md) · I02, I03 | Dùng dữ liệu mẫu để thử intent, hỏi lại, đổi tài liệu, logout và giới hạn lịch sử theo user, tổ chức, phiên. Chuẩn bị sửa 5 → 7. | Có kết quả R05 và M04 thì thay từng phần mock, kiểm lỗi JSON, timeout, giữ form. Java kiểm lại quyền mỗi lượt. | Giao Quang các kịch bản hội thoại, cách bật từng chế độ và kết quả thử Java. Báo rõ phần còn mock. |
| [Quang](../qa/04-QUANG.md) · Q02, Q03 | Thử cấu hình Docker riêng đã duyệt, host, mạng nội bộ, cache, volume, health và readiness. Chuẩn bị test lỗi và hồi quy. | Có từng dịch vụ thì kiểm phiên bản, kết nối, khởi động lại và chặn cloud. Chạy contract trước khi ghép UI. | Gửi cả đội lệnh dựng lại, log đã lọc, ca lỗi theo dịch vụ và trạng thái máy nhận. |

**Điều kiện qua G2.** Nạp lại được adapter và chạy suy luận thật, đo được retrieval có kiểm quyền, nối được context thật vào model. Có bằng chứng memory, intent và runtime chạy lại. Model nền có thể dùng thử tích hợp sớm, phần kiểm chứng adapter vẫn phải hoàn tất.

Nếu máy train bận, ưu tiên một khung giờ inference cho Hưng và Toàn. Quang kiểm thử từng dịch vụ ngay khi có bản chạy, không giữ cả đội chờ một phiên test chung.

## G3

**Trợ lý hỏi đáp có nguồn · D2 chiều → D3 12h**

Có thể thử từng cặp từ G2. Để chạy trọn luồng, Toàn cần model của Hậu, nguồn đã lọc của Hưng và Java xác thực. Quang kiểm thử bản tích hợp. Phần upload thật cần quyết định T1 riêng.

| Người và task | Có thể làm ngay khi nhận phần việc | Đầu vào cần chờ và bước tiếp theo | Giao gì cho ai |
|---|---|---|---|
| [Thuận](00-THUAN.md) · L02, L04, L05 | Xác nhận với PM/T1 nguồn FAQ, mục đích sử dụng file, quyền, giới hạn, scanner và cách thu hồi. | Nhận kết quả từng đường FAQ, file, nhiều lượt và lỗi. Tách rõ kiểm tra bằng file mẫu và upload qua portal. | Gửi Quang, Toàn phạm vi được demo và trạng thái từng ca. Chuyển lỗi về đúng chủ module. |
| [Hậu](../src/model/01-HAU.md) · M04, M05 | Cấp bản suy luận local đã xác định version. Thử thiếu bằng chứng, bận, dừng model và giới hạn context. | Nhận đoạn thực tế từ Hưng, phân loại lỗi sinh câu trả lời và lỗi chọn nguồn cùng Hưng. | Giao Toàn, Quang phản hồi, version và cách tái lập trường hợp sai. Không gắn nhãn tuned khi chỉ chạy base. |
| [Hưng](../src/rag/02-HUNG.md) · R03, R04, R05 | Dùng file mới và FAQ được duyệt. Kiểm bằng chứng từng trích dẫn, phiên bản cũ, thu hồi. Tóm tắt theo mục và ghi phần đã đọc. | Khi model sẵn sàng, đối chiếu nhãn với đoạn gốc. Nếu thiếu phần đầu, giữa hoặc cuối, báo giới hạn bao phủ. | Giao Toàn nguồn mở được trong phạm vi quyền. Giao Quang bảng câu hỏi, vị trí và phần tóm tắt còn thiếu. |
| [Toàn](../src/assistant/03-TOAN.md) · I02, I03, I05 | Nối chat → Java → điều phối → RAG → model → UI. Hiển thị nguồn, hỏi tiếp, đổi file, đổi tài khoản và thử thiếu dữ kiện. | Chỉ bật upload khi T1 duyệt binding, purpose, scanner CLEAN và quyền. Chờ M04, R05 trước khi ghi nhận luồng thật. | Gửi Quang bản tích hợp, tài liệu thử, bước tái lập, ID yêu cầu và bằng chứng chuyển phiên an toàn. |
| [Quang](../qa/04-QUANG.md) · Q03, Q04 | Soạn trước ca Q02–Q04, Q07, Q10. Thử từng dịch vụ với dữ liệu giả lập đã duyệt. | Nhận SHA tích hợp từ Toàn rồi chạy từ UI, kiểm nguồn, cách ly, thu hồi, lỗi model và lưu trạng thái. | Gửi Thuận bảng kết quả và chuyển lỗi truy xuất cho Hưng, sinh cho Hậu, phiên hoặc UI cho Toàn. |

**Điều kiện qua G3.** Chứng minh FAQ và tài liệu mới có nguồn đúng, hỏi tiếp đúng phiên, thiếu dữ kiện biết báo thiếu, tóm tắt nêu rõ phạm vi. Không lộ dữ liệu khi đổi hoặc thu hồi quyền, không gọi cloud. Đối chiếu ca Q02–Q04, Q07, Q10.

Thiếu duyệt T1 vẫn thử reader và hỏi đáp trên fixture hợp lệ. Ghi riêng phần upload thật BLOCKED. Khớp nhãn nguồn chưa chứng minh nội dung trả lời đúng.

## G4

**Bản nháp nhu cầu thực tập · Chuẩn bị từ D1 → D3 17h**

Toàn làm preview sớm bằng fixture. Luồng chỉ nhập chữ có thể thử song song G3 khi có cách sinh đề xuất đã duyệt và môi trường T5. Chỉ luồng dùng tài liệu mới chờ nguồn đúng quyền từ Hưng. Toàn ưu tiên ghép G3 trước khi chạy lại G4 trên cùng bản.

| Người và task | Có thể làm ngay khi nhận phần việc | Đầu vào cần chờ và bước tiếp theo | Giao gì cho ai |
|---|---|---|---|
| [Thuận](00-THUAN.md) · L02, L03, L05 | Chốt với Team Code, Hậu và Toàn cách xử lý intent/draft không có tài liệu. Xin T5 tài khoản, tổ chức, trường, kỳ ACTIVE và danh mục thử. | Kiểm kết quả model, Java và số bản ghi cùng Quang. Tách phần RULE, MOCK và E2E thật. | 17h báo demo theo từng bước đã chứng minh. Không duyệt luồng AI thật nếu chỉ có fixture hoặc rule. |
| [Hậu](../src/model/01-HAU.md) · M04, M05 | Đối chiếu mẫu 5 Java, đầu ra có cấu trúc, thiếu trường và giá trị sai với Toàn. Phân loại lỗi sinh tham số. | Chỉ tích hợp cách sinh không có context sau khi được duyệt. Kiểm thay đổi 5 → 7 và đầu ra lỗi. Không bịa đoạn nguồn. | Giao Toàn, Quang mẫu thật có version, giới hạn và cách tái lập. Báo chặn nếu chưa có provider phù hợp. |
| [Hưng](../src/rag/02-HUNG.md) · R04, R05 | Với câu nhập chữ, tiếp tục sửa lỗi nguồn G3, kiểm thu hồi và hướng dẫn dựng index. Không cần tạo tài liệu giả cho model. | Nếu dùng file hỗ trợ điền, chờ T1 và kiểm lại phạm vi trước khi đưa bằng chứng. Java quyết định mã danh mục. | Gửi Toàn dữ kiện có nguồn nếu cần. Gửi Quang ca tài liệu không đủ căn cứ và cách xóa index. |
| [Toàn](../src/assistant/03-TOAN.md) · I04, I05 | Từ 5 Java, hỏi trường và kỳ, sửa thành 7, chuyển sang DemandEditor. Hoàn chỉnh DemandInput, thử hủy và bảo toàn nội dung. | Có quyết định provider và T5 thật thì xác thực session, CSRF, tổ chức, quyền, danh mục. Chỉ lưu khi người dùng xác nhận, giữ khóa khi chưa rõ kết quả. | Giao Quang bước thử hủy, lưu, lặp thao tác và mất kết nối. Đối chiếu 201, một DRAFT số lượng 7, chưa gửi hợp tác. |
| [Quang](../qa/04-QUANG.md) · Q03, Q04 | Chuẩn bị ca Q05–Q07, dữ liệu thử tách biệt, sai quyền, sai tổ chức, danh mục cũ, thiếu kỳ, lỗi mạng và bấm hai lần. | Có bản Toàn nối T5 và môi trường thử được phép thì đối chiếu trước và sau thao tác. Kiểm kết quả AI riêng với lưu Java. | Gửi Thuận số bản ghi từng bước, mã phản hồi và bằng chứng đã ẩn dữ liệu. Báo lỗi ghi ngoài xác nhận ngay. |

**Điều kiện qua G4.** Theo luồng thử đã duyệt, người dùng ENTERPRISE đủ quyền sửa số lượng thực tập sinh Java từ 5 thành 7. Xem trước và hủy tạo 0 bản ghi. Xác nhận rồi thử lại với cùng khóa chỉ có 1 DRAFT, không gửi hợp tác. Java chặn sai quyền, sai danh mục. Kiểm ca Q05–Q07 và chứng minh đầu vào từ model thật.

PoC `/v1/analyze` đòi 1–4 context. Nếu chưa chốt cách sinh draft từ câu chat không kèm tài liệu, chỉ trình diễn preview có nhãn. Thiếu T5 thì hoãn thử ghi. Ghi riêng phần chặn, tiếp tục G3 và chuẩn bị QA.

## G5

**Nghiệm thu độc lập và bàn giao · D4 → D5 17h**

Viết hướng dẫn và kịch bản từ G1. Sau khi G3 và G4 đạt trên cùng bản, Thuận khóa SHA, model, adapter, index, cấu hình và bộ test. Quang kiểm thử độc lập. Người nhận dựng lại rồi Thuận mới kết luận.

| Người và task | Có thể làm ngay khi nhận phần việc | Đầu vào cần chờ và bước tiếp theo | Giao gì cho ai |
|---|---|---|---|
| [Thuận](00-THUAN.md) · L04, L05 | Tổng hợp PR, thay đổi, quyền dữ liệu, ngưỡng được duyệt và lỗi mở. Chỉ định người nhận khác người đóng gói. | Sau G3 và G4, khóa phiên bản. Cùng Quang mở bộ test độc lập, thu báo cáo máy thứ hai và thử phục hồi. | D5 17h ghi quyết định theo từng tiêu chí §18, người xử lý lỗi, lịch thử lại và phạm vi có thể bàn giao. |
| [Hậu](../src/model/01-HAU.md) · M04, M05 | Chốt manifest model, tokenizer, adapter, checksum, cấu hình, seed, cách nạp và phục hồi. Bàn giao script so sánh. | Quang chạy bộ kín. Hỗ trợ tái hiện theo version đã khóa, không dùng test để chỉnh prompt hay chọn checkpoint. | Gửi Quang, Thuận báo cáo base, base + RAG, tuned + cùng RAG, lỗi, tốc độ và tài nguyên cho ca Q08. |
| [Hưng](../src/rag/02-HUNG.md) · R02, R03, R04, R05 | Chốt phiên bản KB, parser, embedding, cấu hình chunk và mapping. Viết cách dựng lại, thu hồi, xóa và kiểm tra cache. | Nhận kết quả chạy độc lập để phân loại lỗi nguồn, đo recall@k, citation và độ bao phủ theo phiên bản. | Gửi người nhận hướng dẫn dựng index và kiểm tra một nguồn mới. Gửi Thuận kết quả có tử số và mẫu số. |
| [Toàn](../src/assistant/03-TOAN.md) · I03, I04, I05 | Chốt hướng dẫn dùng, bật/tắt tích hợp, kiểm tra phiên, phục hồi cấu hình và kịch bản demo có nhãn. | Trên bản khóa, phối hợp kiểm hồi quy Java và UI, xác nhận hủy, lỗi provider và retry giữ bản nhập. | Gửi Quang, Thuận video hoặc ảnh đã lọc, test report, giới hạn, hướng dẫn rollback và kiểm tra sau phục hồi. |
| [Quang](../qa/04-QUANG.md) · Q03, Q04, Q05 | Chuẩn bị máy thứ hai, hướng dẫn từ checkout sạch, cache, log đã lọc, kiểm tra checksum và cách rollback. | Sau khóa phiên bản chạy Q01–Q10 đúng chế độ, offline, ngắt model và tải 1 → 2 → 4 → 6 nếu máy chịu được. Người nhận tự dựng lại. | Gửi Thuận số ca đạt/tổng, lỗi, p50/p95, CPU/RAM/VRAM, tải thực, kết quả máy nhận và biên bản phục hồi. |

**Điều kiện qua G5.** Đủ minh chứng theo [§18](../docs/PLAN.md), [ca Q01–Q10](../qa/TEST_PLAN.md) và ngưỡng đã duyệt. Có kết quả độc lập, máy nhận chạy lại được, thử rollback, ghi rõ giới hạn và lỗi mở. Thuận kết luận theo quyền, không tự triển khai production.

Nếu lỗi, trả về đúng chủ module và mốc phát sinh. Sửa trên validation, khóa bản mới, kiểm hồi quy và dùng bộ đánh giá độc lập phù hợp nếu bộ cũ đã lộ. Thiếu bằng chứng thì ghi REVIEW hoặc BLOCKED, hẹn lại ngày bàn giao.
