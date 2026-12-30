# G0.3 — MVP Scope and Estimation

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

## Actual capacity khác planning assumption

Một người chính, Codex hỗ trợ; AI đang phát triển song song. **H_used (giờ thực đã dùng), H_remaining_available (giờ còn có thể dành), số ngày còn lại và giờ/ngày thực tế đều UNKNOWN.** 15 ngày×6–8 h=90–120 h là bối cảnh dự toán ban đầu EVD-300, không phải USER_CONFIRMED timesheet và không mặc định cả 15 ngày còn nguyên. Codex không nhân đôi số giờ người phát triển. Tổng dự án = H_used + estimate công việc còn phải làm bên dưới; còn capacity chưa biết nên chưa thể kết luận fit 15 ngày.

Các giờ sau là **forward estimate từ sau phê duyệt scope**, gồm học/spike, implementation, tests/docs/demo và buffer; không gán discovery đã làm là 6 h để ép tổng. Estimate 90/116/156 h v1.0 bị thay do UI/transaction/handoff/buffer chưa đủ căn cứ.

| Phương án | Scope / role / screens / pipelines | Dependency / khả thi / cut line |
|---|---|---|
| MVP SAFE v1.1 rút gọn |100 h; 2 template nghiệp vụ fixed CSV+JSON, 2 role người+1 service, 3 UI cơ bản, 2 NiFiPG, PDF đơn giản+JSON; A |Không connector/token; ít control/config và filters; 12 h buffer+18 h QA. Chỉ chọn nếu remaining capacity≥100 h và spike đạt; vẫn không cam kết 15 ngày |
| MVP BALANCED v1.1 — khuyến nghị |114 h; SAFE+filters/import-history comparison, cấu hình template có giới hạn, PDF đọc tốt hơn, quản lý retention/reprocess tốt hơn; 3 UI/2 NiFiPG, A |Không live/SSO/AI/VPS; 14 h buffer+18 h QA. Actual capacity/spike là gate, không tự được duyệt |
| MVP EXTENDED v1.1 |142 h; BALANCED+GitHub commits 10 h+XLSX 8 h, UI thêm 4 h, QA thêm 4 h, buffer thêm 2 h; 3 UI/3 NiFiPG |Vượt 120 h ngay cả chưa cộng H_used; không đề xuất trong15 ngày. UTB adapter/Jira/AI mới vẫn không nằm gói |

## Effort cộng lại — công việc còn phải làm, giờ

| Gói | Nội dung | SAFE | BALANCED | EXTENDED |
|---|---|---:|---:|---:|
| S1 | Spike NiFi/lexical/queue độc lập | 8 | 8 | 8 |
| S2 | Foundation/demo auth/grants/model | 12 | 12 | 12 |
| S3 | File lexical ingress/row errors/fixtures | 10 | 12 | 12 |
| S4 | Internal ingest/service identity/atomic receipts | 12 | 12 | 12 |
| S5 | Identity/quality/manual reconciliation/confirm | 10 | 10 | 10 |
| S6 | 3 khu vực UI/actions/states | 10 | 14 | 18 |
| S7 | Backend PDF appendix+JSON manifest/handoff | 4 | 6 | 6 |
| S8 | Versioned reprocess/replay/retention/availability | 4 | 8 | 8 |
| S9 | QA/tests tài liệu/demo/bảo vệ | 18 | 18 | 22 |
| S10 | Dự phòng | 12 | 14 | 16 |
| S11 | GitHub HTTP collector P1 | 0 | 0 | 10 |
| S12 | XLSX import P1 sau spike | 0 | 0 | 8 |
| Tổng | Tính tổng12 gói |100 | 114 | 142|

BALANCED: 8+12+12+12+10+14+6+8+18+14=114 h; implementation/spike 82 h, QA 18 h, buffer 14 h. QA gồm 12 h kiểm thử và 6 h docs/demo, tối thiểu 3 ngày nếu chỉ 6 h/ngày **còn khả dụng**, lịch thực phải xác nhận. Không cắt 18 h để mở nguồn. SAFE=100 h có 70 h implementation/spike+18 h QA+12 hbuffer. Scope freeze sau spike và xác nhận capacity; **functional complete** chỉ sau ingest/confirmation/export/replay/retention xong, trước 18 h QA cuối. Không “freeze ngày 10” rồi còn code lineage ngày 11–12.

## Priority và execution mode thống nhất

| Mức | Giữ / hoãn | Execution mode / dependency |
|---|---|---|
| P0 |2 nguồn nghiệp vụ fixture độc lập qua CSV+JSON; assigned demo grants; exact-reference/manual links; row/field errors; atomic receipt; confirmation; PDF+JSON; 3 UI; 2 NiFiPG; queue/replay/lineage/retention |OFFLINE_FILE + LOCAL_APP/LOCAL_SERVICE/LOCAL_NIFI; không HTTP source collector |
| P1 |GitHub commits HTTP fixture rồi live có grant; XLSX có điều kiện sau spike |HTTP_FIXTURE/LIVE_READ hoặc OFFLINE_XLSX, **cộng10 h/8 h ngoài 114 h**, không tự lấy buffer |
| P2 |UTB adapter 106–108; pane/reviewer/ops console; Jira/PR/Issues/Sheets/Jenkins/Sonar; XLSX export; AI input adapter |DEFERRED/UTB_ADAPTER; estimate riêng, không mandatoryTC P0 |
| OUT_OF_SCOPE 15 ngày |AI/model/gateway mới; SSO; task/report/review/evaluation workflow mới; fuzzy auto-merge; two-way sync; production/VPS |Không triển khai, không viện cắt phần này để giảm 114 h |

CSV/JSON là định dạng; hai nguồn thật của demo là nhật ký SV và hệ thống hoạt động mô phỏng (repo hoặc kho vận), có cùng shared work reference. XLSX là định dạng bổ sung, không nguồn nghiệp vụ thứ ba. Nguồn thứ ba và custom operator console đều chưa có trong114 h nên hoãn chúng **không** tạo savings của budget 114 h.

## Cut line có giờ giảm thật

114→100 h: ingestion 12→10 (-2 h: bỏ import-history diff); UI 14→10 (-4 h: bỏ filter phụ/selection tiện ích, giữ errors/stale guards); PDF 6→4 (-2 h: fixed layout); recovery/retention 8→4 (-4 h: chỉ fixed version/policy do operator cấu hình và runbook, không UI tùy chỉnh/chọn version tương tác); buffer 14→12 (-2 h). Tổng giảm 14 h, trong đó 12 h scope/implementation+2 h buffer. Giữ same-version retry/new-version reprocess và atomic/tenant tests, không bỏ correctness. Nếu 4 h recovery fixed-policy vẫn không đạt sau spike, phải estimate lại/đổi deadline, không tuyên bố 100 h chắc chắn.

Nếu remaining capacity<100 h, đề xuất kéo dài lịch hoặc REDEFINE; không loại core NiFi/atomicity/confirmation rồi giữ tên scope. Spike đầu 8 h độc lập Spring foundation: lexical adapter nhỏ + NiFi route/queue synthetic, chưa test DB transaction. Mốc sau 8 h kiểm quyết định NiFi; không đặt ngày 2 với prerequisite G0+G1 chưa xong. Critical path và gate tại [Plan Input](19_IMPLEMENTATION_PLAN_INPUT.md). DEC-004/009/012/018/022 cần duyệt, giờ thực còn thiếu phải hỏi khi lập G0.4/G0.8.

Hai nguồn được tính **trong từng case/demo đang chạy**: journal và execution-system fixture. Hai bộ nội dung CNTT/Logistics tái dùng đúng hai schema/connection slots, chỉ đổi nhãn xuất xứ và record; không thu thập đồng thời nguồn thứ ba hoặc tạo connector mới. Source label repo/kho mô tả xuất xứ mô phỏng, không chứng minh kết nối hệ thống thật.
