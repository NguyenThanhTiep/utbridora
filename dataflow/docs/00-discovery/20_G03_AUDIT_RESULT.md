# G0.3 — Audit Result, Discovery v1.1

Ngày 22/12/2026, tiếp tục G0.3/G0.3.1 bằng chứng đã có. **G0.3.2 là chỉnh sửa và QA tài liệu; không phải runtime verification hoặc phê duyệt sản phẩm.** Independent Review v1.0 đã yêu cầu sửa đổi; v1.1 chờ phản biện lại. USER APPROVAL: PENDING; G0.4/APPLICATION IMPLEMENTATION: NOT STARTED.

## Snapshot / nguồn / giới hạn

DataFlow branch feature/utb-dataflow, baseline/HEAD e 5 b 2 cc 25 ab 62 a 050882 fee 15291412 c 9 a 5 ab 6 f 0 f. AI branch/HEAD lịch sử feature/ai-plan-research-20261220 /31 dd 38 dfedada 2 aad 895338 b 2126 de 8 e 8 c 190622; không GitAI/fetch/reset. 15 source hashes đối chiếu có mục tiêu; EVD-033 working hiện tại khác lịch sử, bản lưu G4C.1 khớp lịch sử. Không re hash toàn AI và không quy drift thành thay đổi của nhiệm vụ này. MAIN_CURRENT chỉ origin/main local tại khảo sát gốc, không remote la test.

G0.3 có khảo sát 93 file/source/test/tài liệu, 126 Evidence IDs, 7 AIfeatures, 30 business capabilities, 40 overlap rows. G4C.1 lịch sử JUnit 269+4 Java/156 unit/190 browser=619, 33 inputhashmatch được báo theo phạm vi đã đối chiếu; không chạy lại hoặc cộng G4C994. G3A.3 snapshot báo 480 mock cases, chỉ TEST_RESULT_REPORTED, không runtime DataFlow. V2gốc UNKNOWN và AI working status đầy đủ UNKNOWN không được lấp bằng suy đoán.

## G0.3.2 — Tiếp thu R01–R12

Disposition là kết quả tiếp thu phản biện, không phải user approval hoặc testPASS. Runtime criteria đều NOT RUN. Chi tiết kỹ thuật dẫn tài liệu theo số tên file trong [README](README.md).

| ID | Nhận định | Disposition | Lý do / bằng chứng | File/mục sửa | Kiểm tra / kết quả | Điểm mở / giai đoạn |
|---|---|---|---|---|---|---|
| R01 | 15 fingerprint sai định dạng; QA cũ bỏ sót | ACCEPTED | 14 currentbyte hashes+1 historical copy EVD-033 khớp hash gốc; 93 hàng kiểm regex, không chỉ stripspace | 01/Fingerprint vàR01; 20/QA lịch sử | Đã đối chiếu 15 trường hợp; 78 hash khác chỉ formatvalid trongG0.3.2 | AI current drift EVD-033; 78 historicalbytes không re-hash, không runtime claim |
| R02 | Retry/reprocess/snapshot chưa tách | ACCEPTED | Immutable source/result/snapshot; source payload variant+processing signature+parent run | 07/model; 09/recovery; 14/SC07/10; 16/RULE-003/006 | Thiết kế expected lostACK/3 replay/new rules/revision conflict; chưa chạy | G1/G3/G8A+TC-007/014 sau duyệt |
| R03 | Records và receipt thiếu chủ transaction | ACCEPTED | SpringAPI-109 sole tx owner; service grant; connectionlock, classify mixedrows, receiptkey/requesthash | 05/service; 06/API-109; 07/transaction; 09/PIPE-005; 15/19 effort | 12 hingest gồm serviceauth/API; precommit/lostACK/concurrent/in complete batch AC rõ | TC-013/DBfault NOT RUN |
| R04 | Mentor không có đường đọc minh chứng trongA | ACCEPTED | PDF appendix+JSON; SV upload report binding;EVD-008UI và 014/028 policy không làE 2 E | 02/04/06/12/13/14/15/16/18 | Gate upload/scanCLEAN/Mentor open và giảm benefit nếu fail đã mô tả | TC-008/016 runtime chưa kiểm; PDF≤5 MiB là proposal |
| R05 | DF demo quyền bị nhầm UTB live | ACCEPTED | Operator provision assigned synthetic grants; SVaccept-only; DFauthEpoch/currentrecheck; UTB revokeP2 | 05/06/13/14/16/17/18 | P0revokeTC-011 chỉ DF; export/downloadlimits rõ | Adapter/auth liveUTB chưa có; không copy quyền/credential |
| R06 | UI/buffer/milestone và capacity lạc quan | ACCEPTED | UI 14 h/3 areas; spike 8 h độc lập; 114 forward estimate có 18 QA+14 buffer; actual UNKNOWN | 00/12/13/15/18/19 | 100/114/142 h cộng lại; scopefreeze khác functional complete | Người dùng cung cấp H_used/ngày còn lại/giờ ngày, spike sau duyệt |
| R07 | Cutline không giảm P0;TC-005 nhầm bắt buộc | ACCEPTED | P0 file fixture khác HTTP mock; FR/SC/TC có priority/mode; 100 h cuts 12 implementation+2 buffer thực | 09/10/14/15/16/19 | TC-005/FR-002/PIPE-002 P1; QA P0 loại 005; DB/replay/isolation giữ P0 | Estimate rút 100 h cần kiểm spike, không tự cắt integrity |
| R08 | Parse/coercion có thể mất row errors | ACCEPTED | Raw+original locator trước lexical/normalize; wholefile malformed khác invalidrow; durable errorstore | 06/07/09/R08; 14/SC04; 16/FR-004/012 | Spike mixedtype/missingID/Unicode/date/quotes/schema 99 có expected | Spike và parsercompatibility chưa chạy |
| R09 | 1000 records có thể chưa chạm backpressure | ACCEPTED | 20 record/FF→50 FF; test threshold 3 FF/128 KiB; gate sink rồi 1 FF/s; đo queue pause/drain | 09/R09; 14/SC06; 16/TC-006; 19/SPIKE | SốFF đủ chạm count threshold, không chỉ recordcount | Chưa faultinjection/benchmark, overshoot hữu hạn cần đo |
| R10 | Rule chất lượng/count/confirm chưa khóa | ACCEPTED | 12 decisionexamples; block/warn/exclude; coverage plan; multiweek/mirror/counts/versionvector | 07/counters; 14; 16/RULE-009–012/Q 01–12/TC-015; 18 | Confirmchecks mapping/linking/selected data/rules/grants, không auto-merge cùngtitle | User duyệt domain rules;TC-015 NOT RUN |
| R11 | Retention và snapshot availability chưa cụ thể | ACCEPTED | Synthetic raw 7 d/content 48 h/event 7 d/metadata 14 d/export 24 h+quotas; availability riêng | 07/model; 09/R11; 16/TC-016; 17/18/19 | Event ≠ bytes; rawfallback hoặc MISSING_CONTENT; download ngoài không recall | Pin/version/property/runtime/resources/policy thật chưa kiểm; không cleanup thật |
| R12 | ZIP không tự chứa source; giá trị đa nguồn/ROI quá rộng | ACCEPTED | 93 external source links; M/C/Wpercolumn, 48 UNKNOWNcells; trích đoạn ngắn có snapshot/hash; 2 xuất xứ nghiệpvụ fixture | 01/coverage; 04/10; 08/dataset; 11/KPI; 00/20 | Không GitHubmain chứng minh dirty AI; form a ts≠business sources; pilotn=0, giả thuyết ROI | Independent re-review PENDING; không nghiệm thu production/UTHadoption |

## Thống kê v1.1 / consistency

| Nhóm | Số lượng thực trong catalogue | Giới hạn |
|---|---|---|
| Tài liệu |22 Markdown hiện có |Không thêm tài liệu/script/source |
| Evidence |126 ID; 93 filelinks/fingerprint; 26 official references |15 hash byte đối chiếu; 78 chỉ FORMAT_VALID ở G0.3.2 |
| Module / roles |12 nhóm; 4 globalroles+3 contextkinds UTB |Không đếm 7 globalroles; DF 2 humanrole+1 serviceP0, reviewerP2 |
| API |42 hiện có; 9 family đề xuất |5 familyDFP0(101–104, 109), 0 UTB newP0; 105P2, 106–108P2 |
| Data |20 bảng UTB mapped; 10 logicaltablesDF |Không migration hoặc DB live |
| AI/capability |7 AI; 30 CAP |KhôngAI DataFlow mới |
| Overlap/gap |40 FEAT, 10 GAP |24P0/3P1/5P2/8 OUT; 48 ô revision UNKNOWN, không toàn repo absence |
| Requirements/rules/tests |28(4 BR+18 FR+6 NFR), 12 RULE, 16 TC |FR-002/TC-005P1; 15 TCprimaryP0, runtimeNOTRUN |
| Decisions/risks |23 DEC, 25 RISK |23 productdecisionsNEEDS_CONFIRMATION |
| Screens/pipelines |6 SCR(3P0); 7 logicalPIPE/2 NiFiPGP0 |PIPE-007backend, 002P1, 003P2; operatorNiFiUI+receipt |
| Budget |100/114/142 hforwardestimate |Khuyến nghị 114 h=82 implementation/spike+18 QA/docs+14 buffer; actualUNKNOWN |

## AC01–AC15 — đọc theo phạm vi tài liệu, không runtime

| AC | Kết quả G0.3.2 | Căn cứ / giới hạn |
|---|---|---|
| AC01 |PASS|Root/branch đúng, 22 file whitelist trongdiscovery; ZIP output ngoại lệ được user chỉ định.|
| AC02 |PASS|Baseline/source architecture giữ evidence đã đọc; origin/main remote la test chưa kiểm.|
| AC03 |PARTIAL|7 AI/roadmapG4C/G4C.1/G3A.3 đã audit lịch sử;V2gốc UNKNOWN, committed/working revision một số ô UNKNOWN, không re-audit semantics mới EVD-033.|
| AC04 |PASS|30 CAP+actualglobal/context roles; unknown nghiệpvụ đã côngkhai.|
| AC05 |PASS|42 mappingAPI, 20 bảng UTB, 10 DFlogical, 9 proposed families+minimumcontract, không đồng nghĩa đã cấp API grant.|
| AC06 |PASS|18 componentsdoc; 7 logicalPIPE/2 NiFiPG, atomicity/validation/queue/replay/retention+testspec; runtimeNOTRUN.|
| AC07 |PARTIAL|40 overlap có evidence M/C/W riêng; 48 ô thiếu evidence revision giữ UNKNOWN, không dùng working để chứng minh main.|
| AC08 |PASS|10 gap, 2 nguồn nghiệpvụ fixture, before/after measurement plan; ngườithửn=0, không ROI.|
| AC09 |PASS|4 options, A chính/A 100 h file dự phòng, D/B/C P2; handoffgatePDF chưa runtime.|
| AC10 |PASS|10 SC/UC, 9P0+1P1; 16 TC có priority/mode, không TC-005mandatoryP0.|
| AC11 |PARTIAL|100/114/142 hđãcộng, 18 hQA+12/14/16 buffer; actualspent/remaining/dayUNKNOWN, chưa cam kết 15 ngày.|
| AC12 |PASS|28 requirements/12 rules/RTM/23 DEC/25 RISK/plan input, PROPOSED, không SRS.|
| AC13 |PASS|Đọc22file UTF-8 strict;75internal/93external-source links tồn tại;IDs/fingerprint/table/fence kiểm riêng ở QA dưới.|
| AC14 |PASS|Git status chỉ22discovery files như đầu phiên;khôngapp/AIwrite hoặc runtime/Gitmutation;outputZIPv1.1 được chỉ định riêng.|
| AC15 |PASS|Doc IDs/counts/priority-modes/budget100/114/142 vàplan114 khớp;ZIPparity là gate đónggói báo riêng khi bàn giao.|

G0.3 historical PASS trước phản biện không là chứng nhận v1.1 độc lập. Current discovery **PARTIAL về coverage revision/capacity/runtime**, đủ đưa ra G0.4 để người dùng phản biện vì mọi unknown/decision được ghi rõ; không tự thực hiện G0.4. G0.3.2 có thể COMPLETED về sửa tài liệu/QA/đóng gói khi các kiểm tương ứng đạt; không xóa các điểm PARTIAL bằng đổi nhãn.

## Đính chính QA lịch sử G0.3/G0.3.1

QA v1.0 không phát hiện 15 SHA có khoảng trắng, nên lời khẳng định không lỗi định dạng fingerprint bị rút lại. Kết quả 93 source hash matched ở G0.3 là lần quan sát lịch sử, không mô tả G0.3.2;EVD-096 đã refresh G0.3.1, không dùng hash cũ. Các con số 90/116/156 h, 4 UIP0/3 PG/9 table/8 API families là phương án v1.0 đã bị thay bởi scope v1.1 ở các tài liệu liên quan. Mermaid G0.3.1 chỉ fence/review thủ công, parser/render chưa kiểm; không nâng nhãn.

ZIPv1.0 được giữ nguyên, tên UTB_DataFlow_G0.3_Discovery_Review_Package_v1.0.zip; sha lịch sử đối chiếu bên ngoài package, không ghi ZIP sha vào Markdown trong chính ZIP. Không phục hồi tài liệu hiện tại tự động từ ZIP cũ, không tuyên bố independentreviewPASS.

## QA G0.3.2 và packaging protocol

Đã đọc lại bản trên đĩa bằng UTF-8 strict lúc 15:05:27 +07:00, sau đó chỉnh một số mô tả counters/version và kiểm lại trước đóng gói. Kết quả QA tài liệu được xác nhận lại trên snapshot nguồn cuối:

- Đúng22/22 Markdown, không rỗng; nội dung bản đĩa khớp bản đã duyệt trong phiên. Chỉ22file hiện có bị sửa, không thêm file.
- 75 internal links mở được;93 source links tồn tại trong workspace gốc, **không chứa source bytes trong ZIP**;51 web-link occurrences được phân loại công khai, không kiểm lại toàn bộ URL/network. Tổng219 links; không lỗi relative link được phát hiện.
- 126 EVD,30 CAP,40 FEAT,6 SCR,42 existingAPI+9 proposedfamilies,7 PIPE,4 BR/18 FR/6 NFR/12 RULE,10 UC/16 TC,23 DEC/25 RISK; không duplicate canonical definition hoặc ID tham chiếu thiếu. Tham chiếu nhiều lần không là định nghĩa mới.
- 93/93 fingerprint hợp regex64hex.15corrupted rows có byte đối chiếu (14current+1historicalcopy);78remaining rows **NOT_INDEPENDENTLY_VERIFIED trong G0.3.2** về bytes, không thay bằng hash mới để hợp thức hóa lời chứng cũ.
- 60 Markdown tables đúng số cột; code fences đóng đủ.8Mermaid blocks kiểm fence và cấu trúc bằng mắt; **parser/render NOT VERIFIED**, không cài thêm công cụ.
- Đối chiếu P0/P1/P2 giữa FR/SC/TC/PIPE/SCR/API;TC-005 chỉP1,liveUTBrevokeP2.100/114/142 giờ cộng lại đúng;planP0=114,UI=14,18QA/docs+14buffer. R03 service/API/atomicity tính12h;không bỏ integrity tests để ép fit.
- R01–R12 đủ12dispositions ACCEPTED, mỗi dòng có file/kiểm tra/điểm mở; không suy proposal đã USER_CONFIRMED. Không có runtime result DataFlow được tạo hoặc gán test dự kiến là đã chạy.
- Scan credential patterns thông dụng không phát hiện chuỗi credential; đã rà source excerpts ngắn/PII/scope thủ công, không mở secret để đối chiếu. Không coi regex là chứng minh tuyệt đối mọi dữ liệu đều không nhạy cảm.

Lỗi phát hiện trong G0.3.2:15fingerprintformat;QA lịch sử quá rộng;EVD range tham chiếu nhầm099 (ID không tồn tại);một dòng separator CAP thiếu cột; phase IDs G8A/G8B bị tách khoảng trắng khi biên tập;SCR ID ở bảng effort bị đọc như định nghĩa trùng. Đã sửa và kiểm lại. Giữ nguyên catalogue42API hiện có và phần20bảng UTB so bản trước chỉnh scope, tránh làm sai locator/endpoint khi biên tập. Java baseline21 được đối chiếu lại EVD-060:11 từ dữ liệu đã thu, không tự đổi sang17.

**Documentation QA: PASS trong phạm vi trên.** Runtime/NiFi/application tests, Mermaid parser/render, independent re-review và user approval chưa đạt bằng lần QA này. File ZIP phải qua readback/parity/no-overwrite protocol tiếp theo; kết quả thực và ZIP checksum nằm trong thông điệp bàn giao, không có checksum tự tham chiếu ở đây.

Chỉ đóng gói đúng22Markdown root bằng .NET ZipArchive, CreateNewv1.1, nooverwrite/noencryption. Kiểm readback/decompress mọi entry, sha entryso source, sourcehash trước/sau, giữv1.0byte/hash. ZIPsize/hash/chứng nhận integrity thực báo ởchat sau đóng gói; không sửa Markdown sau khi parity xác nhận, không ghi checksum tự thamchiếu vào ZIP. Nếu v1.1tồn tại dừng báo version conflict, không tự đổi tên/ghiđè.

## Phạm vi thay đổi / an toàn

Cập nhật 22 file đã có dưới dataflow/docs/00-discovery; README liên kết đủ 21 file còn lại. Output duy nhất ZIPv1.1 ởoutputs/UTB_DataFlow/G0.3; không script/file tạm. KhôngAI/applicationsource changes do nhiệm vụ, không Git add/commit/push/merge/fetch/config/ACL/ownership, không build/test ứng dụng/DB/migration/Docker/NiFi/provider/API nghiệpvụ/deploy. Đọc 15 filehash và 1 bản lưu AI lịch sử là read-only; file AI có thể đổi đồng thời nên không claim toàn AI unchanged. Link source ngoài ZIP không chứa bytes; không đưa cả source/.git/credential vào gói.

## Điểm dừng / quyết định mở

R01–R12 được tiếp thu ởcấp tài liệu; thiết kế mới vẫn DESIGN_V1/NEEDS_CONFIRMATION, userapprovalPENDING. Các nhóm chốt choG0.4 ở[DecisionRegister](18_DECISION_REGISTER.md): scope/capacity; A/PDF handoff+UTBSoT; demo grants/quality/confirm; Springtx/NiFi/model; retention/local/noAI. G0.4 NOT STARTED. APPLICATION IMPLEMENTATION NOT STARTED.
