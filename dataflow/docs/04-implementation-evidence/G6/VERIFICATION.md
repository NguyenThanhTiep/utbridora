# G6 — Verification

**Các bảng đầu là lịch sử. Kết luận mới nhất ở mục “G6 — verification bàn giao” cuối file.**

Run/owner theo [báo cáo](G6_IMPLEMENTATION_REPORT.md). G4/G5 in-process không thay HTTP G6.

| Tầng | Actual | Evidence trong run |
|---|---|---|
| PRE01 | 556 unique, 82 source hash khớp; literal-colon 009 đúng | Hai Markdown PRE01 |
| Backend compile | PASS 78 source, exit 0 | backend-compile02.log |
| Native compile / G6 unit | NOT_RUN | Chưa có |
| SQL / migration / preservation G6 | NOT_RUN | Chưa tạo DB |
| HTTP/session/CSRF/service auth / Gate B | NOT_RUN | Chưa chạy app |
| Browser thật | NOT_RUN | API client không thay browser |

Chưa chốt T001–T007 PASS. Ghi trùng/trái phép quan sát được trong G6: NOT_MEASURED, không phải 0 đã kiểm. Nội dung DB cũ/AI NOT_INSPECTED; source safety cần đối chiếu lại cuối.

## Kiểm chứng sau CR-G6-002

- Native unit/contract57 PASS, backend unit15 PASS; xem native-unit04.log và backend-unit02.log trong run. Không suy SQL atomicity từ Mockito.
- Hai migration-result.json xác nhận DF3/native74, failed0, validate PASS, secondMigrate0, CA/hostname verified.
- dataflow-https-auth-probe.json:2 ca HTTPS socket thật thiếu/sai token đều401 DF_SERVICE_AUTH, không phải nghiệp vụ handoff.
- g6-fixture.json: đầu vào Golden mới, snapshot0/report_sync0. Chưa có HTTP CREATE/UPDATE/submit/review/recovery. T001–T005 PARTIAL; T006/Gate B NOT_RUN; T007 PARTIAL (code/history pagination có unit, SQL/HTTP còn thiếu).

## G6 — verification bàn giao

**G6 PARTIAL; Gate B PARTIAL_NOT_ACCEPTED; chưa đủ dependency G7-T001.** Không suy PASS từ số test. Run chính: [`g6-20261231T105003197Z-23cc4615`](../../../runtime/target/g6-20261231T105003197Z-23cc4615/).

| AC / DF-TC liên quan | Bằng chứng thật | Giới hạn / kết luận |
|---|---|---|
| PRE01 |556 unique METHOD+PATH,82 source pin, route colon được giữ | PASS_STATIC_WITH_LIMITED_PERMISSION_COVERAGE; xem hai tài liệu PRE01 |
| DF-TC-019/034/061: reservation và tìm lại lệnh | core-http03, core-protection-http01, core-replay-runtime02; report_sync COMMAND và durable receipt | Session mới tìm lại command PASS subset; tab đóng giữa reserve/dispatch NOT_RUN |
| DF-TC-062/063: CREATE/wiring | CREATE201 → nativeGET; real session/CSRF/service auth/TLS/hai DB | PASS core subset trước CR004; native001 mới ở source cuối chưa chạy do RAM |
| DF-TC-004/005/014/064: UPDATE/bảo toàn | Snapshot2 projection khác → UPDATE200; revision2 manual/unlinked409, manual giữ nguyên | Same-revision manual/file/CAS/state variants chưa đủ SQL runtime; không gán toàn TC PASS |
| DF-TC-036/037/065/076/082: recovery | Replay200; session mới refresh COMMITTED; hai session replay200/200 | Không phải first-write concurrency hoặc mất ACK của commit mới; TTL24h/locking failure variants chưa đủ |
| DF-TC-001–017/066: feedback/history | SUBMITTED → REVIEWED → revision2, đúng review revision1; cursor2trang/limit21 saiROOT bị chặn | Delayed arrival/14ngày/>20revision/mất nguồn chưa đủ; không công bố cả nhóm PASS |
| Authority/CSRF | HTTP thiếu session401, thiếuCSRF403, sai sinh viên404;008 sáu negative HTTPS +5 authority unit | 008 negative dùng issuer fixture; revoke giữa fetch/writer native chưa có proof runtime |
| CR001 adapter compatibility |22 ca ledger/adapter cũ +2 JPA adapter unit; real native recovery dùng JpaTransactionManager | Chưa đủ fault/concurrency/absence proof cho full Gate B |
| CR004 command read seam |9 ca seam/reader mới +48 G5 regression;005 thật overview/evidence/report200 với3commands | Read-only SQL/fingerprint, issuer fixture; native dual source cuối BLOCKED_RAM |
| Retention / browser / tải | Unit/contract một phần, code không purge command | NOT_RUN ở các tầng chưa kiểm; C04 không miễn mandatory integrity |

### Test counts và source cuối

Native61/61, backend79/79, failures0/errors0/skipped0. Backend79 gồm31G6 +48G5; native61 gồm39G6 +22ledger/adapter cũ. Tổng140 ca ở các lượt cuối; không cộng các XML archive/retry. XML ở `native-build01/surefire-reports` và `backend-build01/surefire-reports`, log `native-unit07-cr004.log`/`backend-unit05-cr004.log`. Đây là lựa chọn có mục tiêu, không phải toàn bộ test ứng dụng.

DF3/native74 migration, validate PASS, no-op0, failed0. Native highest version V75; 74 migration không đồng nghĩa version cuối V74. Không sửa V1–V3/native migrations hoặc history.

### SQL và preservation

- `business-proof02.json`: native1report/2revision/1review;2outer receipts DONE;0receipt cho rejected command; DF2snapshot/3command, duplicate sync key0. Một command REQUESTED từ ca nháp chưa liên kết được giữ, không xóa để làm sạch dashboard.
- `core03-database-delta-review.json`: không xóa baseline row; G5 canonical CONFIRM có delta work/evidence quyết định và ROOT. UTH42 resolution cũng thay evidence resolution/version, đây là tác động canonical đã đối chiếu source.
- `protection-database-delta-review.json`: manual PATCH đổi đúng revision2 content/report_version và native report version; một ledger UPDATE native; command bị từ chối không có outer receipt. Không ghi đè manual.
- `replay02-database-delta-review.json`: chỉ thêm session/attributes/login audit; toàn bộ DF và native business rows giữ nguyên, không tăng effect/attempt/observation khi replay/refresh lặp.
- CR004 fingerprint trước/sau: `native-cr004-before/after.json`, `dataflow-cr004-before/after.json`; kết quả ở `cr004-database-preservation.json`. Hash theo row/column/PK, BLOB binary-safe, không chỉ count. Scheduler/bootstrap/session cleanup bị vô hiệu trước bean initialization trong trial launcher.
- G3/G4/G5 old DB contents: **NOT_INSPECTED**. Bảo toàn source/checkpoint bằng SHA-256 và filtered container metadata; không khẳng định đã kiểm bytes bên trong volume cũ.

### RAM và trạng thái proof

DF896MiB chỉ được áp dụng sau candidate profile PASS, CA/hostname/TLS/UUID/schema/cipher kiểm thực. Native1280MiB, DB1GiB mỗi bên, helper768MiB, overhead256MiB, reserve5%. Có lượt dual hoạt động và core đã chạy; admission source cuối không đạt nên không chạy native app để kiểm CR004 dual. Lượt fresh cuối thiếu58.228.123 byte; không hạ threshold. Các JSONL giữ cả BLOCKED samples.

Monitor vòng trước có `resourcePressure=true` trong shutdown; giữ nguyên file `cr004-prior-monitor-summary.json`. Các mẫu đã thu không cho thấy RAM dưới reserve, JVM vượt budget, cgroup swap/OOM/restart. Không xóa cờ hoặc kết luận rằng mọi loại áp lực tài nguyên đều đã được loại trừ. Vòng cuối dừng monitor sau app/fingerprint và trước dừng relay/DB để tách expected shutdown khỏi runtime guard.

### Điều kiện đóng nghiệm thu

Chạy native001 source cuối khi đủ RAM; sau đó bổ sung mandatory first-write concurrency, lost ACK/DELIVERY, rollback giữa writer/ledger/audit, SQL TTL24h, quyền đổi giữa fetch/writer và isolated manual/file/CAS. Giữ T001–007 PARTIAL theo AC chưa đủ. T007 deep/load/browser hoãn theo C04 có điều kiện chạy lại trong báo cáo. Không đổi expected, SKIP lỗi hoặc Gate B thành PASS.

### Safety cuối

`final-safety-review.json`: PASS_SCOPED_STATIC_AND_METADATA;1.375 pins/4 approved existing edits/0 missing/0 broken links/0 secret findings;40 Git file entries gồm1 inherited handover. `docker-preservation-final.json`:91 cũ giữ metadata,2 G6 thêm đúng scope và stopped; nội dung volume cũ NOT_INSPECTED. `cr004-database-preservation.json`:257 bảng trước/sau không đổi; đây là read-only proof, không phải dual native authority. Các task và Gate B giữ PARTIAL theo [`checkpoint-final.json`](../../../runtime/target/g6-20261231T105003197Z-23cc4615/checkpoint-final.json).
