# G0.3 — Implementation Plan Input — cho G0.8

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

## Capacity và dependency đã sửa R06/R07

Đây là dữ liệu đề xuất, chưa kế hoạch được duyệt. G0 discovery đã thực hiện nhưng actual **H_used=UNKNOWN**; không gán 6 h lịch sử. Forward estimate BALANCED v1.1=114 h, gồm 82 h spike/implementation+12 h test+6 h docs/demo+14 hbuffer. Remaining days/hoursperday và capacity còn lại UNKNOWN. Tổng dự án H_used+114 h; không cam kết vừa 15 ngày hay mặc định 6–8 h/ngày còn nguyên. [Scope](15_MVP_SCOPE_AND_ESTIMATION.md) có profile 100/114/142 h và delta có savings thực.

**Scope freeze**: sau spike 8 h, xác nhận capacity và quyết định trước khi xây domain đầy đủ. **Functional complete**: ingest/atomicity/reconciliation/3 UI/export/replay/retention đã xong (82 h công việc theo estimate, chưa tính buffer), rồi mới vào 18 h QA/docs cuối. Không milestone “ngày 2” phụ thuộc G0+G1=14 h hoặc freeze ngày 10 trong khi ngày 11–12 còn code. Lịch calendar chỉ lập khi có giờ thực/capacity.

## Phase inventory — chỉ P0 trừ phần mở rộng riêng

| Phase | Mục tiêu | Feature IDs | Requirements | Dependency | Input | Deliverable | Giờ | Test scope | Entry | Exit/AC | Risk | Cut line |
|---|---|---|---|---|---|---|---:|---|---|---|---|---|
| SPIKE | NiFi/lexical/queue độc lập domain | FEAT-026/027/033 | FR-001/004/012;NFR-003 | Scope gate runtime/resources sau này; không cần G1 | 2 fixture CSV/JSON + malformed case | Pin NiFi 2.x/NAR, string envelope + routes, queue pause/drain tối thiểu | 8 | TC-004/006/012 subset; NOT RUN | Cho phép runtime demo riêng, không UTB/AI | Biết reader/type/locator/failure/queue có thể kiểm; fail phải REDEFINE hoặc estimate lại | RISK-005/006/007 | Không cắt NiFi core; XLSX/live vốn không ở 114 h |
| G1 | Foundation/auth/grants/model 10 bảng logic | FEAT-001/002/003/036 | FR-003/016;NFR-001 | SPIKE + DEC-007/008/010 | Role matrix, assigned synthetic accounts/cases/connections | Demo auth/session/CSRF, DF grant/authEpoch, mapping candidate, DB keys | 12 | TC-009/011 guard tests | Scope/model/authority được duyệt | Không claim arbitrary case/source; service identity tách student | RISK-011/012 | Không thêm SSO/CRUD portal |
| G2 | File lexical ingress + lỗi từng dòng | FEAT-026/027/034 | FR-001/004/012/018 | SPIKE+G1; raw store/quota | Fixed templates 2 nguồn độc lập, raw bytes | Upload+file hash/original locator, string-envelope, error persistence contracts | 12 | TC-001/003/004/012 | Supported schema/format rõ | Malformed whole file khác invalid row, Unicode/raw value giữ, không silentdrop | RISK-013/014 | Bỏ import-history comparison 12→10 h nếu rút 100 h |
| G3 | Internal ingest atomic + service auth | FEAT-029/032/036 | FR-008/009/016 | G1/G2 schema+receipt contract | VR chunks+requestHash, total Chunks/EOF | API-109 tx duy nhất, records/results/receipt/counters/audit, lostACK lookup | 12 | TC-007/013/014/011 | DB demo riêng, service grants được duyệt | Mixedrows/concurrent/lostACK đúng, counter không COMPLETE sớm | RISK-015/017 | Không cắt atomicity để mở source; HTTP này là nội bộ DF |
| G4 | Quality/mapping/manual links/confirm | FEAT-022/028/030/038 | FR-003/005/006/007/010/017 | G3 và trusted grants | Immutable source/results + expected source coverage plan | 12 decision examples fixed, work links, selected values, version vector confirm | 10 | TC-002/009/010/015 | Identity/source/result keys ổn | Không auto-merge theo title, không sum mirrors, excluded reasons/coverage rõ | RISK-011/014/017 | Không fuzzy vốn ngoài scope; giữ exact/manual |
| G5 | 3 UI actions/states | FEAT-017/022/037 | FR-010/012/016/017;NFR-004 | Contract G2/G4; có thể dựng bằng fixture xen kẽ | API-101–104, UX tokens | SCR-001–003 import/errors-lineage/reconcile-export | 14 | TC-004/008/009/011/015 UI subset | API errors/version schema chốt | Empty/loading/error/stale, recheck input không mất; không custom ops console | RISK-003/004 | Bỏ filters phụ, UI 14→10 h; không bỏ errors/deny/stale |
| G6 | Backend weekly export + handoff | FEAT-012/039 | FR-011/015;RULE-004/005 | G4/G5 confirmed snapshot | Immutable selected IDs/values + coverage/limits | PDF phụ lục dễ đọc + JSON manifest cùng snapshot, runbook upload UTB | 6 | TC-001/003/008/016 | Export permission và rendering dependency được duyệt | PDF có đầy đủ trace; UTB upload/scan/Mentor open là gate riêng, fail giảm Mentor value | RISK-022 | Fixed PDF layout 6→4 h; không thêm Word/CSV/XLSX |
| G8A | Reprocess/replay/retention hoàn tất chức năng | FEAT-031/032/033/038 | FR-009/013/014;NFR-002/005/006 | G3+G4; làm trước functional complete | Versions/parent run, retained raw, expiry/quota spec | 2 NiFiPG, operator NiFi UI+receipts, recovery/newversion/MISSING_CONTENT | 8 | TC-006/007/014/016 | Quyền operator/current DF scope, model immutable | Retry 3 same effect, newversion new result, history nguyên; expiry không replay giả | RISK-016/024 | Fixed policy/version+runbook, không interactive controls: 8→4 h; estimate lại nếu không đủ |
| G8B | QA integrity/security/queue/handoff | FEAT-029/031/032/033/034 | NFR-001–006;FR-008/014/016/018 | G2–G6+G8A functional complete | Fixed groundtruth, fault/negative-scope plan | Test receipts/metrics/defects/results với hardware/config/mode | 12 | TC-001–004 và TC-006–016 P0; **không TC-005 P1** | Không thêm feature, isolated DB/sink, capacity còn đủ QA | P0 AC có kết quả thực, điểm fail/NOT VERIFIED công khai; handoff gate tách runtime | RISK-022/023 | Không cắt 12 h test; giảm scope trước functional complete |
| G9 | Docs/demo/bảo vệ | FEAT-031/038/039 | BR-001–004;FR-018 | G8B raw results | Actual metrics+accepted limits | Trace/report/demo offline, knownlimits, không ROI/liveclaims giả | 6 | Rehearsal SC03/04/06/07/08, link/count/checkclaims | P0 tests có kết quả đáng tin | Demo độc lập Internet, giới hạn handoff/capacity/source minh bạch | RISK-021/022/023 | Giữ 6 h docs/demo, không thay bằng thêm connector |
| BUFFER | Dự phòng defect/học, không thêm feature | Không thêm FEAT | NFR-002/004 | Dùng khi có de la y thực | Actual de la y/defect | Bảo toàn 18 h QA/docs | 14 | Re test đúng phần lỗi | Còn capacity tương ứng | Nếu hết buffer thì scope review/deadline, không nén QA | RISK-004 | Rút còn 12 h chỉ cùng gói 100 h có 12 h implementation cuts |

Tổng8+12+12+12+10+14+6+8+12+6+14=**114 h**. QA cuối 12+6=18 h, buffer 14 h tách riêng; không cộng buffer hai lần. SAFE 100 h giảm 12 h implementation và 2 hbuffer, giữ 18 h QA. EXTENDED 142 h thêm GitHub 10 h/XLSX 8 h/UI 4 h/QA 4 h/buffer 2 h, vượt 120 h trước actualdiscovery. G7 AI=0, DEFER; external collector không núp trong gói internal HTTP G3.

## Critical path và milestone theo giờ công việc

```mermaid
flowchart LR
 S["SPIKE 8h - độc lập G1"] --> C["Scope freeze + capacity/DEC gate"]
 C --> F["G1 12h auth/model"]
 F --> I["G2 12h lexical/file"]
 I --> T["G3 12h atomic ingest"]
 T --> R["G4 10h reconcile/confirm"]
 R --> U["G5 14h 3UI"]
 R --> E["G6 6h PDF/JSON"]
 T --> V["G8A 8h recovery/retention"]
 U --> FC["Functional complete"]
 E --> FC
 V --> FC
 FC --> Q["G8B 12h tests"]
 Q --> D["G9 6h docs/demo"]
```

Một dev nên UI fixture/contract có thể xen kẽ trong cùng ngân sách, không xem mũi tên song song là thêm nguồn lực. Mốc cumulative dự toán: 8 h spike, 20 h foundation, 44 h lexical+atomic ingester, 54 h reconcile, 82 h đủ implementation (UI 14+export 6+recovery 8). Sau đó 18 h QA/docs; buffer 14 h dùng theo defect. Đây không là timesheet hoặc calendar đã xác nhận.

## Phần học trước, phụ thuộc ngoài và offline

Học RecordReader/schema/coercion/failure routes, ParameterContext/process groups, queue/provenance/replay trước; business permission/receipt rõ trước confirm. Spike queue dùng bounded local synthetic sink để không chờ foundation; DB failure/atomicity cần G1/G3 và DB demo cách ly. Chỉ sau được giao runtime mới cài/chạy, không chiếm port/process của UTB/AI.

P1:PIPE-002/FR-002/TC-005 GitHub HTTP fixture→live có grant,+10 h; XLSX+8 h sau reader spike. P2:PIPE-003/API-106–108/UTB revoke adapter, source thứ ba, custom console/pane/reviewer; estimate riêng. Các phần đó không prerequisite P0; không lấy việc “cắt live/fuzzy” để giảm gói 114 h đã không có.

Offline demo: 2 source business fixtures có cùng work ref+provenance synthetic, raw giữ có quyền, error/duplicate/identity/coverage cases, 50 FF threshold 3 queue test, receipt lostACK/3 replay/newversion, MISSING_CONTENT, PDF+manifest. UTB report open/upload/scan/Mentor access là gate riêng sau cho phép runtime; nếu không đạt, vẫn chứng minh preparation cho SV và giảm tuyên bố Mentor, không thêm hệ thống chia sẻ. Không cần Internet/API key/VPS hoặc AI mới để chứng minh NiFi.

Trước G0.4/G0.8 cần DEC-004/005/006/007/008/010/012/014/015/017/018/020/022; quyết định retention và current DF scope không tự thay quyền UTB. Tái sử dụng code phải đúng revision/scope trong [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md), không copy source tree hay credentials. G0.4/G0.8/implementation **NOT STARTED**.
