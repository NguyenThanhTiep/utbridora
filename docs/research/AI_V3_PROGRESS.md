# UTbridora — tiến độ kế hoạch AI V3

Trạng thái mới nhất: **G3A.2-L PASS trong phạm vi local**; main http://127.0.0.1:8080 đã chạy bản cuối. Gemini3/5 outbound (2 accepted,1 HTTP503 fallback); giai đoạn đã đóng. Đọc `../../../../outputs/ai-v3-g3a2l-20261221-r1/CHECKPOINT_FINAL.md` và ledger, không replay call/provider hoặc runner cũ. G4C **PENDING**, chưa được giao.

Cập nhật 21/12/2026, khởi tạo theo bằng chứng đã có và phê duyệt chủ dự án. PASS dưới đây là kết quả lịch sử, không phải lượt kiểm thử mới và không đồng nghĩa nghiệm thu production.

## Ngữ cảnh và tài liệu

- Branch `feature/ai-plan-research-20261220`; HEAD `82dde9ce79b075d2471e6da7c35d6c2a9c03c7fe`.
- Working tree chưa sạch; kế thừa G1–G4B và hotfix HTTP AI-01, gồm modified/untracked. Đầu G3A.2 có 149 mục porcelain, index rỗng. Baseline/hash và danh sách thay đổi riêng: `../../../../outputs/ai-v3-g3a2-20261221-r1/BEFORE.json`, `PRESERVATION.json`. Không stage/commit/reset/stash.
- Bộ Markdown giữ nguyên ngoài Git: `../../../../UTbridora_Codex_V3/BAT_DAU.md`, `../../../../UTbridora_Codex_V3/UTbridora_Ke_hoach_AI_v3.md`, `../../../../UTbridora_Codex_V3/prompts/`. Có bản BAT_DAU.md tại gốc workspace. Không cần đọc DOCX.
- Prompt G4B lịch sử: `../../../../UTbridora_Codex_V3/prompts/07_G4B.md`; mục V3 liên quan 4, 7, 12 (Q03/Q04). Prompt G4B bổ sung mới nhất của chủ dự án mở rộng yêu cầu kiểm chứng và UX; ưu tiên khi chi tiết khác prompt gốc, giữ nguyên quyết định đã duyệt.
- Prompt bổ sung gốc trong attachment bên ngoài repo: `C:/Users/Admin/.codex/attachments/eb1a89d0-664b-4103-acf2-2ebde5ee20eb/Văn bản đã dán.txt`. Chỉ là vị trí tài liệu, không chuyển vào AGENTS.md hoặc bundle production.
- Tồn đọng: [AI_V3_PENDING_IMPROVEMENTS.md](AI_V3_PENDING_IMPROVEMENTS.md), 12 OPEN đầu G4B. Không xóa lịch sử hay tự đánh DONE.

## Các giai đoạn và bằng chứng

Các đường dẫn bằng chứng dưới đây tương đối từ thư mục này đến outputs ngoài repo; đọc RESULTS.md và receipt riêng khi cần, không nạp lại toàn bộ.

| Giai đoạn | Trạng thái | Chức năng / phạm vi PASS và giới hạn | Bằng chứng |
| --- | --- | --- | --- |
| G0 | PASS | Baseline 63 Java, 22 browser; Maven cache và runner Windows. Thiếu prototype không chặn G1; chưa kiểm DB/provider/VPS. | [G0](../../../../outputs/ai-v3-g0-20261220-r1/RESULTS.md) |
| G1 | PASS | F01 quyền nhận xét theo hồ sơ, 407 Java; guard/unit regression, chưa full HTTP/current grants/schema VPS. | [G1](../../../../outputs/ai-v3-g1-20261220-r1/RESULTS.md) |
| G2A | PASS | Kết nối AI chung/quota/deadline/usage/fallback; 481 Java, 8 unit frontend, 4 browser, build/typecheck. Provider giả, quota RAM một instance. | [G2A](../../../../outputs/ai-v3-g2a-20261220-r1/RESULTS.md) |
| G2B | PASS | F02/F03/F04/F08/F09/F11; 620 Java, 43 unit, 23 browser; MySQL subset cách ly. Chưa full Flyway/VPS; phục hồi sau cưỡng bức đóng tab còn tồn đọng. | [G2B](../../../../outputs/ai-v3-g2b-20261220-r1/RESULTS.md) |
| G3A | PASS | AI-01 nháp có căn cứ và AI-06 Java cho nhu cầu/hợp tác; mock và UI theo bàn giao. Chưa chất lượng model thật/full HTTP/VPS. | [G3A](../../../../outputs/ai-v3-g3a-20261221-r1/RESULTS.md) |
| G3A.1 | PASS | UX AI-01, preview/trạng thái/kỹ năng/thời lượng/diễn đạt kiểm soát; 85 Java, 71 unit, 31 browser, build/typecheck. Không diễn đạt tự do chưa kiểm chứng. | [G3A.1](../../../../outputs/ai-v3-g3a1-20261221-r1/RESULTS.md) |
| G3B | PASS | AI-02 kế hoạch/đề/câu hỏi/thang điểm riêng; 319 Java, 87 unit, 88 browser. Mock; nội dung riêng chỉ phiên, không đáp án kín/tự chấm/phát hành. | [G3B](../../../../outputs/ai-v3-g3b-20261221-r1/RESULTS.md) |
| G3B.1 | PASS | UX lưu/tham khảo, AI-06 tuyển chọn chỉ đọc/resolve; 357 Java, 106 unit, 105 browser, build/typecheck. Giới hạn 20 đối tượng/nhóm và nguồn lỗi tổng hợp; chưa full auth/CSRF/MySQL/VPS. | [G3B.1](../../../../outputs/ai-v3-g3b1-20261221-r1/RESULTS.md) |
| G4A | PASS | HR chuẩn bị đợt/nhóm/Mentor/lịch, AI-06 Java; 335 Java (10 MySQL cách ly), 27 unit, 84 browser, build/typecheck. Không LLM, không quyền từ đề xuất, thiếu dữ liệu chuyên môn; chưa full runtime/VPS. | [G4A](../../../../outputs/ai-v3-g4a-20261221-r1/RESULTS.md) |
| G4B | PASS | PASS kỹ thuật bằng mock + MySQL subset: planner cũ được mở rộng khung 2–12 tuần/chi tiết từng giai đoạn, giao một phần, AI-06 Mentor. Java 506 (14 MySQL), frontend R10 54 unit +96 browser, app/test typecheck/build; 56 PNG C6 hai viewport. Chưa full HTTP/Flyway/provider/VPS hoặc đăng nhập thật. Chủ dự án đã nghiệm thu và duyệt; G4C đang hoãn để thực hiện G3A.2. | [G4B](../../../../outputs/ai-v3-g4b-20261221-r1/RESULTS.md) |
| G3A.2 | PASS | PASS kỹ thuật mock: 299 Java, 81 unit, 65 browser, app/test typecheck/build; 56 PNG C3. AI-01 ngày/giờ VN, ngành, ngưỡng kỹ năng, tách nội dung, merge/preview. SQL/full runtime/provider thật UNVERIFIED; chưa cập nhật Docker. | [G3A.2](../../../../outputs/ai-v3-g3a2-20261221-r1/RESULTS.md) |
| G3A.2-L | PASS | Local:499 Java,117 unit,152 browser;10 targeted fake503;typecheck/build R6. Gemini3/5:200/503/200;2 accepted. Full HTTP/auth/CSRF/Flyway75/MySQL cách ly;Docker app-only,JAR/131assets. Chưa quota Google/tải6/VPS hoặc nguyên nhân5 INVALID_RESPONSE cũ. G4C PENDING. | [RESULTS](../../../../outputs/ai-v3-g3a2l-20261221-r1/RESULTS.md), [Checkpoint cuối](../../../../outputs/ai-v3-g3a2l-20261221-r1/CHECKPOINT_FINAL.md) |
| G4C | PENDING | AI-05/AI-06 sinh viên; chưa triển khai theo V3, không suy từ chức năng cũ. | Prompt `08_G4C.md` |
| G5 | PENDING | AI-07 Freelance; chưa triển khai theo V3. | Prompt `09_G5.md` |
| G6A | PENDING | Tích hợp/full regression/demo cách ly; chưa chạy. | Prompt `10_G6A.md` |
| G6B | PENDING | VPS thử nghiệm/provider thật cần phạm vi và ngân sách riêng; chưa được thực hiện. | Prompt `11_G6B.md` |

## Quyết định và giới hạn phải giữ

- Q03/Q04 phương án B: khung 2–12 tuần chỉ trong phiên; chỉ nhiệm vụ người có quyền xác nhận mới lưu qua writer/ledger cũ; checklist/phụ thuộc tham khảo, không khóa việc và không thêm roadmap migration.
- F01 kiểm quyền hồ sơ trước đọc nội dung/dựng prompt, trước provider/failover, sau phản hồi và tại lệnh ghi; không đổi từ chối quyền thành fallback. HR/ADMIN hoặc Mentor được đề xuất/chờ mời không tự có quyền Mentor.
- F03 giữ chỉnh sửa và bỏ phản hồi cũ; F04 giữ key/body/actor/phạm vi khi kết quả chưa rõ, không ghi lại qua khóa mới.
- AiConnection/AiAdmission/AiUsage chung cả chatbot; không tăng quota/token; deadline tổng 20 giây, không giữ DB transaction lúc chờ provider; usage chưa đo để unknown/null.
- AI-06 Java rules, chỉ gợi ý và điều hướng có kiểm tra lại, 0 LLM và 0 business write. Không tự mời/mở phòng/chấm/phát hành.
- Thứ Sáu nhắc báo cáo, giữ deadline chính thức; tiền VND và các quyền tuyển chọn giữ như hợp đồng chuẩn. Không suy SCREENING_MANAGE thành mọi quyền.
- Desktop xanh hiện hữu, không thư viện UI mới; build có cảnh báo chunk >500 kB. Mock không chứng minh provider thật, full HTTP/Flyway, tải sáu người hoặc VPS.
- Không secret/API thật/DB người dùng/email thật/commit/push/merge/deploy trong G4B.

## Việc còn lại và cách tiếp tục

Mốc G4B đã hoàn thành và được chủ dự án duyệt (lịch sử): G4C vẫn PENDING, đang hoãn để hoàn thiện G3A.2. Java cuối `JAVA_FINAL_MYSQL_R4`, frontend `R10`, ảnh `C6`; kiểm tra receipt/hash và RESULTS.md trong outputs tương ứng. Không tính các lượt R1–R9 lặp lại hoặc ảnh chụp riêng thành test mới. Tổng cuối 656 ca (557 cũ +99 mới). MySQL riêng đã dừng, không bật lại chỉ để tạo báo cáo.

Nếu gián đoạn: đọc tài liệu này và checkpoint giai đoạn mới nhất (hiện G3A.2); kiểm branch/HEAD/status gồm untracked, receipt RUNNING và PID/start time/listener trước tạo runner; không chạy trùng hoặc dừng hàng loạt. So hash input với working tree để giữ kết quả hợp lệ; dùng cache Maven G0 và harness G4A, chạy lại phần bị ảnh hưởng. Không sửa snapshot cũ, không đọc .env/secret. Cập nhật checkpoint sau gap/backend/frontend/Java/browser/MySQL/bàn giao; chỉ đánh PASS phần thực chạy. Sau G4B cập nhật trạng thái thực tế và ghi G4C vẫn PENDING chờ giao.


## Cập nhật G3A.2 — 21/12/2026

Chủ dự án duyệt G4B và tạm hoãn G4C để hoàn thiện AI-01. G4C mới chỉ đọc tài liệu/source map, chưa triển khai tính năng. Chỉ dẫn tiếp tục G4B phía trên là lịch sử; giai đoạn hiện tại là G3A.2, dùng checkpoint riêng. Bảo toàn bản sửa HTTP route AI-01 của outputs/ai-v3-demand-access-fix-20261221-r1.

Source mới nhận diện ngày/giờ Việt Nam, ngành và ngưỡng kỹ năng, phân đoạn công việc/quyền lợi; preview giữ lựa chọn đã nhập và hiển thị thiếu danh mục. G3A.2 hoàn thành kiểm thử kỹ thuật mock: Java FINAL_R2 299, frontend R6 81 unit +65 browser, app/test typecheck/build; ảnh C3 56 PNG và hai lượt locale/timezone đọc lại. Không cộng kết quả cũ/lượt lặp. Chưa nghiệm thu provider thật, SQL/Flyway hay VPS. Không đổi Docker đang chạy, không DB người dùng hoặc provider thật trong G3A.2.

Giai đoạn vừa hoàn thành: **G3A.2** (PASS kỹ thuật trong phạm vi mock; chờ chủ dự án đánh giá). Prompt chủ dự án ngoài repo: `C:/Users/Admin/.codex/attachments/4a9e1c56-8e6d-445e-a7c7-9a8744043f07/Văn bản đã dán.txt`; đối chiếu `04_G3A.md` và V3 mục 3/8/9/12/13. Không đọc lại toàn bộ kế hoạch khi tiếp tục.

Bằng chứng: [RESULTS](../../../../outputs/ai-v3-g3a2-20261221-r1/RESULTS.md), [CHECKPOINT](../../../../outputs/ai-v3-g3a2-20261221-r1/CHECKPOINT.md), FINAL_INPUT_ATTRIBUTION.json. Bước tiếp theo vẫn là **G4C PENDING**, chỉ thực hiện khi được giao. Các chỉ dẫn G4B phía trên là lịch sử. Giữ 12 OPEN, kiểm tracker trước khi làm tiếp. Cấu hình/quota/guard chung và canonical writer không thay đổi. Nếu cần thử UI mới trên Docker phải có yêu cầu riêng; kết quả G3A.2 chưa chứng minh Docker đã chạy bản mới.

## Lịch sử G3A.2-L đang thực hiện — 21/12/2026

Chủ dự án đã duyệt G3A.2 mock và giao G3A.2-L. Prompt riêng ngoài repo: `C:/Users/Admin/.codex/attachments/a91929c7-888f-4f71-901b-4ea11382513a/Văn bản đã dán.txt`. Dùng checkpoint/ledger trong outputs/ai-v3-g3a2l-20261221-r1 khi resume. Ledger là giới hạn cứng 5 Gemini outbound, tính cả timeout/retry/metadata và mọi lần resume; không reset, không tăng quota/model hoặc gọi Ollama thật. Chưa có request thật ở checkpoint hiện tại.

Docker đã được cập nhật G3A.2 bởi tác vụ build local riêng sau bàn giao: `../../../../outputs/ai-v3-g3a2-local-run-20261221-r1/RESULTS.md`; fresh preflight G3A.2-L xác nhận JAR/assets/metadata khớp, Flyway 75 và migration tắt. Không suy từ báo cáo local-run G4B cũ. G3A.2-L dùng MySQL native riêng, loopback 34076, datadir trong outputs của giai đoạn; không dùng DB người dùng để thử ghi. A31 đã có RED 5 assertion fail trên filter chain và GREEN sau exact GET matchers. UX01–03 có 3 RED/GREEN browser; SQL/full HTTP và Gemini đang thực hiện, chưa nghiệm thu. G4C vẫn PENDING, không tự chuyển.


## Bàn giao G3A.2-L — 21/12/2026

**PASS trong phạm vi local đã thực chạy.** G3A.2-L hoàn thành; G4C vẫn **PENDING**, chỉ thực hiện khi được giao. Branch feature/ai-plan-research-20261220; HEAD 82dde9ce79b075d2471e6da7c35d6c2a9c03c7fe. Giữ toàn bộ dirty/untracked G1–G4B/G3A.2, không commit/push/merge/VPS.

Bằng chứng: [RESULTS](../../../../outputs/ai-v3-g3a2l-20261221-r1/RESULTS.md), [CHECKPOINT](../../../../outputs/ai-v3-g3a2l-20261221-r1/CHECKPOINT_FINAL.md), GEMINI_CALL_LEDGER.json, DOCKER_RESULT.json. Java hồi quy 499/499 (466 cũ +33 mới), 10/10 thực thi tích hợp/fallback sau cải thiện fixture (lặp phạm vi, không thêm ca mới), unit117/117, browser152/152; typecheck/build R6. Hai kiểm chứng Gemini được chấp nhận trong tổng3 outbound: HTTP200/503/200;503 chuyển Java. Không dùng fallback để nghiệm thu Gemini. Full HTTP/auth/CSRF/Flyway75/MySQL và UI cách ly đã kiểm11 trường, null/ngưỡng nhập tay, snapshot cần bổ sung, replay, hồ sơ đối chứng, current grants/parent revocation/kỳ hết hạn.

A31 sửa exact authenticated GET routes, không permitAll. A35 nhãn Việt; A36 tái dùng owner projection để lập/tiếp tục đúng kế hoạch DRAFT/PUBLISHED, kiểm cặp cooperationId/planId và quyền. UX01–03 bỏ UUID tên chưa tải, tổng kết gọn và đếm cảnh báo danh mục. Không sửa canonical writer, schema, provider contract, quota/model/token/timeout.

Docker local đã xác minh image/JAR/assets mới G3A.2-L tại http://127.0.0.1:8080, chỉ recreate backend/frontend; MySQL/scanner/Mailpit và volume/config/secret được giữ. Xem DOCKER_RESULT và RUNTIME_AFTER để không nhầm receipt G4B cũ. MySQL kiểm thử34076 đã dừng, datadir giữ làm bằng chứng. Không phải nghiệm thu VPS/tải6 người/quota Google;5 INVALID_RESPONSE lịch sử vẫn chưa biết nguyên nhân con. Mọi mục G6 đang OPEN giữ nguyên.

Nếu gián đoạn: đọc CHECKPOINT_FINAL và ledger trước, không gọi lại provider cho ảnh hoặc reset ngân sách.3/5 outbound đã sử dụng, giai đoạn đã đóng; không tiếp tục dùng2 lượt còn lại khi chưa có nhiệm vụ mới. Kiểm source/status/PID/receipt thực tế trước chạy runner, không reset/stash/checkout đè hoặc xóa file mới. Bước tiếp theo G4C PENDING.
