# G0.3 — SRS Input and Traceability

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

## Business Requirements — PROPOSED

| ID | Problem / yêu cầu / trace | Priority / mode |
|---|---|---|
| BR-001 |2 nguồn nghiệp vụ, đa ngành không phụ thuộc GitHub/Jira; GAP-001/008→FR-001/004/018 |P0 OFFLINE_FILE|
| BR-002 |Một work nhiều evidence, trace+human confirm; GAP-002/003/004→FR-003/005/006/010/014 |P0 LOCAL_APP|
| BR-003 |Record integrity, row errors, bounded retry/queue; GAP-005/006→FR-007/008/009/012/013/017 |P0 LOCAL_NIFI/SERVICE|
| BR-004 |Giữ UTB SoT, human readable handoff có gate; GAP-007/010→FR-011/015/016 |P0 LOCAL_APP/UTB_HANDOFF_GATE|

## FR / RTM — PROPOSED / DESIGN_V1

Chuỗi trace: Problem→Evidence→GAP→FR→FEAT→SCR/API/PIPE→AC trong TC. Cột TC dẫn catalogue expected result bên dưới, không kết quả đã chạy. Mỗi FR gắn priority/mode; biến thể adapter UTB/PDF runtime khác demo file phải đúng mode. FR-002 P1 không prerequisite P0. CSV/XLSX cùng family template không buộc XLSX vào FR-001 P0.

| ID | Yêu cầu / output | Actor | GAP | Feature | Screen | API | Pipeline | Acceptance / TC | Evidence | Priority | Mode |
|---|---|---|---|---|---|---|---|---|---|---|---|
| FR-001 | Nhập2 nguồn nghiệp vụ fixture qua CSV+JSON fixed schema; raw+locator trước coercion | SV/operator | GAP-001/008 | FEAT-026/036 | SCR-001/002 | API-101/102 | PIPE-001 | TC-001/003/004/012 | EVD-032,204–207 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-002 | Thu GitHub qua HTTP fixture→live nếu được duyệt, pages/rate/cursor | Operator | GAP-001 | FEAT-023/035 | Không cần screen mới; NiFi UI | API-109 | PIPE-002 | TC-005 | EVD-220/221 | P1 | HTTP_FIXTURE/LIVE_READ |
| FR-003 | Operator cấp synthetic grant/source identity, SV chỉ accept mapping trong phạm vi cấp | SV/operator | GAP-004 | FEAT-004/036 | SCR-003 | API-103 | PIPE-005 | TC-009/011 | EVD-063/087 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-004 | Lexical parse→normalize→schema/business validation; full row/field errors giữ original locator | DF backend/NiFi | GAP-005/008 | FEAT-026/027 | SCR-002 | API-102/109 | PIPE-004 | TC-004/012 | EVD-002,209/210 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-005 | Một work nhiều evidence, distinct work/week khác counts record | SV | GAP-003 | FEAT-022/029 | SCR-003 | API-103 | PIPE-005 | TC-002/015 | EVD-002/029 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-006 | Exact scoped reference/manual link; cùng title khác việc không auto-merge | SV | GAP-003/004 | FEAT-028/029 | SCR-003 | API-103 | PIPE-005 | TC-002/009/015 | EVD-063/300 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-007 | Declared expected sources/window; block/warn/exclude; source/rule đổi tạo stale candidate | SV/operator | GAP-005/010 | FEAT-028/030 | SCR-002/003 | API-102/103 | PIPE-005/007 | TC-010/015 | EVD-002/012 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-008 | Spring API-109 transaction duy nhất source/results/receipt/counters, mixed rows không mất phần mới | Backend/SQL | GAP-006 | FEAT-029/032 | SCR-002 | API-109/102 | PIPE-005/006 | TC-007/013/014 | EVD-214/213 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-009 | Bounded retry/lostACK lookup, checkpoint sau đủ durable receipts+EOF | Operator | GAP-006 | FEAT-032/034 | SCR-002; NiFi UI | API-109/102 | PIPE-006 | TC-007/013 | EVD-203/216 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-010 | SV confirm immutable selected result IDs+values; recheck full version vector và quyền DF | SV | GAP-007 | FEAT-015/039 | SCR-003 | API-103 | PIPE-007 | TC-008/010/011/015 | EVD-008/025 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-011 | Backend xuất PDF phụ lục dễ đọc+JSON manifest cùng snapshot, không report engine | SV | GAP-002/007 | FEAT-012/039 | SCR-003 | API-104 | PIPE-007 | TC-001/003/008/016 | EVD-010/030 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-012 | Phân biệt malformed file và invalid row; sửa file/re-import, không silent drop | SV/operator | GAP-005 | FEAT-027/034 | SCR-002 | API-101/102/109 | PIPE-001/004 | TC-004/012 | EVD-210 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-013 | Operator xem queue/provenance NiFi UI+receipt, replay có reason/parent/version | Operator | GAP-006 | FEAT-031/032/033 | NiFi UI; SCR-002 read | API-109/102 | PIPE-006 | TC-006/007/014 | EVD-216/218/219 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-014 | Raw/source/result/snapshot immutable refs; availability riêng, thiếu byte MISSING_CONTENT | Operator/reader | GAP-002/009 | FEAT-031/038 | SCR-002 | API-102/104 | PIPE-005/006/007 | TC-007/010/016 | EVD-044/219 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-015 | P0 manual PDF handoff giữ UTB report SoT; adapter auto future không thuộc P0 | Integrator/SV | GAP-010 | FEAT-008/012/014/039 | SCR-003; UTB hiện có | API-104 | PIPE-007 | TC-008/010/016 | EVD-010–014/027/030 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-016 | Current DF authEpoch/grant/tenant/mapping mỗi read/confirm/export và service ingest | Backend | GAP-004/010 | FEAT-002/003 | SCR-001/002/003 | API-101/102/103/104/109 | PIPE-005 | TC-009/011/016 | EVD-004/063/087 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-017 | Hiển thị occurrence partition, conflict overlappingflags, work counts, missing/receipt status rõ | SV/operator | GAP-005/006 | FEAT-017/037 | SCR-002 | API-102 | PIPE-004/005/006 | TC-004/006/013/015 | EVD-002/218 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |
| FR-018 | Demo offline FILE_FIXTURE không giả HTTP collector/live hay do anh nghiệp thật | Dev/operator | GAP-006/008 | FEAT-026/032/039 | SCR-001/002/003; NiFi UI | API-101/102/104/109 | PIPE-001/006/007 | TC-001/003/006/007 | EVD-050/300 | P0 | OFFLINE_FILE+LOCAL_APP/SERVICE/NIFI |

## Non-functional Requirements — PROPOSED

| ID | Yêu cầu có thể kiểm | Trace / AC | Priority / mode |
|---|---|---|---|
| NFR-001 |DF tenant/grant/current auth mỗi request; UTB scope khác; không log raw secret |FR-016;TC-009/011/016;RISK-011/012 |P0 LOCAL_APP/SERVICE|
| NFR-002 |Atomic receipt+records, idem effects retry 3; reprocess version mới không rewrite |FR-008/009;TC-007/013/014 |P0 LOCAL_SERVICE/DB|
| NFR-003 |Boundedqueue count/bytes thực sự chạm threshold; đo hardware/config |FR-013/017;TC-006; không SLA chưa benchmark |P0 LOCAL_NIFI|
| NFR-004 |Desktop1366×768/1440×900; input lỗi không mất; stale 409 rõ |FR-010/012;TC-004/008/015 |P0 LOCAL_APP|
| NFR-005 |Schema/transform/validation versions immutable; source/results/snapshot riêng |FR-004/014;TC-012/014 |P0 OFFLINE_FILE/LOCAL_SERVICE|
| NFR-006 |Synthetic retention quota+availability, MISSING_CONTENT rõ |FR-007/014/017;TC-007/016 |P0 LOCAL_APP/NIFI|

## Business Rules — DESIGN_V1 trừ UTB rule dẫn code

| ID | Rule / căn cứ | Priority / mode |
|---|---|---|
| RULE-001 |Source DONE/merged không tự là UTB ACCEPT;EVD-002/102 |P0 LOCAL_APP|
| RULE-002 |Assigned immutable sourceID+tenant/case grant; không map theo tên;EVD-063/087+proposal |P0 LOCAL_APP|
| RULE-003 |Source/result/snapshot immutable, availability riêng; source mới không rewrite report;EVD-012 |P0 LOCAL_SERVICE|
| RULE-004 |SV confirm data khác Mentor review; UTB canonical writer;EVD-011/027 |P0 UTB_HANDOFF_GATE|
| RULE-005 |Tuần Monday 00: 00→nextMonday 00: 00 half-open giờVN; UTB dueAt giữ nguyên theoEVD-013 |P0 LOCAL_APP|
| RULE-006 |Sourcekey gồm raw hash; resultkey thêm processing signature; receiptkey+requesthash; connectionlock serialize; Springtx duy nhất |P0 LOCAL_SERVICE/DB|
| RULE-007 |Chỉ replay còn byte và quyền, rawfallback có parent; thiếu MISSING_CONTENT;EVD-219 |P0 LOCAL_NIFI|
| RULE-008 |Same title khác work không auto-merge; exact scope+manual only |P0 LOCAL_APP|
| RULE-009 |Declared sources/window/version; coverage pending block, failed source exclude phải có reason+warning |P0 LOCAL_APP|
| RULE-010 |Duration/quantity cùng work không sum mirrors; choose value/source; multweektheo event date |P0 LOCAL_APP|
| RULE-011 | Input=newAccepted+duplicateAccepted+rejected theo processing key; sourceRowsCreated/processingCreated riêng; conflict là nhãn chồng, workCount distinct riêng | P0 LOCAL_SERVICE/APP |
| RULE-012 | Confirm kiểm dataSelectionVersion+authEpoch/mapping/link/selected source/result/rules/coverage; export lịch sử kiểm current permission/binding và frozen refs, source mới chỉ có notice | P0 LOCAL_APP |

### Bảng quyết định chất lượng cố định — 12 ví dụ R10

| Ví dụ | Input | Expected result | Block / warn / exclude |
|---|---|---|---|
| Q01 | Cùng title, J-01 khác stable ref G-02 | Không auto-merge; 2 work candidate, chỉ SV manual link có lý do | WARN, không blocker nếu giữ riêng |
| Q02 | Cùng W-01: status OPEN thứ 2, DONE thứ 4 | Giữ chuỗi thời gian, chọn current theo source timestamps/policy; không tự conflict chỉ vì status khác thời điểm | INFO; chưa chứng minh task UTB completed |
| Q03 | Thiếu sourceAccountId/ID/ngày sai | Record invalid giữ full error+locator; không chọn vào snapshot | BLOCK record; cho confirm phần còn lại khi loại rõ, không che input rejected |
| Q04 | Same externalId/revision, raw hash khác | Giữ 2 variant+revision conflict, không overwrite canonical | BLOCK chọn cả identity tới resolve; exclude có reason được hiển thị |
| Q05 | Expected sources=[journal, repo], window tuầnW; repo chưa EOF | coverage thiếu theo declared plan/version; queue đang chạy không kết luận complete | BLOCK confirm khi chưa terminal; sau FAILED có thể SV exclude nguồn kèm lý do+WARN trong PDF |
| Q06 | W-01 kéo dài 2 tuần, activity event E 1 tuần 1/E 2 tuần 2 | Một work ID, 2 weekly activity views theo half-open window; không đếm toàn bộ duration mỗi tuần | INFO; event không có ngày bị loại có lỗi |
| Q07 | journal 90 phút, repo mirror 90 phút cùng activity | Không cộng180; chọn duration từ journal self-declared có nguồn, giữ mirror evidence | WARN nếu khác giá trị; nếu chưa chọn value thì BLOCK selected work |
| Q08 | Hai nguồn quantity 12 vận đơn cho cùng output | Không cộng24; chọn value/source, unit rõ; khác unit không tự quy đổi | BLOCK nếu mâu thuẫn value chưa resolve |
| Q09 | 5 input=2 new+2 duplicate+1 rejected; 1 new có conflict | Counters total 5, processingCreated riêng, conflict 1 là nhãn chồng; workCount sau linking | Không cộng conflict vào denominator; phải giải thích record bị loại |
| Q10 | Link/mapping/grant thay sau preview | So authEpoch, mappingVersion, linkVersion, selected source+result IDs/ruleVersions, coveragePlanVersion | 409 STALE/403 REVOKED; xem lại trước confirm/export |
| Q11 | Source v2 đến sau confirm snapshot v1 | New candidate theo v2, đánh dấu stale current view; snapshot v1 giữ selected v1/value | Không tự ghi report/snapshot cũ; export v1 có provenance+notice nếu quyền còn |
| Q12 | Record ngoài tuần hoặc thuộc case không được cấp; raw expired | Ngoài tuần EXCLUDED_WITH_REASON; case trái quyền DENY; expired raw MISSING_CONTENT nhưng selected metadata còn | Scope violation BLOCK request; expired bytes WARN export metadata nếu đủ refs/quyền, không replay giả |

Không rule engine tổng quát. Export chỉ từ snapshot đã confirm; record invalid/conflict chưa resolve không được lén chọn. Cho confirm phần subset phải liệt kê mọi nguồn/record loại và lý do trong PDF/manifest, SV acknowledge cảnh báo; pending/in-flight input chưa terminal luôn chặn. Availability expiry không tự sửa nội dung snapshot.

## Test catalogue — tất cả NOT RUN / NEEDS_VERIFICATION

| ID | Priority | Execution mode | Scenario | Acceptance / expected result |
|---|---|---|---|---|
| TC-001 | P0 | OFFLINE_FILE+LOCAL_APP | SC01 | Journal CSV+repoJSON chungW-001, 1 work 2 evidence; PDF/manifest cùng snapshot; không HTTP |
| TC-002 | P0 | OFFLINE_FILE+LOCAL_APP | SC02 | 2 source+duplicate row: 3 input=2 new+1 duplicate, 1 work 2 evidence; title collision không auto-merge |
| TC-003 | P0 | OFFLINE_FILE+LOCAL_APP | SC03 | LogisticsjournalCSV+kho JSON, quantity chọn 12 không24; không GitHub/Jira/XLSX bắt buộc |
| TC-004 | P0 | OFFLINE_FILE+LOCAL_NIFI/SERVICE | SC04 | Mixed valid/badtype/missingID/Unicode/date; raw+original locator+durable full errors, malformed file quarantine |
| TC-005 | P1 | HTTP_FIXTURE rồi LIVE_READ nếu duyệt | SC05 | Mock 2 pages/429/timeout→bounded retry+receipt cursor; không chạy P0 fixture file thay HTTP |
| TC-006 | P0 | LOCAL_NIFI+ISOLATED_SINK/DB | SC06 | 50 FF×20 rows, 8 KiB/FF, threshold 3 FF/128 KiB, sink gate→upstream hạn chế→drain; 1000 input receipts đủ, no premature complete |
| TC-007 | P0 | LOCAL_NIFI/SERVICE/DB | SC07 | LostACK retry trả receipt cũ; replay 3 sameversion counts source/result/work không tăng |
| TC-008 | P0 | LOCAL_APP + UTB_HANDOFF_GATE | SC08 | Confirm→PDF+JSON→SV upload đúng report binding→scanCLEAN→Mentor open; chưa runtime, nếu fail giảm Mentor value không mở API |
| TC-009 | P0 | LOCAL_APP/SERVICE | SC09 | Same displayName không map; chỉ SV accept assigned sourceID/case trong grant; operator không confirm |
| TC-010 | P0 | OFFLINE_FILE+LOCAL_APP | SC10 | Source/result version mới tạo candidate, snapshot/report cũ nguyên; warnings rõ |
| TC-011 | P0 | LOCAL_APP/SERVICE | SC09/08 | DF revoke/authEpoch change sau preview→read/confirm/export deny; service wrongtenantdeny; UTB revoke variant P2 riêng |
| TC-012 | P0 | OFFLINE_FILE+LOCAL_NIFI/SERVICE | SC04 | Unsupported schema 99 whole file; quotes/root malformed quarantine; Unicode/day 31-02/oversize full error; không truncate attribute |
| TC-013 | P0 | LOCAL_SERVICE/DB_FAULT | SC07/06 | Mixed rows, new+dup+invalid; precommit rollback; postcommit lostACK; same batch concurrent; chunk 1/3 không COMPLETE |
| TC-014 | P0 | LOCAL_NIFI/SERVICE/DB | SC07/10 | Reprocess same raw new rule→new immutable result+parent; same revision diff hash conflict; old confirmed refs giữ |
| TC-015 | P0 | LOCAL_APP | SC02/08/10 | 12 decisionexamples; record/workcounts, coverage, exclude reasons, all confirm versions checked |
| TC-016 | P0 | LOCAL_APP+RETENTION/HANDOFF_GATE | SC07/08 | Event còn byte hết→rawfallback hoặc MISSING_CONTENT; DF revoke block export, download copy không recall; PDFreadablefields/handoff gate |

TC-011 biến thể revoke **UTB live=P2 UTB_ADAPTER** cần API-106, không suy từ P0 revoke DF. P0 fault tests dùng demo DB/sink riêng sau duyệt, không thao tác UTB/AI. TC-008/016 chỉ đạt runtime khi thực upload/scan/Mentor mở; hiện chưa đủ, không dùng text paste thay gate.

## Inventories / dependencies / giới hạn

UC-001–010 tương ứng SC01–SC10 trong [Scenarios](14_END_TO_END_SCENARIOS.md). SCR-001–006 ở [UI](13_UI_UX_AND_SCREEN_INVENTORY.md), chỉ 001–003 P0. API-001–042 hiện hữu; API-101–109 là 9 family đề xuất, 5 P0(101–104, 109) ở [API Audit](06_API_INTEGRATION_AUDIT.md).20 bảng UTB mapping và 10 bảng DF logic tại [Data Mapping](07_DATABASE_AND_DATA_MAPPING.md); 7 logicalPIPE, 2 NiFiPG P0 ở [NiFi](09_NIFI_FEASIBILITY_AND_PIPELINES.md). Source links ngoài ZIP không thay bytes.

Dependencies P0: FR-016 grantguard→FR-001/004 lexical/validation→FR-008 atomicingest→FR-003/005/006 reconcile→FR-007/010 confirm→FR-011/015 export handoff. FR-009/013/014 phải hoàn tất trước functional complete, không để sau featurefreeze. FR-002/PIPE-002/TC-005 P1 không bắt buộc cho P0. Scope/capacity/model/retention/handoff cần DEC-004/006/007/008/012/014/015/018/020/022; toàn bộ 28 requirements(4 BR+18 FR+6 NFR), 12 rules và 16 TC là đầu vào phản biện, **không phải SRS chính thức**.

Làm rõ RULE-011: newAccepted/duplicateAccepted theo accepted processing key; rejected result vẫn có thể giữ raw source, nên sourceRowsCreated/processingCreated là số physical insert riêng. Conflict nhãn chồng không cộng tổng. RULE-012: confirm kiểm dataSelectionVersion cùng authEpoch/mapping/link/selected source+result/rule/coverage versions; export lịch sử kiểm current permission/binding và frozen references. Source/rule mới chỉ làm candidate/stale notice, không tự cấm export lịch sử có quyền; grant/mapping/link đổi thì block để rà lại. TC-010/015/016 phải kiểm sự khác biệt này.
