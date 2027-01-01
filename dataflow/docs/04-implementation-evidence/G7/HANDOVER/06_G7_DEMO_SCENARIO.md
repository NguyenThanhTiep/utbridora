# G7 — Kịch bản demo browser7–10 phút

Trạng thái **DEMO_DESIGN_NOT_REHEARSED**. Thiết kế cho môi trường synthetic mới trên máy Duy; không dùng LIVE hoặc report version6 của chủ dự án. Source G6 đã có runtime proof nhưng G7 chưa triển khai. Đọc [API/UI](04_G7_API_AND_UI_CONTRACT.md) trước khi hiện thực.

## Ba mức demo

| Mức | Đầu vào/thành phần | Được kết luận |
|---|---|---|
| UI fixture | Controlled responses/mock, ảnh/keyboard/state tests | UI render và handler contract ở tầng fixture; không G6/Gate B/Gate C runtime PASS |
| G7 UI/API thật |2 backend thật,2 MySQL mới, login/session/CSRF/service proof thật; input builder gọi ingestion thật | Browser+API integration trong scope đã chạy, effects/permissions/recovery có đo; không NiFi/Gate A hoặc full Gate C |
| Full pipeline | NiFi thật+Gate A/B và browser bắt buộc | Chỉ nghiệm thu Gate C khi đủ proof. G3 hiện frozen nên chưa được tự tạo mức này. |

## Chuẩn bị dữ liệu

- Ba bộ scope độc lập: REHEARSAL, DEMO_INPUT và NEGATIVE; owner/run mới trên máy Duy. DEMO_INPUT giữ chưa CONFIRM/command/report để trình bày lần đầu; sau dùng không reset, tạo bộ mới nếu cần.
- Một sinh viên có quyền native/DF đúng case/term/week, một Mentor đang được phân công đủ chain, một chủ thể ngoài scope để kiểm deny. Login synthetic tự sinh, Duy xem qua protected local mechanism; không có mật khẩu trong tài liệu/chat/ảnh.
- JOURNAL CSV và TASK JSON, identity mapping và source ownership/catalog có chữ ký hợp lệ. Golden sau lựa chọn5 công việc/10 minh chứng; có workRef/title thân thiện, locator CSV line/JSON pointer, một conflict/link/exclude/RESTORE để diễn tập.
- Catalog/authority theo dịch vụ thật. RawPreparationService/IngestChunkService tạo input/result thật; builder không phải NiFi. Không INSERT sẵn snapshot/report/receipt/review/kết quả expected.
- Native terms/assignments/deadline/cert/credentials/lease còn hạn cho ngày demo. UTC storage, UI Asia/Ho_Chi_Minh; không đổi giờ máy. Native file CLEAN chưa có proof thì demo chính không đính file để tránh FILE_NOT_CLEAN; không tự đổi PENDING thành CLEAN.

## Rehearsal trước buổi báo cáo

Trên máy Duy 16 GB, build lần lượt từng backend và frontend trước rehearsal; khởi động từng DB, migration/provisioning và app theo dependency thực. Áp dụng RAM R2: thiếu dự toán hoặc Available≤5% chỉ cảnh báo/giảm song song, không chặn start; vẫn xác minh hai UUID/schema/account/TLS, migrations validate/no-op, owned resources và proxy đích Native của Duy. Browser HTTPS trust đúng CA, cookie Secure và CSRF thật. Capture baseline fingerprint/sentinel, số report/receipts/commands của scope. Chạy toàn bộ luồng trên REHEARSAL, kiểm Console/Network, screenshot1366×768/1920×1080; tắt secret trong trace/HAR. DEMO_INPUT vẫn chỉ preview/input.

Trước demo 7–10 phút, hoàn thành các lượt build/test cần thiết; không khởi thêm Maven/build/test nặng trong lúc trình diễn. Thu gọn tải nền tùy chọn do G7 sở hữu một cách có kiểm soát, không hủy build đang tiến triển hoặc tắt service cần cho demo chỉ vì dự toán/5%. Playwright một worker, từng browser; ca concurrency/hai tab/hai session vẫn giữ đồng thời theo assertion. Dùng artifact đúng source đã xác minh, không tiêu thụ DEMO_INPUT để chạy thử.

C02 đã được chủ dự án tạm hoãn: ưu tiên demo chức năng bằng metadata API hiện có, không tự sửa backend hoặc bịa filename/excerpt/link/decision history. Khi chỉ có partial UI hoặc AC chưa đủ, nêu đúng phần thiếu, không đổi AC thành đạt; bổ sung metadata sau này phải qua CR riêng.

## Luồng trình bày chính

| Phút | Vai trò / thao tác | Kết quả / proof |
|---|---|---|
|0–1| Sinh viên đăng nhập native trên origin G7 của Duy, mở DataFlow | Một phiên cùng origin, context đúng người/case/week; không UUID làm nhãn |
|1–2| Overview và evidence drawer | Hai nguồn CSV/JSON, coverage và3 timestamp có ý nghĩa; workRef/title, locator và selection thật; không raw/private paths |
|2–3| Chọn một quyết định/link/status, nhập lý do, PREVIEW | Chưa CONFIRM thì label chưa lưu; server projection và selected counts thật, không tự ghép nội dung frontend |
|3–4| CONFIRM rồi CREATE DRAFT rõ ràng | Snapshot bất biến,001 thấy durable command;003201, một report DRAFT native và receipt/DF DELIVERY tương ứng |
|4–5| Đổi lựa chọn phù hợp, PREVIEW/CONFIRM snapshot mới, UPDATE rõ ý định | Cùng report linked DRAFT, đúng expected version, giữ file order; không thêm report |
|5–6| Mở màn native, sinh viên submit | Native DRAFT→SUBMITTED; DataFlow không tạo writer nộp mới |
|6–7| Mentor đăng nhập context riêng, đọc/nêu nhận xét | Mentor đúng assignment; native REVIEWED; sai quyền bị từ chối |
|7–8| Sinh viên004 refresh, xem feedback/history | Đúng nội dung/revision/version; receipt DRAFT là lịch sử; review đúng revision |
|8–9| Minh họa revision mới hoặc bảo vệ sửa tay trên bộ riêng | Current revision2 không nhận nhầm review1; manual edit không bị UPDATE đè |
|9–10| Recovery trên REHEARSAL fault scope đã chuẩn bị | Mất ACK/đóng mở tab tìm command001→004; không thêm report/key; hiện COMMITTED/UNVERIFIED đúng proof |

Độ dài7–10 phút là thời lượng thuyết trình dự kiến, chưa phải actual đo trên Duy. Có thể trình bày manual/recovery từ bộ REHEARSAL để không phá DEMO_INPUT. Không giả mất ACK bằng đổi UI status; fault phải ở transport/service thử riêng, sau native commit được quan sát bằng SQL/audit. Không inject fault vào shared application production hoặc API công khai.

## Acceptance và kiểm sau mỗi lần ghi

| Nhánh | Điều phải kiểm |
|---|---|
| CREATE/replay/double-click | Đúng1 native report, outer/inner receipt/effect audit nhất quán; command/DELIVERY đúng scope; replay không tăng effect |
| UPDATE/manual/files/stale | Chỉ linked DRAFT đúng version/projection được ghi; manual/SUBMITTED/REVIEWED không đổi; tách file native khỏi source evidence IDs |
| Submit/review/revision | Trạng thái và nội dung native là source of truth; nhận xét không gắn nhầm revision; history không lùi current |
| Timeout/DELIVERY lỗi/reopen | Không suy rollback từ transport;004 không writer; chưa proof thì UNVERIFIED; explicit retry đúng key/quyền/hạn/lượt |
| Session/revoke | Không cache payload khi mất quyền, không foreign read/write; browser reload không hồi sinh quyền |
| Preservation | So fingerprint/sentinel đúng delta được phép ở scope mới, cả khi lỗi; thấy ghi ngoài scope thì ngừng ghi giữ evidence |

Ghi số duplicate/unauthorized effects quan sát thực tế, không khẳng định mọi defect đều không tồn tại. Lưu browser receipt/time, network đã lọc, screenshot, command/snapshot/report binding, before/after SQL/audit đã lọc và source pin cuối. Không tính retry hoặc wrapper thành ca mới.

## Fallback và dừng

Không fallback chỉ vì dự toán RAM thiếu, Available≤5%, swap có sử dụng hoặc một chỉ số UNKNOWN nếu máy/service vẫn tiến triển: cảnh báo và tiếp tục tuần tự. Khi có lỗi tài nguyên thực tế, thu bằng chứng, bảo vệ dữ liệu, giảm tải đúng workload G7 rồi retry có giới hạn khi an toàn; không đợi tỷ lệ RAM hồi phục. Nếu một bước vẫn chưa chạy được sau phương án nhẹ hơn, hoặc quyền/TLS/credential/đích DB không hợp lệ, chặn đúng bước, tiếp tục phần độc lập và trình bày evidence đã lọc/fixture với nhãn rõ phần chạy trực tiếp. Không tắt auth/CSRF/guard hoặc dùng fixture để nhận E2E PASS. API integration chưa chạy ở Duy vẫn NOT_RUN dù G6 owner đã PASS.

Sau demo stop mềm đúng project/PID/owner, giữ volume/schema/fixtures/evidence. Resume validate/no-op, không FRESH/reset/reseed đè; không prune/down-v. G3/AI và tài nguyên owner hoàn toàn không thuộc runbook này. Xem [prompt](G7_CODEX_PROMPT_DEV_DUY.md).
