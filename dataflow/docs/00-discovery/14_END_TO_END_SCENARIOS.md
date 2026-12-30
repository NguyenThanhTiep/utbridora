# G0.3 — End-to-end Scenarios

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

## Phạm vi và trách nhiệm chung

Mọi kịch bản là **DESIGN_V1 / NOT RUN**. P0 dùng2 nguồn nghiệp vụ synthetic qua file CSV+JSON, demo account/grants được operator cấp; không chạy connector HTTP khi đọc file. UTB giữ task/report/review chính thức; NiFi điều phối/normalize/schema/queue/recovery; Spring DF giữ permission, business errors, atomic records+receipt và confirmation/export; SQL bảo đảm transaction/keys. Không AI mới P0. Handoff UTB là gate runtime riêng, không tự coi PDF upload hỗ trợ end-to-end chỉ từ source UI.

## SC01 / UC-001 — CNTT: nhật ký CSV + repo activity JSON

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / OFFLINE_FILE+LOCAL_APP|
| Actor |DF_STUDENT|
| Precondition |Operator cấp2 connection cùng case, source identities assigned; version schema v1 được hỗ trợ|
| Trigger / input |SV upload journal.csv và repo-activity.json có nhãn SYNTHETIC; J-001/rev1 và commit-demo-001/rev1 cùng sharedWorkRef W-001, 2 locator, 60 phút chỉ journal khai|
| Main flow |Lưu raw/file hash+locator → lexical parse → NiFi route → API-109 commit receipt → SV accept assigned mapping → exact scoped link → review coverage → confirm → backend PDF+JSON|
| Alternative |Không shared ref thì SV manual link có lý do; không suy từ title|
| Exception |Mapping chưa cấp hoặc batch chưa terminal: block confirm; unsupported schema whole file quarantine|
| Trách nhiệm |UTB: chỉ report workflow hiện có sau handoff; NiFi: PIPE-001/004/005/006; DF: guard/transaction/link/confirm/export; AI: không gọi, timeline UTB không tự nhận manifest|
| Expected / Acceptance Criteria |1 work, 2 evidence; duration 60 không120; PDF+manifest cùng snapshot và full lineage; TC-001/015|
| Demo dự kiến |2 file fixture, không HTTP/API key; activity/source/locator/revision/capturedAt/limitations có trong PDF|

## SC02 / UC-002 — Một việc nhiều nguồn, không đếm trùng

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / OFFLINE_FILE+LOCAL_APP|
| Actor |DF_STUDENT|
| Precondition |2 source connections scoped; exact shared ref và expected sources được khai báo|
| Trigger / input |Journal J-01 được import lại cùng payload, repo G-01 cùng W-01; 3 occurrences: journal, repo, journal duplicate; mở rộng Jira là biến thể P2 không thuộc P0|
| Main flow |Lexical preserve occurrence locator → atomic classify 2 new/1 duplicate → link 2 source results vào 1 work → chọn duration/quantity theo nguồn → review counts|
| Alternative |Same title nhưng W-02 khácW-01 giữ 2 work; có thể manual link/unlink có audit|
| Exception |Same revision khác payload tạo conflict, không auto overwrite; unresolved work bị loại có reason hoặc block chọn|
| Trách nhiệm |UTB: không đổi task/completion; NiFi: normalized envelopes+retry; DF/SQL: source/result/receipt keys và human links; AI: không tham gia|
| Expected / Acceptance Criteria |3 input=2 new+1 duplicate, 0 rejected; 1 work 2 evidence; conflict flag không là inputbucket; không sum duration mirrors; TC-002/015|
| Demo dự kiến |2 nguồn nghiệp vụ fixture, 1 repeat; thirdJira/P2 chỉ specification|

## SC03 / UC-003 — Logistics không cần GitHub/Jira

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / OFFLINE_FILE+LOCAL_APP|
| Actor |SV Logistics|
| Precondition |Assigned case/source warehouse, template generic activity|
| Trigger / input |Upload nhật ký CSV và warehouse-execution JSON; J-L 01 và dispatch-demo-01 cùngW-L 01, quantity 12 vận đơn ở 2 nguồn, Unicode và offset+07|
| Main flow |Raw→lexical→NiFi normalize/unit/date→receipt→SV xem 2 evidence→chọn quantity 12→confirm tuần→PDF+manifest|
| Alternative |Kinh tế/Quản trị/Kỹ thuật dùng cùng generictemplate và unit phù hợp; XLSX là P1+8 hkhông prerequisite|
| Exception |Khác unit hoặc source account chưa cấp không tự convert/claim; record lỗi lưu detail|
| Trách nhiệm |UTB: report/review; NiFi: file routes; DF: units/identity/link/count/snapshot; AI: không cần|
| Expected / Acceptance Criteria |1 work 2 evidence, quantity 12 không24; không provider/token, ngành khác IT vẫn dùng được; TC-003/015|
| Demo dự kiến |Journal mô phỏng tự khai + hệ thống kho mô phỏng có provenance khác nhau, không dữ liệu khách hàng|

## SC04 / UC-004 — Mixed invalid records và malformed file

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / OFFLINE_FILE+LOCAL_NIFI/SERVICE|
| Actor |SV/operator|
| Precondition |Rawstore/errors to re scope+quota, schema v1|
| Trigger / input |Upload CSV/JSON gồm row hợp lệ và lỗi; Valid+quantity 'abc'+missingID+Unicode+31/02; file quotes hỏng riêng; JSON root hỏng riêng; schema 99|
| Main flow |Giữ raw byte/file hash→gán logicalrecordordinal/startline hoặc JSON pointer→normalize cấu trúc→business validation→full errors persisted cùng receipt→UI row/field|
| Alternative |SV sửa file ngoài rồi re-import tạo revision mới đúng rules; không sửa source cũ|
| Exception |Quotes/root không parse được→whole file quarantine; unsupported schema→whole file blocked; attribute dài không là kho lỗi|
| Trách nhiệm |UTB: không tham gia; NiFi: schema route+failureFlowFile; DF: lexicalboundary+raw/row error+receipt; AI: không tự sửa dữ liệu|
| Expected / Acceptance Criteria |Không silent drop/coercion mất giá trị; valid rows commit; invalid có locator/rawref/error co de; malformed không bị hứa tách từng dòng; TC-004/012|
| Demo dự kiến |Fixed mixed fixture, raw value sai kiểu dài hơn attribute limit; chưa chạy spike|

## SC05 / UC-005 — HTTP collector timeout/rate limit/khôi phục

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P1 / HTTP_FIXTURE rồi LIVE_READ nếu được duyệt|
| Actor |Operator|
| Precondition |PIPE-002 được mở scope+10 h, HTTP mock riêng; live phải có grant/ratepolicy|
| Trigger / input |Mock collector 2 trang, 429 rồi timeout 5 xx; Mock response+Linkheader+Retry After; không dùng file import thay HTTP test|
| Main flow |InvokeHTTPpage 1→receipt→page 2 failure→retry bounded giữ checkpoint→resume→allpagesreceipts→advance cursor|
| Alternative |Không có grant live thì chỉ HTTP_FIXTURE có nhãn; file snapshot demo P0 không cần SC05|
| Exception |401/403 stop; vượt 3 attempt→FAILED/missingsource; không báo complete|
| Trách nhiệm |UTB: không tham gia; NiFi: HTTP pagination/retry; DF: scoped receipt/checkpoint; AI: không gọi|
| Expected / Acceptance Criteria |Không mất/nhân source version; coverage partial khi thiếu page; P0 không phụ thuộc test này; TC-005|
| Demo dự kiến |Localmockfuture chỉ sau phê duyệt; không API thậtG0.3.2|

## SC06 / UC-006 — Back pressure với sink/DB demo chậm

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / LOCAL_NIFI+ISOLATED_SINK/DB|
| Actor |Operator|
| Precondition |Runtime cách ly được duyệt, không UTB/AIexisting; 1 ingress task, queue test 3 FF hoặc 128 KiB|
| Trigger / input |Gate/slow sink demo để queue tích lũy đủ ngưỡng; 1000 synthetic records/20 perFF=50 FF,~8 KiB/FFđo thực; ít nhất 20 FFsẵn khi gate|
| Main flow |Producer vào queue→quan sát ngưỡng→upstream hạn chế→mở sink~1 FF/s→queue drain→đối chiếu receipts/records|
| Alternative |Spike đầu dùng local bounded sink chưa cần Spring; DBfault test sau thêm API-109|
| Exception |Disk/quota tới→denynewinputs có lý do; không xóa active flow/đổi DB UTB; inflight có thể overshoot threshold|
| Trách nhiệm |UTB: hoàn toàn độc lập; NiFi: queue/backpressure/provenance; DF/SQL: sink receipts+completion; AI: không tham gia|
| Expected / Acceptance Criteria |Có evidence count/bytes/age, pause/resume/drain; 50 receipt chunks/1000 inputs terminal đúng groundtruth, no prematureCOMPLETE; không chỉ dùng1000 rows tuyên bố PASS; TC-006/013|
| Demo dự kiến |Testspec ở NiFi; chưa fault injection hoặc benchmark|

## SC07 / UC-007 — Atomic receipt, retry, replay và reprocess

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / LOCAL_NIFI/SERVICE/DB|
| Actor |Scoped operator|
| Precondition |Source/result/receipt keys, Spring tx duy nhất, retainedraw+processing versions|
| Trigger / input |LostACK/precommitfailure/concurrent batch hoặc operator replay có reason; Mixed 2 new+2 dup+1 invalid; receiptkey requesthash; runR 1, v1; reprocessR 2 parentR 1, v2|
| Main flow |Classify dưới connection lock→commit records/results/errors/receipt/counters→lostACKlookup→replay 3 cùng version→reprocess version mới có parent|
| Alternative |Byte provenance hết nhưng raw còn→reingest đúng version; raw cũng hết→MISSING_CONTENT|
| Exception |Precommit rollback mọi thay đổi; request key cũ, hash khác 409; same ID/revision diff payload variant conflict; không overwrite confirmed|
| Trách nhiệm |UTB: không write; NiFi: retry/replay UI+correlation; DF/SQL: atomicingest+versioned results/audit; AI: không tham gia|
| Expected / Acceptance Criteria |5 input=2 new+2 dup+1 rejected; concurrent same request 1 receipt; lostACK/3 replay counts effect không tăng; v2 tạo new result không new work; chunk 1/3 không COMPLETE; TC-007/013/014/016|
| Demo dự kiến |Faultsynth isolated sau phê duyệt; G0.3.2 chỉ thiết kế|

## SC08 / UC-008 — SV confirm, PDF handoff, Mentor đọc UTB

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / LOCAL_APP + UTB_HANDOFF_GATE|
| Actor |DF_STUDENT và current Mentor UTB|
| Precondition |Mapping/current DF scope, selected source/result/rules/coverage versions hợp lệ; record chọn không có blocker; UTB report file flow cần kiểm runtime|
| Trigger / input |SV confirm snapshot và xuất gói; Selected work/evidence; PDF appendix≤5 MiB đề xuất; JSON manifest; snapshot version|
| Main flow |DFrecheckversionvector→immutable confirm→backend PDF(activity/source/locator/revision/capturedAt/limitations)+JSON→SV tự mở UTB report, rà nội dung/upload PDF đúng binding→scanCLEAN→Mentor open/review UTB|
| Alternative |UTB file gate không đạt: chỉ bàn giao dữ liệu chuẩn bị cho SV, giảm lợi ích Mentor; không mở public link/pane/API/SSO|
| Exception |DF grant/mapping/link/source version đổi trước confirm→stale/revoked; UTB file denied/scan pending chưa thể đọc PDF|
| Trách nhiệm |UTB: uploadguard/binding/scan+save/submit/review; NiFi: đã chuẩn bị dữ liệu, không PIPE-007 PG; DF: confirm/PDF+manifest; AI: UTB timeline không tự nhận DF|
| Expected / Acceptance Criteria |Mentor chỉ 1 UTB login, đọc PDF nếu gate đạt; JSON không phải UI; Student confirm không là DN xác minh; CODE UIEVD-008 không runtime PASS; TC-008/015/016|
| Demo dự kiến |Synthetic PDF+một case/report đúng quyền với file policy; chưa thực hiện runtime|

## SC09 / UC-009 — Tên giống, mapping chưa được cấp, revoke DF

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / LOCAL_APP/SERVICE|
| Actor |Hai SV synthetic và operator|
| Precondition |Ten an tA/B, caseA/B, source Account immutable khác; operator provisiongrant, mapping candidates|
| Trigger / input |Cùng displayName hoặc SV gửi case/source Id tùy ý; revoke DF giữa preview và confirm; SV-A/SV-B, tên trùng, authEpoch/mappingVersion/linkVersion|
| Main flow |Trustedgrantresolve→chỉ show assigned candidates→SVaccept→mọi read/confirm/exportcheckcurrentDFscope|
| Alternative |Chưa assigned→pending operator, cấm SV tự nhận quyền; operator chỉ cấp không confirm nội dung|
| Exception |Crossscope 403 không leak raw; authEpoch đổi/chuyển mapping invalidate preview; UTB revoke chưa có adapter không tự phát hiện|
| Trách nhiệm |UTB: guard riêng khi dùng report; NiFi: serviceconnectionbound; DF: demo account/grant/versionguards; AI: không suy ownership|
| Expected / Acceptance Criteria |Không false mapping theo tên; DF revoke block read/confirm/export; liverevokeUTBtest P2 riêng, không claim P0; TC-009/011|
| Demo dự kiến |2 tenant/2 case/2 sourceIDs synthetic không credential thật|

## SC10 / UC-010 — Nguồn thay đổi sau confirm hoặc report đã nộp

| Mục | Đặc tả dự kiến |
|---|---|
| Priority / execution mode |P0 / OFFLINE_FILE+LOCAL_APP|
| Actor |SV/operator|
| Precondition |Snapshot v1 confirm có selected result v1; report UTB official có thể đã nộp|
| Trigger / input |Source v2 hoặc reprocess validation v2 đến; Same externalID/revision mới hoặc raw hash variant, processing v2, parent run|
| Main flow |Persist new source/result→candidate v2+stale notice→giữ snapshot v1 values/refs→SV rà và confirm v2 nếu còn quyền|
| Alternative |Export v1 được phép nếu current grant còn hợp lệ, ghisnapshotversion+source availability notice; raw expired metadata export có warning|
| Exception |Same revision diff hash conflict block selected record; không rewrite UTB report, nội dung đã confirm hoặc đã download|
| Trách nhiệm |UTB: giữ official report/version/review; NiFi: ingest/reprocess lineage; DF: immutable versioning/current permission/export; AI: không auto write|
| Expected / Acceptance Criteria |History v1 không đổi, v2 có parent+versions; counts work không tự tăng; export không mix current work row và old source; TC-010/014/015|
| Demo dự kiến |2 version cùng fixture, không gọi API UTB thật|

## Giới hạn và phê duyệt

Đây là 10 kịch bản, 9 P0+1 P1; variant third source/live UTB P2 ghi rõ, không là gate P0. Catalogue 16 TC, 12 quality decision examples và version checks ở[SRSInput](16_SRS_INPUT_AND_TRACEABILITY.md). Quyền UTB file hệ thống thật không được suy từ demo DF; không tạo dữ liệu thật, chạy faults, build/test hoặc NiFi trong phiên này. DEC-004/006/012/014/015/018/020/022 chờ duyệt.
