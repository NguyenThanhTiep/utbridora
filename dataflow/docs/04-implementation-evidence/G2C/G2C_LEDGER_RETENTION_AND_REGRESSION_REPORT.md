# G2C · Scoped ledger read, orphan cleanup và regression

## Phạm vi và checkpoint · 25/12/2026

**G2C PASS trong phạm vi DF-G2-T006–008, với giới hạn kiểm chứng được ghi nhận.** Kết quả chốt: native MySQL 1 migration method +6 fence cases PASS; DataFlow MySQL10 cases PASS; root regression41 PASS; backend76 tests với75PASS/1SKIP. Các lượt FAIL trước khi sửa được giữ trong [verification](VERIFICATION.md).

Tiếp tục sau G2B PASS, thực hiện DF-G2-T006–008 theo registry G0.4C. Worktree `utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Không sửa baseline/decision, không bắt đầu G3. Actual effort UNKNOWN.

**Quyết định USER_CONFIRMED:** chỉ dọn thật orphan ≥7 ngày, phải có khóa/lease và kiểm tra reference; giữ mọi raw còn cần replay. Hai dấu thời gian creation và modification đều phải qua grace period.

| Task | Trạng thái hiện hành |
|---|---|
| DF-G2-T006 | PASS trong phạm vi internal adapter và prerequisite probe: 19 unit cases, 6 ca fence/receipt thực trên MySQL. Full Gate B/native report binding chưa chạy. |
| DF-G2-T007 | PASS trong phạm vi explicit orphan cleanup: unit17 có16PASS/1SKIP; 9 cleanup/lock/reference/audit subcases trong suite MySQL10 PASS. Chỉ orphan ≥7 ngày, metadata FOR SHARE + OS lease; SERVICE audit hợp schema. |
| DF-G2-T008 | PASS migration/authorization prerequisite regression: root41 và backend76/1SKIP, Flyway validate/no-op, populated-schema guard và scoped reads trên MySQL thật. Không nâng thành API/browser/full Gate B PASS. |

[Bằng chứng chi tiết](VERIFICATION.md), [registry nhiệm vụ](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [cách ly runtime](../../../runtime/isolation-plan.md).

## T006 · Ledger read có fence

Adapter mới nằm trong `vn.utbridora.auth.operations` để dùng đúng `OperationLedger.Command.scope()` và canonical payload hash hiện có. Không sửa OperationLedger, OperationFailure, native migration hoặc root POM; không tạo ledger thứ hai.

Luồng: trusted CurrentAuthority → binding server-side → kiểm InnoDB/writable primary/RR/exact unique index → locking read theo actor/operation/idempotency key → reauthorize → canonical target proof → kết quả. Transaction REQUIRES_NEW, REPEATABLE_READ, timeout 10 giây; session lock wait 5 giây và được khôi phục. Không INSERT/UPDATE/reserve từ adapter.

| Điều kiện | Kết quả |
|---|---|
| Ledger vắng, canonical proof NO_EFFECT phù hợp, command window còn hiệu lực | NOT_COMMITTED tại thời điểm đã fence; writer sau đó vẫn phải reauthorize và dùng same key |
| DONE, hash/effect/binding phù hợp và canonical effect được chứng minh | COMMITTED; chỉ trả cached body hợp lệ, còn TTL |
| Response cache đã hết hạn/bị purge nhưng canonical effect còn | Chỉ historical effect proof; không dựng lại receipt hoặc trả body hết hạn |
| Lock timeout/deadlock, thiếu proof, conflict, sai index/isolation/engine/primary hoặc hết window | UNVERIFIED |
| Không có current authority hoặc bị revoke sau lock | Từ chối; không tiết lộ receipt/effect |

Trusted ports là bắt buộc khi tạo adapter. Không bean tự đăng ký, không endpoint, không fallback authority. Request chỉ có case/week/command; không tin actor/tenant từ client header. CanonicalTarget trong probe dùng bảng effect synthetic `df_g2c_probe_effects` trên native demo DB, chưa nối WeeklyReport/projection thật. Vì vậy đây là Gate B prerequisite, không phải full recovery/G6 proof.

Runtime đã quan sát lock thật bằng `performance_schema.data_lock_waits`: in-flight writer commit → COMMITTED, rollback → fenced NOT_COMMITTED, lock timeout → UNVERIFIED dù writer về sau commit, và missing-key reader chặn writer sau đó mà không tạo reservation. Mỗi same-key writer chỉ tạo một test effect trong ca tương ứng.

## T007 · Hợp đồng lưu raw và cleanup

| Thành phần | Trách nhiệm |
|---|---|
| ManagedRawFiles | Chỉ managed root có owner marker đúng UUID; canonical UUID path; từ chối symlink/junction/path không canonical; kiểm file thường ≤2 MiB, creation/mtime/size/hash; OS file lease; atomic quarantine/restore và purge |
| OrphanCleanupService | Khóa metadata trước lease; giữ raw referenced/in-flight; grace ≥7 ngày; audit trước commit; purge chỉ sau commit ACK và vẫn giữ lease; fail-closed/khôi phục khi audit hoặc commit không rõ |
| JdbcRawCleanupMetadata | FOR SHARE khóa ROOT rồi run có thứ tự; kiểm reference source_record/receipt/manifest/snapshot và pending command; chỉ đọc metadata và append SERVICE audit |

Managed layout là `<scope UUID>/<blob UUID>.blob`; lease/quarantine ở hai thư mục riêng trong cùng owned root. Không nhận đường dẫn tự do của người dùng, không scan/xóa inbox hoặc kho raw kế thừa. Chưa có scheduler, bean, endpoint hoặc tự chạy khi bootstrap.

Raw còn reference được giữ vô thời hạn trong phạm vi này; không purge receipt/idempotency key/history. Chưa chuyển referenced raw sang trạng thái EXPIRED. Nếu bổ sung policy hết hạn ở phase sau phải có thiết kế và evidence riêng. Outcome QUARANTINED/RESTORED/FAILED thể hiện việc chưa chắc chắn, không gán AVAILABLE giả cho nội dung đã mất.

**Producer contract cho G3:** publisher phải dùng cùng ROOT/run lock order và cùng OS lease từ lúc publish bytes đến khi metadata reference commit. Lease giữ xuyên commit/purge để tránh reference mới trỏ vào file đang bị dọn. Chưa có ingestion publisher G3 để chứng minh tích hợp end-to-end; không tuyên bố an toàn với process cố tình bỏ qua protocol hoặc đồng hồ host sai.

Runtime fixtures dùng đồng hồ tiêm vào đặt sau creation/mtime 8 ngày; deletion diễn ra thật trên file synthetic mới trong target. Không mô tả thành thực nghiệm lưu dữ liệu thật 8 ngày.

Runtime đã chứng minh read fence chặn publisher FOR UPDATE NOWAIT với lỗi3572; sau commit publisher khóa được. Không mở quyền UPDATE metadata cho cleanup. Lỗi INSERT audit1142 thật sau quarantine làm restore bytes, không purge. Orphan được xóa chỉ sau audit commit; retry không thêm effect. Audit RAW_ORPHAN_QUARANTINED ghi nhận stage đã commit, không phải sự kiện xác nhận physical purge. Commit-ACK uncertainty và recovery quarantine được kiểm ở unit với filesystem thật, chưa fault-inject mất ACK SQL thực tế.

Sweep nhận tối đa100 candidate mỗi lượt, chưa có daemon/cursor vận hành toàn kho. Chưa kiểm integrated publisher/cleanup race hoặc host crash qua G3/G9; đây không phải nghiệm thu full retention service đang chạy trong sản phẩm.

## Source và giới hạn kiểm chứng

Tạo8 file Java (4 main +4 test) và2 tài liệu G2C. File kế thừa duy nhất cập nhật là `isolation-plan.md` để bổ sung inventory runtime. Các script/log/credential synthetic được bảo vệ nằm trong vùng target ignored, không phải source ứng dụng. Root POM, OperationLedger, native SQL/Java migrations, DataFlow V1–V3, G2A, frontend, producer, spec/plan/ZIP/HTML giữ nguyên hash.

CurrentServiceGrants vẫn fail-closed như G2A. Binding credential_ref ↔ clientId/credentialId và revocation provider chưa được chốt/nối runtime. Không dùng sự tồn tại của adapter này làm bằng chứng hệ thống đã có endpoint/API authorization đầy đủ.

## Runtime và an toàn

Probe native thành công: `2026-12-25T11-43-39-529Z-d8055c`, container `bee17e37528896412aa42bd83e2fd0c073dd3fd93e18648200c85d41378cf2e1`, schema `utbridora_df_demo`, server UUID `7b58ec89-0058-11f2-96c2-424206807414`, loopback 13309. MySQL 8.4.10 từ image cache đã pin; cap 1 GiB, CPU 1, internal network, TLS JDBC end-to-end qua owned byte relay. Có 74 native migrations = 71 SQL + 3 Java qua V75; không sửa migration.

Giữ ba native probe containers/networks/volumes đã dừng để review, không reset/drop/clean/repair. Probe retention tái sử dụng đúng MySQL DataFlow G2B, schema qua V3 và UUID giữ nguyên; không chạy đồng thời với native/NiFi. Không truy cập AI worktree/DB/env, không HTTP 8080, không Docker/WSL restart, không prune/Git mutation/deploy.

Nhận định tạm ban đầu “SQL resource cũ” đã được sửa: ba mục chênh là Java migrations hợp lệ, source/output inventory không drift. Hai native probe không thành công trước lượt cuối được giữ log; một JVM Maven thuộc đúng task đã bị dừng có kiểm PID sau khi phát hiện sai migration selection. Không dừng process khác.

Lượt retention chốt `2026-12-25T12-11-39-075Z-200ac3` reuse G2B container/UUID, không tạo DataFlow DB thứ hai, không thay V1–V3 hoặc grants df_app. 10/10 runtime PASS; Maven verify offline exit0 với76tests/1skip. Probe stop19:17:05 (+07), exit0/OOMfalse/restart0; RAM host thấp nhất4.769.849.344byte, cgroup peak488.226.816byte, không ghi nhận OOM/swap. Native probe chốt có minimum4.498.587.648byte và peak606.048.256byte. Không mẫu nào chạm reserve20%, chưa phải full-stack resource benchmark.

G2C tạo3 native demo containers/networks/volumes/schemas và tái sử dụng1 DataFlow DB. Cả4 MySQL cùng NiFi đã dừng, không xóa tài nguyên. DataFlow DB giữ synthetic fixtures và1 audit cleanup để review; không còn giả định11bảng đều rỗng như cuối G2B. Không dùng lại runner G2B yêu cầu zero rows hoặc xóa fixture để ép nó chạy.

Final safety: 146 file kế thừa +80 native SQL +4 Java migration/helper fingerprint; chỉ isolation plan đổi có chủ đích, không mất status entry. Năm AI containers cùng metadata/mount references giữ nguyên stopped từ đầu G2C; Java helper0; ports8080/13308/13309/13318/13319/18443/18444 không listener. Không đọc/write secret AI, không Git mutation/commit/push/merge, không external business API/deploy. Plaintext synthetic root mount đã dọn; encrypted backups riêng được giữ.

## Điểm dừng

**G2C PASS; G2/T001–008 PASS trong phạm vi foundation/prerequisite của từng subphase.** T001–002 PASS kế thừa G2A; T003–005 PASS kế thừa G2B và validate/scoped regression ở G2C. Một symlink unit case SKIP được ghi rõ, không báo PASS; Windows junction được kiểm riêng và PASS.

Gate0 PARTIAL; standalone NiFi prerequisite PASS kế thừa, full GateA/B–E NOT_RUN. Native canonical report binding, current-grant provider và integrated authorization vẫn phải hoàn tất tại phase tương ứng. **G3 NOT_STARTED.** Bước tiếp theo khi được chỉ thị: DF-G3-T001, đọc handoff và yêu cầu current-grant/managed raw publisher trước khi triển khai. Không tự thực thi G3.

