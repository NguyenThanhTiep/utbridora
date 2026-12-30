# G0.3 — Decision Register

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

## Xác nhận hiện có và điều chưa được xác nhận

USER_CONFIRMED từ EVD-300: tiếp tục discovery/documentation, đúng 22 file, desktop-only, không source/runtime/Git mutation/G0.4; G0.3.2 sửaR 01–R12 và tạo ZIPv1.1 giữ v1.0. Đó là quyền thực hiện nhiệm vụ tài liệu,**không duyệt scope/architecture/model/retention**.

15 ngày và 6–8 h/ngày là bối cảnh dự toán, không actual timesheet đã xác nhận. H_used, ngày giờ còn lại UNKNOWN, không hỏi lại các giới hạn an toàn đã rõ. Tất cả 23 quyết định sản phẩm bên dưới **Decision status=NEEDS_CONFIRMATION; recommended=DESIGN_V1**.

## 23 quyết định — đầu vào phản biện, chưa thực thi

| ID | Vấn đề | Evidence | Options | Ưu/nhược | Recommended / impact | Effort | Priority | Blocking | Câu hỏi |
|---|---|---|---|---|---|---|---|---|---|
| DEC-001 | Tên đề tài | EVD-300 | Đa nguồn/NiFi/tích hợp UTB; hoặc thu hẹp chuẩn bị minh chứng | Tên rộng đủ nghiên cứu nhưng dễ hiểu nhầm viết lại AI | Nhấn mạnh chuẩn bị dữ liệu minh chứng; report chính thức ở UTB | Không thêm giờ; đổi tiêu chí đánh giá | P0 | Blocking SRS | Duyệt tên nhấn mạnh minh chứng đa nguồn? |
| DEC-002 | Actor chính | EVD-064,300 | SV/operator; hoặc đầy đủ portal mọi role | Hai role mới giảm UI; nhiều role tăng guard/test | SV+operator demo, Mentor chỉ UTB nếu PDF gate đạt | 3 UI P0 thay 4 UI | P0 | Blocking scope | Duyệt hai role người và 3 khu vực UI? |
| DEC-003 | Giảng viên | EVD-064,087 | SCHOOL_STAFF scoped; role mới; hoãn | Role mới cần schema/quyền; scoped reader cần mapping | Không tạo role mới, xác nhận delegated read sau | Ngoài SAFE nếu mở role riêng | P2 | Non-blocking SAFE | Giảng viên đọc theo quyền trường đã cấp? |
| DEC-004 | Scope/ngành | EVD-005,054,300 | SAFE đa ngành; chỉ CNTT; full workflow | Đa ngành giảm lệ thuộc GitHub; full workflow trùng UTB | BALANCED v1.1: 2 nguồn fixture, 3 UI, 2 NiFiPG; SAFE 100 h dự phòng | 114 h còn phải làm; H_used/H_available UNKNOWN | P0 | Blocking | Chọn 114 h hay rút 100 h sau khi biết capacity? |
| DEC-005 | Nguồn ưu tiên | EVD-051,204–207 | File P0; GitHub commits P1; Jira P2 | File offline chắc demo; API phụ thuộc quyền/rate | Journal CSV+repo/warehouse JSON là 2 nguồn nghiệp vụ; XLSX P1 sau spike | GitHub+10 h; XLSX+8 h ngoài 114 h | P0 | Blocking | Duyệt 2 nguồn file P0 và hoãn live/XLSX? |
| DEC-006 | Tích hợp UTB | EVD-030,062,082 | A file; B one-way; C two-way; D sau portal | A nhanh nhưng manual; D giảm lặp nhưng cần đổi UTB | A manual PDF appendix+JSON; D/B/C P2 sau contract/grant | UTB adapter 10–16 h chưa gồm 114 h | P0 | Blocking | Duyệt A và gate PDF trong report UTB? |
| DEC-007 | Authentication | EVD-062,063 | Auth demo riêng; service grant; session portal D | Không mượn cookie sinh viên cho NiFi | Operator provision synthetic account/tenant/case/source grants; SV acceptassigned; DF authEpoch; NiFi service identity riêng | Foundation 12 h+internal ingest 12 h shared; không SSO | P0 | Blocking foundation | Chỉ kiểm revoke DF ở P0, UTB live adapter P2? |
| DEC-008 | Database | EVD-084,101,214 | DB riêng; chung schema; direct write UTB | Riêng cô lập; shared schema tăng coupling | DB riêng10 bảng logic; source/result/snapshot immutable; receipt riêng | Trong foundation 12 h/ingest 12 h/recovery 8 h | P0 | Blocking | Duyệt model 10 bảng và không write DB UTB? |
| DEC-009 | Frontend | EVD-008,088 | 3 khu vực UI riêng; portal pane D; portal mới đầy đủ | 3 khu vực đủ hành động cốt lõi; pane D cần đổi UTB | 3 UI SCR-001–003, operator NiFi UI+receipt;SCR-004–006 P2 | UI 14 h hoặc 10 h rút gọn | P0 | Blocking | Duyệt 3 UI không custom ops console? |
| DEC-010 | Backend | EVD-060,011 | Spring DF; chỉ NiFi; mở rộng UTB | Spring phù hợp guard/confirmation; NiFi không domain writer | Spring internal ingest là chủ tx records/results/errors+receipt/counters; NiFi InvokeHTTP | S4 12 h gồm service auth/API-109/atomicity | P0 | Blocking | Duyệt Spring sở hữu transaction ingest? |
| DEC-011 | SSO | EVD-062,082 | Hoãn; OIDC sau; shared cookie | Shared cookie không tự có trust | Không SSO P0; SV2 login, Mentor chỉ UTB nếu handoff đạt | 0 h SSO trong114 h | P2 | Non-blocking | Chấp nhận chi phí 2 login/manual handoff ởV1? |
| DEC-012 | NiFi/tài nguyên | EVD-200–219 | NiFi 2.x pin sau spike; Spring-only cần REDEFINE | NiFi là trọng tâm đề tài; RAM/NAR chưa kiểm | Spike NiFi 8 h độc lập domain/auth, kiểm parse/routing/queue, pin version/NAR/resource | S1 8 h; buffer 14 h, mọi runtime phải giao sau | P0 | Blocking foundation | Duyệt gate spike trước cam kết lịch? |
| DEC-013 | AI | EVD-001,033,100 | Không AI riêng; reuse UTB; model mới | Model mới tăng quota/privacy/trùng lặp | Không AI riêng; reuse UTB theo contract hiện có, không tự nhận DF | 0 h model/provider mới | P0 | Blocking scope | Duyệt không AI mới/AI adapter P0? |
| DEC-014 | Identity/đối soát | EVD-002,063,213 | Stable keys+human; fuzzy auto; chỉ hash file | Exact+human giảm false merge; hash file không đủ identity | Assigned identity; sourcekey+raw hash/result signature/receiptkey; exactref+manual; revision payload conflict | S4/S5 shared, không fuzzy engine | P0 | Blocking rules | Duyệt 12 decisionexamples và identity được operator cấp? |
| DEC-015 | Xác nhận | EVD-011,026,300 | SV confirm data; Mentor duyệt thêm; AI tự xác nhận | SV confirm không là official review | SV confirm subset có exclude reasons, fullversionvector; operator không confirm; DN chưa kiểm chứng | S5/UI đã tính | P0 | Blocking | Duyệt confirm conditions/block/warn/exclude? |
| DEC-016 | Trạng thái/mâu thuẫn | EVD-002,102 | Giữ raw+flag; tự map COMPLETED; rewrite history | Giữ raw tránh đổi học vụ sai | Temporalstatus không tự conflict; quantity mirror không sum; new source tạo candidate, không rewrite | S5/S8 shared | P0 | Blocking | Duyệt rule quality/counts/multiweek v1? |
| DEC-017 | Report SoT | EVD-010–012,027 | UTB; DataFlow; cả hai | UTB tránh double approval | UTB giữ official report/save/submit/review; DF giữ snapshot chuẩn bị | PDF export 6 h không là report engine | P0 | Blocking | Chốt UTB là report SoT? |
| DEC-018 | Xuất dữ liệu | EVD-030,207 | CSV/JSON/text; XLSX; Word/PDF | CSV/JSON dễ trace; Word/PDF tốn định dạng | PDF phụ lục người đọc + JSON manifest, một layout, snapshot đã confirm | 6 h hoặc 4 hfixedlayout; không CSV/Word/XLSX export P0 | P0 | Blocking output | Duyệt PDF appendix+JSON và gate Mentor open? |
| DEC-019 | Dashboard | EVD-072,218 | Quality/run/coverage; ranking; dashboard trang trí | Quality có hành động; ranking thiếu căn cứ | Quality/coverage/receipt trong3 UI, operator queue trên NiFi UI | Gộp UI 14 h; customdashboard P2 | P1 | Non-blocking | Chỉ giữ counter có hành động, không ranking? |
| DEC-020 | Retention | EVD-044,219 | Raw ngắn hạn có export; dài hạn; chỉ hash | Giữ lâu tốn disk/PII; hash không replay bytes | Synthetic: raw 7 d 256 MiB; content archive 48 h 256 MiB; provenance 7 d 128 MiB; metadata 14 d 256 MiB; export 24 h 64 MiB, availability riêng | S8 8 h, spikemapproperty; dữ liệu thật policy riêng | P0 | Blocking dữ liệu thật | Duyệt retention/quota synthetic và MISSING_CONTENT? |
| DEC-021 | Triển khai | EVD-300,219 | Local demo; VPS; production | Local ít dependency; VPS cần kiểm tài nguyên riêng | Localdemo cách ly sau duyệt resources, không VPS/domain/production | 0 hproduction; runtime budget trong spike/foundation | P0 | Blocking runtime plan | Duyệt local demo là đích V1? |
| DEC-022 | Giờ/kiểm thử | EVD-050,300 | SAFE 100; BALANCED 114; EXTENDED 142 | Actual capacity UNKNOWN; extended vượt 120 h | Forward estimate 100/114/142 h, actual used/remaining/day UNKNOWN; 18 h QA+12/14/16 hbuffer | Tổng dự án=H_used+estimate; cần actual để chốt lịch | P0 | Blocking plan | Còn bao nhiêu ngày, giờ/ngày và đã dùng bao nhiêu giờ? |
| DEC-023 | Bảo vệ | EVD-218,300 | Offline quality/replay; hoặc live API phụ thuộc mạng | Offline chứng minh NiFi; live có rủi ro mạng | Demo offline 2 nguồn+row errors/queue/retry/reprocess/PDF gate; beforeafter fixed data, n hiện 0 | S9 18 h QA/docs; không ROI claim | P0 | Non-blocking | Duyệt demo integrity+lineage và pilot có ghi n? |

Các mô tả option/ưu nhược giữ bối cảnh so sánh, khi có khác biệt v1.0 thì recommended v1.1 ở cột tương ứng là đề xuất hiện hành; không giữ 90 h/4 UI/9 table là cam kết. Quyết định giảng viên/SSO/pane/ops console không chặn file P0; grant demo, transaction, confirm, export và capacity chặn SRS/plan thực thi.

## Năm nhóm cần chốt trước G0.4

1. DEC-004/005/009/022: 114 h hoặc 100 h rút gọn, 2 nguồn fixture, 3 UI; cần giờ đã dùng/ngày còn lại/giờ mỗi ngày để đánh giá fit.
2. DEC-006/017/018: A, UTB giữ report, PDF appendix+JSON và gate binding/scan/Mentor open; fail gate giảm Mentor benefit.
3. DEC-007/014/015/016: operator provision demo grants, SV confirm; 12 quality examples và version checks; không live revoke UTB.
4. DEC-008/010/012: DB 10 table logic, Spring atomic ingest API-109, NiFi 2 PG/spike 8 h; không direct DB writer P0.
5. DEC-013/020/021: không AI/SSO/VPS mới P0; synthetic retention/quota/local demo, policy thật để sau.

Không gửi 23 câu hỏi lẻ hoặc tự sangG0.4. User approval và independent re-review đều PENDING.
