# G3B.2A — PG-02 ACK guard và bounded retry

**PASS_SCOPED_TECHNICAL_G3B2A.** Ngày28/12/2026 (+07:00). [Checkpoint](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/checkpoint.json), [Verification](VERIFICATION.md). Runtime synthetic, supported STOPPED import, cleanup và static QA đã đạt. Đây không phải full task hoặc Gate A PASS.

## 1. Quyền thực hiện và baseline

Người dùng duyệt G3B.2A, cho phép xây PG-02 độc lập để giải quyết dependency kỹ thuật T005/T006/T007/T008. Không đổi owner/dependency nghiệm thu hoặc baseline. G3B.2B backend/MySQL thật, G3B.2C nghiệm thu và NiFi Dashboard cho người dùng chưa thực hiện.

Worktree `utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. 323 inherited hashes khớp FIX01 trước sửa. AGENTS hash `84fd780330abb669234b508fd96e2e129c5786350cf9eac116bec62f719d344d`. Đối chiếu G0.4C/P01/P03/P05/P09–P11/S06–S10/S13–S15 tại boundary liên quan.

Giữ nguyên từng byte [PG-01 core-flow.json](../../../nifi/core-flow.json), SHA-256 `b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9`, gồm quy tắc `fragment.index == chunkSeq`. Không chạy PG-01 hoặc đọc secret/DPAPI/state cũ trong namespace mới. PG-02 xuất riêng sau kiểm chứng.

## 2. Triển khai

| Processor | Cấu hình/trách nhiệm |
|---|---|
| 007 InvokeHTTP | MANIFEST_CHECK; Original + receipt attribute, capture4097 |
| 011 InvokeHTTP | CHUNK; cùng body/key, capture4097 |
| 012 UpdateAttribute | Media/encoding/ASCII/length/flat typed shape; mỗi expression đọc input trực tiếp |
| 013 RouteOnAttribute | 12 predicates SEND/RETURN/RETRY; binding/current attempt; EMPTY/NONEMPTY/CHUNK/RAW |
| 014 RetryFlowFile | Maximum Retries2, nonnumerical failure, Reuse Mode `fail`, penalty5sec; exhausted marker và attempts.used=3 trên nhánh kết thúc |
| 018 UpdateAttribute | Clear stale ACK/HTTP/header state, chép dispatch counter, giữ budget/key/body/expected/chunk |

007/011 có URL cố định qua parameter, service Authorization sensitive, TLS xác minh CA/hostname, Accept-Encoding identity, không redirect/cookie forwarding. ACK phải ASCII theo profile, application/json UTF-8, content coding identity/absent và không quá4096 bytes. Flat6/12 fields, không unknown/duplicate/nested/null/quoted number; so UUID/count/key/seq/state với expected độc lập.

5 contract inputs: RAW_REQUEST/MANIFEST_REQUEST/CHUNK_REQUEST/RAW_RESPONSE/TRANSIENT. 6 outputs: RAW_SEND/PREPARE_OK/VALIDATED_MANIFEST/EMPTY_ACK/CHUNK_ACK/ERROR. EMPTY_ACK/CHUNK_ACK là terminal transport boundaries để capture, không phải business states mới. Diagnostic ports/collectors không xuất; một TLS Controller Service riêng của PG-02.

Failure/Retry→014; No Retry→ERROR. 3xx/4xx, đặc biệt409/429, terminal. Unexpected2xx/ACK hỏng đi bounded retry:014→013 retry-ready→018 clear→013 send; không trở lại unit initializer. Tổng số lần gửi đo bằng stub observations độc lập, không chỉ suy từ counter.

## 3. Kiểm chứng và giới hạn

94 HTTP cases đã chạy PASS: hai mode,4096/4097/prefix/malformed/encoding/media/schema/binding/status/network/timeout/recovery. 152 component vectors PASS, gồm131 ACK +21 routing/retry; cả152 có input attribute equality trên NiFi thật sau revalidation. Oracle JSON độc lập kiểm131 ACK, không giả đánh giá production EL. Kết quả từng case trong Verification. Offline không là runtime PASS.

Mỗi HTTP case bắt đầu khi cả sáu processor VALID/STOPPED; capture Original, clear018 và input queue trước007/011. Sau đó cả sáu production processors chạy tự động; driver không giả retry bằng vòng lặp HTTP. Capture terminal UUID/hash/binding và wire count/timing. Error giữ queue riêng3FF/128KB; positive transport chỉ consume sau capture.

Fixtures PG-02 là opaque synthetic request bodies kiểm ACK/transport, không chứng minh manifest/native parser/business validity. Component seed không thay HTTP response proof. RAW wire/receipts/effect/audit/DB/restart sau commit và F04-08/09/14 thuộc2B/2C, giữ owner T005; không nâng toàn root/gate.

## 4. Cách ly và tài nguyên

Run `g3b2a-20261228T061319860Z-a14fe4d4`, project riêng, internal subnet10.254.240.32/28 đã kiểm IPAM/routes. Cached NiFi2.13.0 digest `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`, heap1GiB trong cap2GiB/CPU2, memory-swap=memory. VM RAM kiểm riêng; reserve Windows20%, diskfree>=10GiB.

Ba GlobalMemoryStatusEx/QPC samples mới cách>=10.000ms và một mẫu thứ tư riêng trước start. Helper budget tối thiểu512MiB, tăng theo Working Set supervisor/descendants cộng256MiB dự phòng. Theo dõi CPU/VM/disk/queue/cgroup/OOM/swap/restart và protected metadata. Số đo/chốt cleanup cuối ở Verification.

Lần đầu helper lỗi OrderedDictionary trước start; container mới vẫn `created`, chưa có flow hoặc secret initialization. Sửa PSCustomObject, đối chiếu certified never-started ID/labels/image/mount/network/caps rồi mới dùng resume-created cho đúng container mới. Không dùng cơ chế này với tài nguyên cũ có dữ liệu; prior runtime giữ riêng.

## 5. Điểm dừng

T005/T006 vẫn PARTIAL; T007/T008 đạt technical scope2A, toàn task vẫn PARTIAL chờ2B/2C. Gate0 PARTIAL/full Gate A/B–E NOT_RUN. Không thay P09/P11 owner/dependency/effort hoặc deadline. Không G3B.2B/2C/G3B.3/G4/G6/G9/P1/PRE01, commit/push/merge/deploy.

## 6. Các phát hiện và hiệu chỉnh trong phạm vi

**Native exhausted counter.** NiFi2.13.0 xóa retry attribute và owner UUID khi `retries_exceeded`. Thử ghi lại cùng attribute bằng dynamic property không thắng native cleanup; attempt023 FAIL được giữ. Cấu hình cuối dùng `df.http.exhausted=true`, `df.http.attempts.used=3`, `df.error.code=RETRY_EXHAUSTED` trên nhánh kết thúc. Mọi SEND/RETURN/RETRY_READY của013 yêu cầu chưa exhausted;018 giữ marker. Control024 xác minh cùng Original/hash,0 HTTP mới, counter bị native xóa đúng thực tế, marker còn. Hai prefix units mới và bốn fresh-unit isolation cases kiểm lại ngân sách bằng wire observations. Không khai counter sau exhaustion là3 khi native đã xóa nó.

**Exact component seed.** GenerateFlowFile trim whitespace ở dynamic property làm mất VT cuối receipt; một negative case ban đầu đi nhầm positive boundary. Guard production không đổi. Harness chuyển attribute qua literal-base64Decode và assert equality từng giá trị ngay tại input queue; chạy lại cả các component trước sửa, giữ expected nguyên vẹn. Unexpected terminal được giữ queue trước assertion; failed VT lịch sử từng được positive collector tiêu thụ trước assertion, chỉ còn captures/provenance của chính fixture synthetic đó. Không khôi phục giả hoặc giấu failed attempt.

**Fixture generations.** Giữ nguyên các observations/failed attempts cũ;025 đổi ba primary fixtures sang UUID/body hash mới và tạo hai bridge keys riêng sau khi90 base cases đạt. Chỉ restart stub thuộc phiên để nạp fixture, không restart NiFi. Canonical HTTP chọn `name + current bodyHash + PASS`; các wire calls setup/retired generation vẫn có trong tổng vật lý, không cộng thành test mới hoặc nới budget. Bộ kiểm tra cuối từ chối publish nếu bất kỳ logical unit đã quan sát nào vượt3 requests, kể cả lịch sử. Đây không phải bằng chứng cho global distributed limit, duplicate FlowFiles đồng thời hoặc exactly-once business effect.

## 7. Traceability và giới hạn nghiệm thu

| Task / owner / prerequisite theo P09 | Phần kỹ thuật G3B.2A | Phần chưa nghiệm thu toàn task |
|---|---|---|
| DF-G3-T005 / NI / T004 | Không sửa PG-01 | Backend commit/409/F04 integration, owner giữ nguyên |
| DF-G3-T006 / NI / T005 | Không sửa normalization/splitting hoặc fragment.index | Dependency/full integration chưa đủ; giữ PARTIAL |
| DF-G3-T007 / NI / T006 | 007/011/012/013 ACK byte/media/schema/binding/current-attempt | Full API/SQL/audit acceptance qua2B/2C |
| DF-G3-T008 / NI / T007 | 014/018, ports, same Original, max3/no409429retry | Chưa chạy cả18instances/10types/2PG với backend thật; full GateA core chưa chốt |

DF-FR-025/026/028, DF-NFR-002/003/008 và các DF-TC-018–026/029/031–033/067/069/070/076 chỉ nhận bằng chứng theo lát kỹ thuật đã chạy; không chuyển toàn bộ test roots này sang PASS. 246 vectors trong harness không phải246 test roots của baseline. T009/T010 restart/back-pressure/retention/full matrix chưa mở. Synthetic authorization chỉ chứng minh wire dùng đúng key của stub, không chứng minh current UTBridora authority hoặc grant nghiệp vụ.

## 8. Bàn giao và điều kiện bước sau

Đọc [Verification](VERIFICATION.md) để đối chiếu case ledger, provenance, import và cleanup. Artifact PG-02 phải giữ STOPPED và unset cả bốn parameter; kiểm graph/EL/bundle/controller service/queue qua supported upload trước khi công bố. Các ignored runtime artifacts cần chuyển riêng nếu review trên máy khác; source harness và JSON bàn giao không chứa credential.

G3B.2B cần phê duyệt riêng, fresh RAM budget cho cả NiFi/backend/MySQL, xác minh instance/schema/account/grants theo evidence hiện hành và fixtures mới. Giữ nguyên dữ liệu cũ, AUTH-D/ARCH-B2 và immutable binding/receipt policies. G3B.2C mới tổng hợp điều kiện full T005–T008; không dùng kết quả transport synthetic để thay SQL commit/idempotency/replay evidence. Phiên này dừng sau2A.

## 9. Kết quả runtime cuối

| Hạng mục | Kết quả / evidence |
|---|---|
| Production PG-02 |6processors /4types /1TLS service /5inputs /6outputs /25connections;007/011/012/013/014/018 runtime VALID trước admission |
| Canonical cases |94 HTTP +152 component =246 PASS; một native exhausted-marker control riêng, không cộng retries/revalidation/setup |
| Wire observations |209 tổng vật lý =198 primary current-generation +2bridges +9setup/retired-generation;99logical units quan sát, tối đa3requests/unit |
| HTTP409/429 |8variant paths, mỗi path1request; không auto retry hoặc redirect |
| Original/provenance |94unique Original UUID truy provenance/lineage; input hash =terminal hash; không gọi đây là record-level SQL lineage |
| Error retention |211canonical errors/control vẫn đúng queue/UUID/hash khi kiểm cuối; error lịch sử khác cũng không xóa |
| Export/import | Supported upload, cả6processor và11ports STOPPED;4non-HTTP VALID,2HTTP INVALID đúng vì URL trống/TLS disabled. Không có lỗi validation khác |
| Import semantics |Graph/EL/bundles/service refs/relationships/queue/timers không lệch; cả4parameter unset; không URL stub/diagnostic/sensitive default |

Artifact [pg02-flow.json](../../../nifi/pg02-flow.json), SHA-256 `95530b536aa5bb048f6feb9406ed90b819aed9e4b3cdfae0b4085d78072c5855`. PG-01 hash vẫn như mục1. Candidate chỉ publish sau runtime/export/safety và owned stop; không thay core-flow.

Screen trước start:7.151.796.224 /7.200.444.416 /7.216.287.744 byte, QPC gaps10.397,4547 /10.404,0968ms; mẫu riêng thứ tư7.190.331.392 byte. Ngưỡng initial6.054.213.223 byte. Helper budget tăng theo Working Set thực đo tới757.071.872 byte tại final runtime proof; bốn mẫu ban đầu đều vượt ngưỡng tính lại6.274.414.183 byte. Đây là kiểm hồi tố bổ sung, không sửa lịch sử initial screen.

Available thấp nhất đã lấy mẫu4.444.737.536 byte =4,1394844055GiB, trên reserve20% =3.369.858.662,4 byte. Cgroup peak2.147.500.032 byte, memory.events.max6757: có chạm giới hạn/reclaim trong cap2GiB. OOM/swap quan sát0; không suy thành máy đủ cho backend/MySQL đồng thời hoặc không có host paging/spike giữa các mẫu. Trạng thái cleanup/protected metadata và QA cuối tại Verification.

## 10. Đóng phiên và kiểm tra an toàn

NiFi thuộc đúng project/ID mới dừng lúc07:54:55UTC, supervisor hoàn tất07:54:56UTC; exit0, OOMfalse, restart0. Relay/stub/helper thuộc phiên đã kết thúc; passive port18444 không còn LISTENING. Giữ nguyên container/network/volumes/state/fixtures/error queues/evidence, không prune hoặc xóa tài nguyên. Post-stop Available6.228.250.624 byte =5,8005104065GiB;2638host samples trong runtime, minimum/helper maximum không đổi so mục9.

71protected container metadata trước/sau khớp, gồm5container AI; listener8080 giữ trạng thái trước phiên. Không HTTP8080, không đọc AI worktree/source/env/log/credential/database. Không suy metadata equality thành DB-content equality; không truy vấn DB cũ để chứng minh điều không thuộc quyền lần này.

Final source manifest trong [QA](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-final-qa.json):26changed files =2inherited modifications (`runtime.mjs`, README) +24new files (21harness, flowJSON,2reports).321/323inherited files còn nguyên, reference docs/G0.4C/specifications/PG-01/old reports không drift. Git root/branch/HEAD/status giữ, không mất236inherited status entries; không staged changes do task. `git diff --check`/cached diff check, strict UTF8, relative links,58MJS syntax/7PowerShell AST và Python AST đều PASS. Live secret scan không phát hiện giá trị credential mới trong phạm vi exported evidence/source; private runtime repositories/config/log volumes không được decrypt/scan.

Application/backend/frontend/migration changes0; protected DB/runtime mutations0; Git commit/push/merge/reset/checkout0; deployment0; external business API/provider calls0. Runtime Docker changes chỉ thuộc NiFi G3B.2A mới được duyệt. Dashboard hoãn. **READY_FOR_G3B2A_REVIEW; G3B2B_NOT_STARTED.**
