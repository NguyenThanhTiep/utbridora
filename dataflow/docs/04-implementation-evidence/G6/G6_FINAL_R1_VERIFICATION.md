# G6-FINAL-R1 — Verification

## Baseline R1

Đúng worktree/branch/HEAD;40 entry Git kế thừa, staged0. Manifest gốc và tất cả hash được tham chiếu khớp. Xem `baseline.json` trong output `g6-final-r1-20261231T142208031Z-454d9db3`. Giữ140 test cũ là bằng chứng kế thừa, không cộng thành test R1 mới.

| AC | Dependency | Proof còn dùng được | Ca R1 / expected | Trạng thái |
|---|---|---|---|---|
| Native001 CR004 |Hai app/hai DB, authority còn hạn, guardRAM |Unit61+79;005 có3command |Overview/evidence/report200; duplicate binding409; DBdelta0 nghiệp vụ |NOT_RUN |
| G6-T001 |G5-T004/G2-T006/PRE01 |Command durable + new-session lookup |Chặn trước dispatch, reopen, thiếuACK không writer |NOT_RUN |
| G6-T002 |T001 |CREATE/replay core03 |First CREATE concurrency, transaction fault rollback |NOT_RUN |
| G6-T003 |T002 |UPDATE core03; manual/unlinked kết hợp |Manual cùngrevision/file/stale/CAS/state protections |NOT_RUN |
| G6-T004 |T003 |COMMITTED recovery + receipt SQL |LostACK/DELIVERY, fence/locks/TTL24h và attemptCAS |NOT_RUN |
| G6-T005 |T004 |Submit/review/revision2/history |Late review/out-of-order/revoke không leak hoặc regression |NOT_RUN |
| G6-T006 / Gate B |T001–T005 |Core HTTPS hai app trướcCR004 |Đủ mandatory trên source cuối |PARTIAL_INHERITED |
| G1-T004 |Hồ sơ G1/P09 |Chưa đánh giá lại |PASS đúng owner và source pin |NOT_VERIFIED_R1 |
| T007 deep |Sau ưu tiên trên |Cursor2page vàlimit21 |Retention/>20revision/tải nếu còn thời gian |DEFERRED_PENDING_CORE |

Credential/trust anchor gateway hết hạn14:23:01UTC, operator14:25:17UTC theo metadata; cần renewal có quyền trước runtime phụ thuộc. Không dùng expired proof làm PASS. Docker/DB/RAM chưa đo mới ở mốc tiếp nhận này.


## Nghiệm thu cuối R1

**Gate B=PASS, G6-T001–T006=PASS, G6-T007=PARTIAL, READY_FOR_G7_IMPLEMENTATION=YES.** Xem [report cuối](G6_FINAL_R1_REPORT.md) và [ma trận máy đọc được](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/acceptance-matrix-final.json). Bảng NOT_RUN phía trên là baseline lịch sử, không phải trạng thái hiện tại.

| Test roots / phạm vi G6 | Bằng chứng thực tế | Kết luận và giới hạn |
|---|---|---|
| 001–003 | Final restart recovery và late-review native API | Mentor không review DRAFT; SV khác không submit; Mentor sai/mất phân công bị chặn. |
| 004–005, 014, 064 | Native state guards; manual/file/CAS; CR004 | Không overwrite SUBMITTED/REVIEWED/manual/file edit hoặc dùng key mới né binding; losing CAS giữ UNVERIFIED. |
| 006–007, 011–013, 066 | REHEARSAL/revision và late-review transport hold | Current revision 2 không nhận review 1; review 1 được forward sau CURRENT 2; old read 409 không trả cặp không nhất quán. Deep T007 hoãn. |
| 008–010 | State-only submit, manual cùng revision và upload PDF thật | SAME_CONTENT khi chỉ đổi trạng thái; MODIFIED khi text/files đổi; ordered IDs giữ; PENDING chưa được submit. |
| 016, 062 | Ba boundary revoke HTTP và chain Mentor native | Current authorization sau HTTP, trước writer/receipt, trong refresh; 0 dữ liệu trả qua cache khi mất quyền. |
| 017 | Old read 409 khi canonical version đổi; mapper/DTO unit | Runtime consistency guard và pair validation đúng tầng; không cố tình làm hỏng dữ liệu native để tạo fixture thiếu content. |
| 019, 034, 061 | Reservation/lost ACK, first-write contention và browser thật | 019 ở đây là biến thể command G6; không nâng biến thể chunk/NiFi của G3. Tìm lại từ server, không localStorage. |
| 036–037, 082 | SQL TTL10, exact-key RR/unique locking, restart | Trước/đúng/sau hạn, historical effect không replay cached payload hoặc tạo effect; current guard trước đọc. Không seed IN_PROGRESS giả. |
| 063 | Runtime handler mapping, POST colon 401/403; flag-off 4 unit; DRAFT native thật | Xác minh path/DI/flag/schema; không claim positive ingestion009 từ auth denial, không mở gateway sang 009. |
| 065, 076 | WRITER rollback + SYNC_FAILURE; DELIVERY503; ACK loss; max3 | Technical failure trước commit giữ unknown ở gateway, SQL mới chứng minh rollback; after-commit failure giữ COMMITTED/SYNC_PENDING. |
| 080 | SQL join 14 outer/inner/effect-audit/DELIVERY và 14 TX traces | Một effect audit đúng report/revision/version trên mỗi lần ghi thành công; rollback không có effect audit dở dang. |

29 test roots có mapping theo [P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md); kết luận là các biến thể bắt buộc **G6**, không phải mọi biến thể toàn dự án có cùng ID. Gate B không bao gồm positive NiFi 009/010, browser UI G7, tải lớn hoặc complete G3. Không sửa P09/P10/P11/SRS/RTM.

### Tầng kiểm chứng và source pin

| Tầng | Kết quả | Cách đối chiếu |
|---|---|---|
| Native selected | 69/69, 0 fail/SKIP, exit 0 | `native-unit-patch04.json/.xml`, 61 kế thừa chạy lại + 8 R1 mới. |
| Backend selected | 79 PASS kế thừa, gồm 48 G5 | Source pin/build 1.740 artifacts giữ nguyên; không nói đây là lượt chạy mới. |
| SQL TTL | 10/10 | `sql-ttl24h-attempt01.json/.xml`; constructor Clock riêng, callback effect 0, 257 bảng trước/sau không đổi. |
| Integration | Hai HTTPS app/hai MySQL, real session/CSRF/service auth | Các file proof trong ma trận AC; 362 HTTP client events có thời điểm, 2 upload riêng; không cộng browser/internal HTTP vào số đó. |
| Browser | PASS headless API tab/context lifecycle | Browser đóng/mở thật, CA/SAN/time kiểm trước pin leaf; không phải UI G7 E2E. |
| Preservation | PASS scoped | Fingerprint binary-safe theo PK/cột, backup private đọc lại được; no restore/reset/fixture overwrite. |

Mọi proof trước CR004 không được dùng thay native001 trên source cuối. CR004 R1 đã chạy bằng native session thật. Sau thay đổi test seam R1, luồng REHEARSAL mới đã chạy đầy đủ; đoạn bổ sung cuối chỉ thêm nhánh test hook trên classpath, không đổi mã ứng dụng. Các artifact/source đều nằm trong manifest cuối.

### Kết quả runtime bổ sung và an toàn

[WRITER history probe](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/writer-failure-final/writer-technical-failure-history.json) và [checkpoint lượt bổ sung](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/writer-failure-final/checkpoint.json) đều PASS/CLEAN_STOPPED_RETAINED. Chỉ FAULT_ROLLBACK có snapshot/command mới; SYNC_FAILURE mang WRITER/UNVERIFIED/attempt1, không native effect và không retry ngầm. Dùng đúng hai ID G6, không thêm tài nguyên.

Nguồn nguồn gốc giữ nguyên: 13 proof gốc và 1.740 build artifacts; 1.410 pin source cũ chỉ có `ReportHandoffFacade` đổi đúng phạm vi. Thêm hai test G6; các shared files CR001/CR004 giữ hash. Xem [safety review](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/final-safety-review-r1-v2.json) và [manifest](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/final-evidence-manifest-r1.json).

Các incident helper được giữ riêng: browser helper budget chạm trước handoff; monitor02 cgroup Docker timeout; unit launcher/temp; JSON partial-write và lỗi UTF-8 append. Không gộp chúng thành lỗi ứng dụng hoặc xóa attempt đỏ. Dự phòng vật lý 5% giữ, chuỗi full preallocation có ngoại lệ người dùng đã duyệt; không công bố tất cả screening PASS. OOM/swap/restart tự động ghi nhận: 0 ở hai G6 DB. Giới hạn đo helper tổng và NFR benchmark vẫn công khai trong safety review.

T007 sâu: NOT_RUN/PARTIAL cho >20 revision thật, retention/pending command 14 ngày, outage/load dài. Không miễn các ca an toàn T005/T006 chỉ vì có cùng ID với T007. G1-T004 PASS theo source/evidence G1; G7-T001 dependency MET. G3 giữ FROZEN_C01_NO_R2; G4/G5 giữ PASS cùng ngoại lệ lịch sử; AI/8080 chỉ metadata/listener thụ động. Không kết luận nội dung volume cũ đã được kiểm.
