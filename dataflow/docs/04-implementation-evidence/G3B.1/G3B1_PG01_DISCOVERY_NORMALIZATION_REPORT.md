# G3B.1 — PG-01 Discovery và Lexical Normalization

**Kết luận: G3B.1 PARTIAL; DF-G3-T005 PARTIAL; DF-G3-T006 PARTIAL.** Ngày 28/12/2026, múi giờ +07:00. Đã triển khai và kiểm từng đoạn PG-01 trên NiFi thật; chưa nghiệm thu đầy đủ hai task. Bản flow không tự vượt qua manifest guard hoặc gửi CHUNK.

Điểm chặn chính: **G3B1-F01** — SplitRecord 2.13.0 thực tế sinh fragment index từ0, xung đột P05/S09 yêu cầu một-based. **C-F04-07 đã PASS sau khi RAM hồi phục**, giữ cả lịch sử bị guard chặn. Các ca backend commit/HTTP409 còn ngoài phạm vi. QA ghi nhận sai lệch khoảng mẫu RAM ban đầu; sampler đã sửa và kiểm trên lần resume07, xem F03 và [verification](VERIFICATION.md). Giữ Gate0 PARTIAL, full Gate A/B–E NOT_RUN; T007–010/G4/G6/G9/P1/PRE01 chưa thực hiện trong nhiệm vụ này.

## 1. Workspace, checkpoint và nguồn chuẩn

- Worktree: `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`; branch `feature/utb-dataflow`; HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`.
- Kế thừa G3A T001–004 PASS theo phần cuối [G3A verification](../G3A/VERIFICATION.md#g3a-fix03-resume-20261228): 23 SQL và 195 offline là **lịch sử**, không chạy lại hoặc cộng vào G3B.1.
- AGENTS áp dụng có SHA-256 `84fd780330abb669234b508fd96e2e129c5786350cf9eac116bec62f719d344d` tại preflight. Không đọc source/Git/env/log/credential hoặc dữ liệu AI.
- Nguồn task/AC: [P05](../../03-implementation-plan/05_NIFI_IMPLEMENTATION_PLAN.md), [P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [P10](../../03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md), [P11](../../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md), [P01 F01–F04](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md); hợp đồng [S07](../../02-specification/07_REST_API_CONTRACTS.md), [S09](../../02-specification/09_NIFI_PIPELINE_SPECIFICATION.md), [S14](../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md). Không sửa các nguồn chuẩn này.

Run chính: `g3b1-20261228T035307736Z-24f9bd11`. Artifact ignored được giữ ở [run directory](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/). Chúng không phải tài liệu/source được Git lưu. [README/harness](../../../nifi/README.md) chứa logic tái lập, tách khỏi [core flow](../../../nifi/core-flow.json).

## 2. Task → AC → owner → điểm đo

| Task / nhóm AC | Owner gốc | Processor / port | Kết quả thực tế | Evidence |
|---|---|---|---|---|
| T005 prerequisite | T004/G3A | RAW/native envelope contract | PASS kế thừa, không SQL mới | E01 |
| Discovery tên/path/age/poll | T005 | 001/002 → 003 | Hai ListFile riêng, timestamps, đúng regex đầy đủ; không recurse/Record Writer; producer path guards kiểm riêng | E03/E07/E13 |
| Fetch/binding/raw metadata | T005 | 003/004 → RAW_REQUEST | SHA/bytes/UUID giữ nguyên, metadata cấu hình tin cậy, xóa stale state; lỗi fetch được giữ | E04/E07/E05 |
| HTTPS PREPARE và expected headers | T005 | RAW_SEND → 005 → RAW_RESPONSE; PREPARE_OK → 016 | NiFi HTTP/TLS thật với **SYNTHETIC_BOUNDARY**; không chứng minh backend authority/receipt/SQL | E04/E05 |
| F04 restart trước fetch | T005 | queue 002→003 | PASS, UUID và state giữ; poll sau restart không lặp | E07 |
| F04 restart trước HTTP | T005 | queue 003→004 | PASS recovery sau RAM hồi phục; giữ UUID/hash,0API mới | E07/E10/E14 |
| F04 sau commits / backend409 | T005 | PG02 + backend | 08/09 NOT_RUN; 14 chỉ producer PASS, API409 NOT_RUN | E07 |
| T006 dependency | T005 | — | Chưa đạt đầy đủ nên T006 không được chốt PASS | E07 |
| Lexical schema / normalization | T006 | VALIDATED_MANIFEST → 006/008 | Schema v1 tường minh; null/empty/Unicode/locator/fields giữ đúng ở bộ cuối | E04/E06 |
| Split 20/ordinal/key | T006 | 009 → 010 | 0/1/19/20/21/200; không mất ordinal, không tự cấp key hoặc loại business duplicate | E04 |
| P_META / CHUNK initializer | T006 | 010 → 017 → 015 | 23 component cases đạt; native splits **bị chặn F01**; hai seed synthetic hợp lệ kiểm 015 nhưng không là end-to-end proof | E05 |
| Export/import | T005/T006 | PG01 boundary | 12 STOPPED/3 service/3 input/6 output/23 connection; không diagnostic/stub default/secret | E08 |

Không chuyển owner C-F04-08/09/14 sang G9. Mapping DF-TC-041–047/069/070/073 chỉ được kiểm theo subcase tại bảng này và verification; không nâng toàn root hoặc full Gate A.

## 3. Hiện trạng triển khai

PG-01 có **12 production instances, 9 loại**: 001/002 ListFile; 003 FetchFile; 004/015/016 UpdateAttribute; 005 InvokeHTTP; 006 ConvertRecord; 008 UpdateRecord; 009 SplitRecord; 010 EvaluateJsonPath; 017 RouteOnAttribute. Ba service: JsonTreeReader schema text v1, JsonRecordSetWriter array/không infer, StandardSSLContextService với trust riêng.

Toàn G3 vẫn dự kiến 18 instances/10 types/2PG. Không tạo sáu processor PG02 007/011/012/013/014/018. Các GenerateFlowFile/collector/router/diagnostic ports chỉ thuộc harness, không cộng vào production inventory và không nằm trong export.

```mermaid
flowchart LR
 L[001 journal và 002 tasks] --> F[003 Fetch]
 F --> R[004 RAW init]
 R --> RR[RAW_REQUEST tới dispatcher ngoài PG01]
 RS[RAW_SEND] --> H[005 HTTPS API009]
 H --> RP[RAW_RESPONSE tới raw guard]
 OK[PREPARE_OK] --> M[016 expected metadata]
 M --> MR[MANIFEST_REQUEST tới PG02]
 V[VALIDATED_MANIFEST NONEMPTY] --> C[006 schema]
 C --> N[008 normalized fields]
 N --> S[009 split20]
 S --> J[010 extract]
 J --> P[017 P_META]
 P -->|valid| I[015 CHUNK init]
 I --> CH[CHUNK_REQUEST bàn giao]
 P -->|invalid| E[ERROR retained]
```

001/002 Timer5sec/tasks1/MinimumAge5sec; downstream Timer0sec/tasks1. Completion Strategy=None, inbox read-only. Queue threshold 3 FlowFile/`128 KB`; không tăng để cho ca200 qua. SplitRecord có thể tạo10 children trong một session, vượt threshold3 tạm thời; đây là soft back pressure, không phải exactly-once hay hard queue cap. Collector xử lý từng child sau capture, lỗi được chuyển tới queue giữ riêng, không drop.

### Phân biệt runtime với mô phỏng

| Đoạn | Verification | Giới hạn |
|---|---|---|
| List/Fetch/004, schema/008/009/010/017/015 | NIFI_RUNTIME_VERIFIED theo subcase | Không đồng nghĩa toàn workflow PASS |
| 005 POST raw bytes qua HTTPS | NIFI_RUNTIME_VERIFIED + SYNTHETIC_API009 | Server kiểm synthetic Bearer/hash và trả fixture, không current grants/SQL/receipt |
| RAW dispatcher, PREPARE guard, MANIFEST_CHECK ACK | SYNTHETIC_BOUNDARY | Driver chỉ release Original sau kiểm fixture; không là PG02 implementation |
| EMPTY kết thúc, 0 chunk | NIFI ports/harness thật; quyết định EMPTY mô phỏng | Không gọi API010/ghi COMPLETE0 thật |
| Backend commit/replay/ACK-loss | NOT_RUN | Bị loại khỏi phạm vi hiện hành |

Pure `NativeLexicalParser`/`LexicalEnvelopeFactory` G3A đã compile tạo fixture trước khi NiFi chạy; không khởi động backend, Maven, MySQL hay một JVM build song song. Giữ khác biệt JSON native/raw với lexical projection; không tuyên bố NiFi tái tạo native values đã không có trong envelope.

## 4. Kết quả dữ liệu và F04

| Fixture canonical | Records | Chunk tạo thật | Sizes | Bàn giao native qua 017 |
|---|---:|---:|---|---|
| S10 journal / tasks | 11 / 9 | 1 / 1 | 11 / 9 | BLOCKED F01, không gộp20 |
| Header-only hợp lệ | 0 | 0 | — | PASS ở biên EMPTY mô phỏng, không split |
| 1 / 19 / 20 | 1 / 19 / 20 | 1 / 1 / 1 | 1 / 19 / 20 | BLOCKED F01 |
| 21 | 21 | 2 | 20+1 | BLOCKED F01 |
| 200 | 200 | 10 | 10×20 | BLOCKED F01 |
| CSV BOM/multiline/quote/Unicode | 1 | 1 | 1 | BLOCKED F01; raw/locator/giá trị giữ |
| JSON native/null/missing | 2 | 1 | 2 | BLOCKED F01; normalization lỗi cũ đã sửa và kiểm lại |

Tổng canonical: **10 journeys, 284 lexical records, 19 nonempty chunks tạo thật**; 1 EMPTY PASS, 9 journeys BLOCKED_CONTRACT_FRAGMENT_INDEX. Những con số này không bao gồm retry, synthetic metadata seeds, regression008 hoặc các fixture F04. Các chunk sai kỳ vọng index được giữ nguyên UUID/hash ở harness error queues; không sửa index để ép thành công.

| F04 | Expected theo strategy / actual | Trạng thái canonical |
|---|---|---|
| 01 equal mtime | Hai tên cùng mtime, file thứ hai được phát hiện trong bounded case; không suy bảo đảm mọi equal/late file | PASS giới hạn producer |
| 02 late dưới watermark | Không được list; producer republish generation mới/fresh mtime được list/fetch | PASS |
| 03 copied-old mtime | Không được list; republish mới khôi phục | PASS |
| 04 `.part`/sai full name/nested | Ba mẫu không được list | PASS |
| 05 atomic rename | Producer gốc Flush(true), cùng directory/no overwrite; đúng một listing/raw hash | PASS |
| 06 restart sau list | Giữ queue UUID `93c99802-f1bc-4f1d-984b-398032f68125`, attrs/state; fetch SHA đúng; poll lặp0 | PASS runtime; giới hạn sampler chung ở F03 |
| 07 restart sau fetch | Lượt đầu RAM chặn; sau cleanup/fresh guards, cùng UUID/hash được khôi phục và xử lý tới RAW boundary,0API mới | PASS; lịch sử BLOCKED giữ nguyên |
| 08 sau PREPARE commit | Cần PG02/backend commit thật | NOT_RUN |
| 09 sau CHUNK commit | Cần PG02/backend commit thật | NOT_RUN |
| 10 duplicate listing | Hai poll lặp0 file mới; không dùng làm SQL idempotency proof | PASS bounded |
| 11 mất nguồn | Fetch not.found, giữ FlowFile lỗi; lỗi driver đọc quá sớm trước penalty5sec đã hiệu chỉnh | PASS |
| 12 không đọc được | Windows sharing lock synthetic; Fetch lỗi thật, retained; không đổi ACL | PASS |
| 13 cùng generation/bytes | Producer REUSED, hash/mtime không đổi, poll0 | PASS producer/listing; receipt replay NOT_RUN |
| 14 cùng generation/khác bytes | Producer FILE_VERSION_CONFLICT, bản đã công bố không đổi; backend HTTP409 chưa gọi | PARTIAL |

F04: **11 PASS / 1 PARTIAL / 0 BLOCKED còn mở / 2 NOT_RUN / 0 assertion FAIL còn mở**. Actual từng poll/state/mtime/queue và failed attempts nằm ở E07/E14; không clear ListFile state, không Tracking Entities/cache mới, không No Tracking mặc định. Source filename/mount có độ chính xác quan sát tới ns; producer chủ động dùng UTC whole-second mtime tăng nghiêm ngặt. Không suy ra độ chính xác chung của mọi filesystem.

201 records, raw2MiB+1 và file0byte: producer từ chối thật 3/3. Raw720207byte có thể tạo lexical CHUNK2160827byte; phép đo fixture xác nhận vượt2MiB, **API admission mới NOT_RUN**, tham chiếu proof G3A riêng. Không cắt/split để ép mẫu này vào success. Ba producer path negatives traversal/junction/symlink PASS, target còn nguyên; đây là producer/filesystem proof, không là negative NiFi listing runtime mới.

## 5. Findings, hiệu chỉnh và quyết định còn thiếu

| ID | Phát hiện / hiệu chỉnh | Trạng thái và tác động |
|---|---|---|
| G3B1-F01 | Installed SplitRecord index0..K−1; P_META P05/S09 đòi seq+1 | **OPEN, HIGH.** Native chunks fail closed. Cần review/hợp đồng hiệu chỉnh riêng; không tự sửa SRS/RTM/P05 hoặc thêm adapter production |
| G3B1-F02 | `trim(null)`/`toUpperCase(null)` thành empty; thử filter có infix `or` bị RecordPath runtime từ chối | **CORRECTED_RUNTIME_VERIFIED.** Bốn target loại trừ nhau theo immutable source: nonempty transform, null/empty copy; 10/10 regression cuối gồm null/empty/blank/Unicode. Giữ hai failed attempts |
| G3B1-F03 | Driver lấy RAM snapshot watcher: một interval8034ms và F04-06 reuse last sample làm pre-start | **CORRECTED_RUNTIME_VERIFIED_ON_RESUME07.** Fresh screen3mẫu có delta10449/10391ms và additional fresh pre-start; sampler-only trước đó10431/10425ms. Không nâng initial history thành full safety PASS |
| Startup/config | Docker exhausted auto address pools; EL Fetch sai; parameter trong EL literal chưa resolve; response prefix empty invalid; thiếu nối relationships | Đã sửa trong namespace/harness: explicit unused internal subnet, literal-safe Fetch path, whole trusted EL parameters, descriptor-canonical properties và đầy đủ failure relationships. Failed attempts giữ lại |

[RecordPath Guide](https://nifi.apache.org/nifi-docs/record-path-guide.html) và [UpdateRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.UpdateRecord/) hỗ trợ lựa chọn target bằng predicate và replacement path không khớp. Quyết định cấu hình cuối dựa trên phép chạy NiFi thực tế, không chỉ tài liệu web.

Không có phê duyệt mới để thay `fragment.index` contract. Không chuyển trạng thái thiết kế/độc lập thành nghiệm thu T006; prerequisite T005 vẫn PARTIAL. Actual effort UNKNOWN; không sửa 82tasks/100edges/164h estimate/100h target.

## 6. Tài nguyên, export và phạm vi bảo toàn

Image cached pin `apache/nifi@sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`, NiFi2.13.0/JRE21.0.13.1+5-LTS, UID1000,120NAR. HTTPS loopback18444 qua TLS relay, CA/hostname verified. Một container mới, internal subnet riêng, heap1GiB/cap2GiB/CPU2/memorySwap=memory. Không pull/build image hoặc thay network cũ.

Physical total16849293312byte; required **6054213223byte** =ceil(max(5.50GiB,20%total+2GiB+512MiB helper/overhead)); không cộng heap lần hai. Reserve stop20%=3369858662.4byte. Minimum sampled Available4444680192byte; peak cgroup2147500032byte, **cao hơn configured2GiB16384byte**, OOM/oom_kill/swap/restart tự động0. Không đo JVM RSS/cache breakdown; không kết luận NFR-009 đạt hoặc không host paging. Host CPU peak sampled46.72% thuộc toàn host, không quy hết cho NiFi.

F04-07 lượt đầu hết screening3phút: Available5800935424byte=5.403GiB, thiếu253277799byte≈241.545MiB so ngưỡng tính cả overhead; NiFi đã dừng. Sau cleanup phép đo mới đạt7043219456byte, nên tiếp tục riêng07 trong phạm vi đã duyệt. Fresh screen7291236352/7314268160/7280537600byte, pre-start riêng7257092096byte, interval≥10giây. Recovery PASS, không gọi API005/010 mới. Không hạ ngưỡng, dừng app khác hay restart Docker/WSL. Thời điểm cleanup cuối ở [verification](VERIFICATION.md).

Export SHA-256 `67fceda615e45d2dce5f618a5185ee0182e5303709de5a5945694890b84f2d73`. Từ download runtime, chỉ lọc diagnostic ports/connections và unset parameter values môi trường/sensitive; production wiring/predicate giữ nguyên. Đã import NiFi-supported multipart upload vào PG trống và so roundtrip type/bundle/props/service refs/relationships/queues. Import STOPPED; missing required parameters phải fail closed, không gọi stub/backend. Không chụp UI; không tạo ảnh canvas giả.

270 file baseline giữ hash; application/backend/frontend/security/migration/producer/spec/RTM/backlog/G3A reports/HTML/ZIP không sửa. Chỉ tạo `dataflow/nifi/**`, hai tài liệu G3B.1 và generated artifacts ignored trong owned runtime/demo producer roots. 69 container protected metadata, AI5, các DB/NiFi cũ chỉ đọc selected metadata; không Env dump, exec, SQL, HTTP8080 hoặc mount dữ liệu protected. Metadata khớp không chứng minh contents DB. Cleanup/final source/link/credential QA được chốt ở verification; trạng thái pending tại các checkpoint cũ không thay trạng thái cuối ở đó.

## 7. Điểm tiếp tục

1. Review F01 và thống nhất hợp đồng index cho đúng installed version bằng nhiệm vụ riêng; chưa tự áp dụng thay đổi baseline.
2. F04-07 đã khôi phục xong; không chạy lại. Giữ captured before/after UUID/hash, fresh-screen và initial RAM-block evidence. Không dùng `--resume-created` cho flow đã có sensitive parameters.
3. F04-08/09, backend409 của14 và whole PG02/ACK/retry cần scope/authorization tương ứng; chưa triển khai T007–008.

Giữ container/5named volumes/4repositories/state/raw/failed queues/export/import/evidence. Credentials synthetic được backup DPAPI CurrentUser trong run riêng cho encrypted-flow recovery; không có bearer token hoặc host plaintext file. Stub/relay/session/helper dừng cùng phiên; không thay credential thật hay chứng chỉ hệ thống.

**Dừng ở G3B.1. Không tuyên bố READY cho full Gate A hoặc tự sang G3B.2/G4/G6/G9.**

## 8. Chốt sau cleanup

NiFi dừng11:58:33.577795+07:00, exit0/OOMfalse/automaticRestart0; supervisor/helper không còn sống, listener probe đã đóng. Metadata69containers và listener8080 khớp trước/sau trong phạm vi quan sát. RAM sau dừng6226186240byte lúc12:04:12+07:00. Không có app/DB/AI source hay runtime changes ngoài probe được duyệt.

QA cuối:270baselinefiles không drift;41owned deliverable files; UTF-8/relative links/IDs/27MJS/6PowerShell/roundtrip graph đạt; credential scan scoped0findings. [Sổ ca canonical](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/canonical-case-ledger.json): **69ca,56PASS/9BLOCKED/1PARTIAL/3NOT_RUN/0FAIL còn mở**; không cộng retry hoặc historical tests. Chi tiết và giới hạn ở [verification](VERIFICATION.md#g3b1-final-cleanup).

<a id="g3b1-fix01"></a>

## 9. G3B.1-FIX01 — checkpoint mới, 28/12/2026 (+07:00)

**Phần runtime index, hồi quy, roundtrip và cleanup đã đạt.** Kết luận đóng gói cuối ở mục 10 sau QA tài liệu. Các phần 1–8 phía trên giữ nguyên lịch sử G3B.1, kể cả nhận định F01 OPEN/chưa được duyệt; không dùng các nhận định lịch sử làm checkpoint mới.

### 9.1. Quyết định và nguyên nhân

**G3B1-FIX01-DEC-001 — USER_CONFIRMED.** Người dùng duyệt ngày 28/12/2026: với SplitRecord trên pinned NiFi2.13.0, giữ native `fragment.index` từ 0 và so bằng `df.chunk.seq` do 010 đọc độc lập từ payload manifest/backend. Chỉ bỏ `:plus(1)` trong đúng phép so index ở P_META và exact NOT. Đây là G3B1-F01 index, khác F01 ACK byte boundary của G0.4C. Không đổi ACK/retry/receipt hoặc chấp nhận cả hai quy ước.

Run mới `g3b1-fix01-20261228T053123222Z-76150387`, project `utb-dataflow-g3b1-fix01-20261228t053123222z-76150387`; image digest `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`, NiFi2.13.0. Namespace, state, raw, fixtures, volume và credential mới; không mở DPAPI hoặc khởi động NiFi cũ.

Control 21 records thu trực tiếp sau 009 trước 010/harness attrs: `(index,seq,count)=(0,0,20),(1,1,1)`, fragment.count2, cùng fragment.identifier, UUID/bodyhash riêng. Guard cũ từ chối cả hai, 0 input015. Hai error FlowFile giữ riêng; control không cộng vào hậu sửa. Sau control mới sửa equality. Khi nâng NiFi/NAR/bundle phải chạy lại native control; không suy rộng mô tả Apache cho phiên bản khác.

| Nơi định nghĩa/kiểm tra | Thay đổi / kết quả |
|---|---|
| Generator và live 017 | Chỉ equality index; hai dynamic properties là P_META và phủ định chính xác |
| P05, S09, S14 DF-TC-073 steps/expected | Sửa active formula; giữ và gắn nhãn trích dẫn one-up lịch sử |
| P01/P03/P09/P10/P11/S07/S10/S15 | Đã tra; không có active old equality cần sửa, giữ hash |
| Metadata/boundary/index fixture + oracle độc lập | Nền index0; lỗi âm có cause, missing cả hai vẫn reject |
| README và candidate export | Quy ước theo installed version; import STOPPED, không thêm processor |

Giữ nguyên 009/010/015, body/key/ordinal và các phép cộng khác. UUID/binding/expected/current config, safeNat trước cast, N1..200, KceilN/20, seq0..K−1, fragment.countK, record.countmin20 giữ nguyên. Membership key và audit ordinal đầy đủ ở backend vẫn chưa được chứng minh bằng FIX01.

### 9.2. Chín hành trình native sau sửa

| Luồng | Records | Chunks expected/actual | Kích thước | Index = seq | Kết quả |
|---|---:|---:|---|---|---|
| Journal S10 | 11 | 1/1 | 11 | 0 | PASS |
| Tasks S10 | 9 | 1/1 | 9 | 0 | PASS |
| Biên 1 | 1 | 1/1 | 1 | 0 | PASS |
| Biên 19 | 19 | 1/1 | 19 | 0 | PASS |
| Biên 20 | 20 | 1/1 | 20 | 0 | PASS |
| Biên 21 | 21 | 2/2 | 20+1 | 0,1 | PASS |
| Biên 200 | 200 | 10/10 | 10×20 | 0..9 | PASS |
| CSV BOM/multiline/quote/Unicode | 1 | 1/1 | 1 | 0 | PASS |
| JSON native/null/missing | 2 | 1/1 | 2 | 0 | PASS |

**9/9 hành trình, 284 records, 19/19 child UUID riêng.** Tất cả qua VALID_METADATA→015 đúng một lần→CHUNK_REQUEST. Hash trước 010/sau 010/sau 017/sau 015 bằng nhau; body, key, binding, correlation và source metadata giữ. Không native child hợp lệ vào ERROR; ordinal1..N đủ/không trùng theo run. Kiểm theo business chunkSeq, không suy thứ tự từ queue. 19 provenance queries xác nhận mỗi UUID có một event015. EMPTY riêng PASS: 0 child/0 splitter invocation, quyết định do guard mô phỏng. **0 HTTP CHUNK.**

### 9.3. Hồi quy và cách đếm

| Bộ | PASS | Ý nghĩa |
|---|---:|---|
| M23 metadata/015 | 23/23 | 3 accept/20 reject; M01 nền0; M02 valid seq1/index1; M23 chỉ UUID format |
| X5 boundary | 5/5 | Missing/null/non-scalar010, missingheader016, stale004 |
| N10 normalization | 10/10 | 9 canonical nonempty + vector null/empty/blank/Unicode; giữ final008 |
| I10 index bổ sung | 10/10 | 1 accept/9 reject; valid9,9 và các cặp lệch/missing/empty/negative/non-numeric |

Valid `(0,0),(1,1)` tái dùng M01/M02; wrong record.count/fragment.count tái dùng M17/M18. `(9,10)` và index=K cùng I05, đếm một. `(0,1),(1,2)` vẫn trong range nhưng oracle chỉ có lỗi INDEX_EQUALITY; `(1,0)` cũng bị chặn. Missing cả hai không được defaults làm hợp lệ. Mỗi negative giữ UUID/bodyhash ở error queue, 0 input015/CHUNK_REQUEST.

**58 case hậu sửa = J10 + M23 + X5 + N10 + I10**, không cộng control, retry, failed attempts, 19 chunks, 284 records hoặc queries thành test mới; không cộng vào 69 case lịch sử. [Mapping 38 ca hồi quy cũ/mới](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/regression-case-mapping.json). M/X/N/I là component seeds trên NiFi thật, không thay 19 native child.

### 9.4. Export và ranh giới

Candidate từ live download đã lọc diagnostic ports/connections, unset environment/sensitive values, supported multipart import vào PG mới `bb33d344-01a2-1000-493a-0147c5b8b6d3`: **12 STOPPED/9 types/3 services/3 input/6 output/23 links**. Roundtrip kiểm endpoint UUID→name, graph, bundle, service refs, EL hai nhánh, relationship và queue. Baseline semantic difference chỉ equality017 và scoped comments; không chạy hai ListFile trên cùng inbox. Required parameters unset nên imported flow chưa runnable; không nâng import thành full flow PASS.

Candidate SHA-256 `b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9`; prior core `67fceda615e45d2dce5f618a5185ee0182e5303709de5a5945694890b84f2d73`. Candidate chỉ phát hành sau runtime/import/safety và QA cuối; snapshot trước sửa giữ riêng.

**NIFI_RUNTIME_VERIFIED:** native chain/queues/hash/route/provenance và component regressions. **SYNTHETIC_BOUNDARY:** pure fixture projection/atomic staging/API009/PREPARE/MANIFEST/EMPTY; không producer acceptance/backend. **STATIC_ONLY:** source/spec/syntax/links/diff/secret checks. **NOT_RUN:** backend commit/receipt/409, CHUNK expansion, PG02/ACK/retry/retention/load/browser và full Gate A/B–E.

### 9.5. Tài nguyên, an toàn và điểm dừng

Fresh GlobalMemoryStatusEx/QPC: ba mẫu 7.229.972.480/7.231.369.216/7.272.026.112 byte; UTC gaps10.400/10.381 ms, QPC gaps10.399,0683/10.386,0023 ms; mẫu thứ tư độc lập 7.254.253.568 byte ngay trước start. Tất cả vượt required6.054.213.223 byte; total16.849.293.312, helper512MiB. RAM VM kiểm riêng, không cộng host; heap1GiB nằm trong cap2GiB/CPU2/internal network/TLS verify. Sampler preflight riêng không tính runtime test.

Minimum sampled Available **4.574.666.752 byte ≈4,260 GiB**, trên reserve20%=3.369.858.662,4 byte. 555 host samples/108 resource samples; cgroup peak2.147.504.128 byte, cao hơn cap20KiB theo bộ đếm kernel; memory.max counter6967 và CPU throttling ghi nhận, cần lưu ý hardening. OOM/oom_kill/swap/restart tự động0. Host CPU peak sampled47,66%; không quy hết cho NiFi. VM Available thấp nhất5.654.454.272 byte; 18 VM CPU/load/disk snapshots, không benchmark. C/D/Docker disk đều trên10GiB. Không có JVM RSS/cache breakdown hoặc NFR-009/full-stack PASS.

Owned NiFi `72a171c219de8341dcd57f4c7bfad155dc8d3d8ed83becfb7d7a002b3a1d4393` dừng **12:55:41.175274+07:00**, exit0/OOMfalse/restart0. Supervisor/helper không còn; private listener đóng. RAM sau dừng6.064.308.224 byte lúc12:56:32+07:00. Giữ một stopped container, internal network mới, năm named volumes, bốn repository/state binds, raw/fixtures/error queues. Synthetic tmpfs credentials mất khi stop; không DPAPI mới, không reset key hoặc tự restart encrypted retained flow.

70 protected containers (AI5 và các DB/NiFi cũ) cùng listener8080 khớp selected metadata trước/sau; không đọc Env/log/content protected, không HTTP/TCP8080. Metadata không chứng minh DB contents. Không AI/app/producer/Compose/migration/API/schema/RTM/backlog/HTML/ZIP writes, SQL/JDBC, Git mutation, external business API hoặc deployment. Scope exact/hash/prefix/secret QA cuối ở [verification](VERIFICATION.md#g3b1-fix01).

T005 **PARTIAL** do thiếu backend commit/409; phần kỹ thuật T006 index đã chứng minh riêng. Toàn T006/G3B.1 **PARTIAL** theo P09 dependency. Gate0 PARTIAL, full Gate A/B–E NOT_RUN. F04-08/09/14 giữ owner và NOT_RUN trong FIX01; không chạy lại F04/restart. Actual effort UNKNOWN; 82 tasks/100 edges/164h estimate/100h target giữ nguyên. Dừng ở FIX01, không T007–010/G3B.2/G4/G6/G9/P1/PRE01.

## 10. Chốt G3B.1-FIX01

**G3B.1-FIX01 PASS — G3B1-F01 CLOSED.** Candidate được đưa vào [core-flow.json](../../../nifi/core-flow.json) lúc **13:01:41.817+07:00**, sau runtime/control/hồi quy, supported STOPPED import/roundtrip, scoped credential scan và cleanup/safety. Hash bàn giao `b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9`; snapshot cũ giữ nguyên. [Publication proof](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/core-publication.json), [final QA và danh sách thay đổi](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-final-qa.json).

Đã đối chiếu 311 tệp kế thừa và giữ nguyên prefix hai báo cáo lịch sử. Kiểm 39 MJS/6 PowerShell, UTF-8, liên kết/anchor, diff/cached-diff và phạm vi thay đổi. Sửa core/README, harness liên quan, P05/S09/S14 và nối hai báo cáo; không thay app, producer, migration, shared Compose, P09/RTM/effort, HTML/ZIP hoặc dữ liệu cũ. Cụ thể từng path/hash trong final QA; lỗi attempt lịch sử không bị xoá hoặc tính thành test PASS.

Kết luận chỉ đóng lỗi index và phần kỹ thuật PG-01 được kiểm. **T005 PARTIAL; technical T006 PASS trong phạm vi FIX01; whole T006/G3B.1 PARTIAL; Gate0 PARTIAL; full Gate A/B–E NOT_RUN.** Không tự triển khai T007–010/G3B.2 hoặc phase kế tiếp. Tất cả runtime/helper mới đã dừng, dữ liệu review giữ lại.
