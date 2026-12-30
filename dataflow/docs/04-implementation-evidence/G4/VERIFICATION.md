# G4 — Verification

29/12/2026 (+07). **G4 PARTIAL; T001–T006 PARTIAL; G5_T001_DEPENDENCY=NOT_MET; READY_FOR_G5=NO.**

[AC/dependency/SQL/F03/Golden/handoff đầy đủ](G4_COMPLETION_AND_G5_HANDOFF.md).

| Final evidence | Actual | Giới hạn |
|---|---|---|
|Backend11 verify/repackage|400XML:399PASS/0FAIL/0ERROR/1SKIP|Symlink SKIP kế thừa;1extra JVM NOT_RUN|
|Original MySQL IT04|9/9PASS thật|Direct services/repositories; không HTTP business server|
|Extra MySQL IT03|21/21PASS thật|Catalog/project binding/gateway grant synthetic nêu rõ|
|Migration|Applied3 một lần;validate/no-op0;final validate04PASS|Không FRESH/clean/repair lần hai|
|Golden terminal|20occ;12/4/4;16results;4receipts|O20 UNKNOWN/INVALID; không fake wrong-owner|
|Golden link|Catalog6→12links;W42 2flags/1group;W47+2links;0snapshot|Không chứng minh production tạo catalog6 từ raw|
|F03|18model vectors + SQL coverage/replay/drift/retention metadata|Không18 NiFi/UI runtime|
|Package/source|150app files;0test helper packaged; default guard không đổi|Native/current gateway authority chưa integration|
|Cleanup|Own MySQL stopped0,OOMfalse,restart0;279connections giữ|82protected metadata so riêng; contents NOT_INSPECTED|

[Final facts](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-facts.json) · [XML400](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/offline-final-11-junit/summary.json) · [SQL9](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/summary.json) · [SQL21](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-g4-extra-03-junit/summary.json) · [RAM/runtime](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/runtime-state.json) · [QA](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-qa.json) · [Protected metadata](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/inventory-final.json).

Blockers: production O20 ownership attestation; native DB/current authority integration ngoài quyền; canonical catalog provisioning và explicit Journal project binding chưa có production provenance. Không tự nâng task/gate vì unit/SQL synthetic xanh. Chưa G5/PREVIEW/CONFIRM/S1/UI; giữ G3 PARTIAL/persistenceFAIL/9diff16UNKNOWN/CNOT_RUN/Gate0PARTIAL/fullA–ENOT_RUN/FIX02BNOT_STARTED.


## G4-FINAL · 2026-12-29 23:17:30 +07 · Kết quả hiện hành

**PARTIAL — G5_T001_DEPENDENCY=NOT_MET — READY_FOR_G5=NO.** Native migration failedV21 do bootstrap collation; không repair/reset/replacement trong quyền đang có. Chi tiết [báo cáo](G4_COMPLETION_AND_G5_HANDOFF.md), [blocker/R1 để review](G4_FINAL_NATIVE_BLOCKER_AND_RECOVERY_DECISION.md), [guide/payload](G4_AUTHORITY_AND_PROVISIONING_GUIDE.md).

| Kiểm chứng chọn làm bản cuối | Expected | Actual | Evidence |
|---|---|---|---|
| Backend df-12 offline verify/repackage |463case; symlink+helper JVM thực |463PASS,0FAIL/ERROR/SKIP,exit0 |[XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/final-df-source-02-junit/summary.json) |
|9original SQL |9/9, giữ assertions |9PASS |[XML9](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-final01-legacy-nine-junit/summary.json) |
|21original SQL |21/21, giữ assertions |21PASS |[XML21](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-final01-legacy-twentyone-junit/summary.json) |
| Source/catalog/operator SQL |21/21 |21PASS |[XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-newfinal01-new-decisions-junit/summary.json) |
| DF Gateway/current read SQL+mock servlet |5/5;0DBwrite |5PASS |[XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-newfinal01-new-gateway-junit/summary.json) |
| Native selected unit/contract |38/38 |38PASS; mocks không thay nativeSQL |[XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-final-compile-03-junit/summary.json) |
| Native74 migration |74/validate/noop |FAIL:20success+V21failed,45tables,0user |[SELECTmetadata](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-readonly01-native-metadata.json) |
| Native guard22/publisher5/dual6 |Real native authority/integration |0executed,NOT_RUN_BLOCKED_NATIVE_V21 |[Facts](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/final-facts.json) |

Original30 được ánh xạ từng method→XMLPASS và so hash thân hàm/assertion không đổi: [proof](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/legacy-30-method-source-proof.json). Source production dùng cho30SQL có177class/resource byte-identical df-12: [class equality](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/production-class-equality-df10-df12.json). Không cộng retry hoặc27unit lịch sử. Final case ledger nằm trong [facts](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/final-facts.json).

Golden mới [S10](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/g4-final-golden-501d6034-5746-4115-b2c4-93e4d6570022.json) có20occurrence/12mới/4trùng/4lỗi/16result/4receipt/6work/12link,2flag1group,W47hai link,0selected/0snapshot. Issuer source và catalog tổng hợp khác key/purpose, public anchor độc lập raw; production provider và operator command thật. O19UNKNOWN, O20proofWRONG; ca thiếu proof vẫnUNKNOWN. Không catalog0/0; chưa/wrong Journal binding chỉ6TASK links.0snapshot toànDB mới. No raw/catalog work seeding trong acceptance mới; legacy seed chỉ là regression riêng.

Full task T001–T006 đều PARTIAL khi đối chiếu mandatory AC+dependency: T001native period, T002native current identity và T005dual read chưa chứng minh; T003/T004 DataFlow AC đạt nhưng prerequisite chưa đóng; T006 mandatory native cònNOT_RUN. Cạnh G5-T001 chỉT005, không thêm cạnhT006.

Lượt đỏ giữ nguyên: df-final01 source/catalog17PASS1ERROR ở fixture connection trước concurrency; thêm diagnostic, final21không tái hiện, chưa quy được cause cũ. Native checksum assets thiếu đã bổ sung; pending precheck đã hiệu chỉnh theo lifecycle; lỗi collationV21 còn mở, code bootstrap tương lai đã sửa nhưng DBkhông sửa. Không ignorefailed/repair/changeFK/history. Native-readonly01 không có test, nhãn coordinator cũ generic không có nghĩa nativePASS.

RAM Available minimum5144915968byte≈4.792GiB/reserve3.369.858.663; extra wait200136/900000ms. OOM/swap/restart sampled0, maxgap10564ms. Cả hai owned containers stoppedexit0,0networkendpoint, relayclosed,0TCPlistener13328/13329; [owned final](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/owned-state-final.json). TLSencryption verified;CA/hostnameNOT_VERIFIED. [Final DF runtime](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-newfinal01-runtime.json) ghi vector trước/sau, protectedChanged0 và cleanup0error; không đọc dữ liệu bên trong protected old resources.53private synthetic signer niêm phongDPAPI, không keytest trongJAR.8080 chỉOSpassive, không API.

Two reports append-only,4prefix lịch sử giữ;666baselinepins đối chiếu, POM/migration/flow/G2/G3/HTML giữ hash đã pin; AI worktree không truy cập, chỉ metadata inventory được phép đã đối chiếu. Final whitelist/UTF8/relative link/secret scan ở source-qa-final.json. Git readonly/root/branch/HEAD unchanged;0commit/push/merge/deploy/AIwrites. Giữ tất cả history G3 và Gate0PARTIAL/A–ENOT_RUN; không G5.


## R1 — Kết quả thực thi và checkpoint cuối

2026-12-30 00:16:37 (+07). **G4_STATUS = PARTIAL; G5_T001_DEPENDENCY = NOT_MET; READY_FOR_G5 = NO. G5 = NOT_STARTED.** Chi tiết nguyên nhân, P09 và phạm vi sửa tại [báo cáo G4](G4_COMPLETION_AND_G5_HANDOFF.md). R1 đã được duyệt và đã tạo đúng một replacement; không hỏi lại quyền R1. Các kết quả V21 failed trước đó được bảo toàn.

| Verification | Actual | Evidence |
|---|---|---|
| Native immutable source | 71 SQL + 3 Java, 86 resources/pins không đổi | [Preflight](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/migration-source-preflight.json) |
| Native server/schema/critical columns | AI trước DDL; 11 column/FK varchar(36)/utf8mb4/AI sau migration | [Collation](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-collation-verified.json) |
| Table-default readback | NOT_VERIFIED; SELECT-only attempt bị RAM guard trước start | [Metadata attempt](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native-metadata-final-runtime.json) |
| FRESH / lineage | FRESH một lần; 74 success, 0 failed, validate PASS, migrate lần hai 0 | [XML migration](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-migration-junit/summary.json) |
| Guard SQL / publisher SQL | 22/22 và 5/5 PASS, không skip/fail/error | [Guards](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-guards-junit/summary.json); [Publisher](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-publisher-junit/summary.json) |
| Native grant signature | 5/5 kiểm độc lập | [Signatures](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-published-grants-audit.json) |
| Backend final | 469/469 PASS, verify/repackage exit 0 | [XML backend](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-core-final-junit/summary.json) |
| Native unit/contract | 38/38 PASS | [XML native unit](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native-compile-01-junit/summary.json) |
| Production continuity | 177 class/resource byte-identical; giữ 30 historical và 26 SQL mới hợp lệ | [Equality](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/production-class-equality.json) |
| Dual6 | NOT_RUN, 0 test thực thi; blocked trước khi start cả hai DB | [Dual runtime](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-dual01-runtime.json) |
| Runtime cleanup | Hai resource được phép stopped/exit0; relay đóng; failed native stopped không đổi | [Owned](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/owned-state-r1-final.json) |
| Protected metadata | 85 so sánh, 0 changed, đúng một replacement mới; passive8080 không đổi | [Metadata diff](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/protected-metadata-final.json) |
| Process / signer | 137 PID đối chiếu, 0 owned còn sống; 5 signer synthetic DPAPI-sealed | [Processes](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/owned-processes-final.json); [Seal](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/sealed-signers-public.json) |

Ngưỡng dual **7,396,390,503 byte = 6.888425 GiB**. Mẫu screening dual cuối: **6,226,132,992 byte = 5.798538 GiB**, thiếu **1,170,257,511 byte ≈ 1.090 GiB**. Đây là mẫu tại 2026-12-30T00:03:24.5727518+07:00, không phải cam kết RAM hiện thời. Tổng pause chờ thêm R1 900.005 ms trên budget 900.000 ms (timer vượt 5 ms); không mở lại cửa sổ hay hạ guard. Native actual minimum 5093777408 byte, reserve20% được giữ. Không có OOM/swap/restart trong runtime đã theo dõi; sampling không phải quan sát liên tục.

Task: **T001 PASS; T002 PASS; T003 PASS; T004 PASS; T005 PARTIAL; T006 PARTIAL**. Direct G5-T001 dependency T005 chưa đạt; không ghép suite riêng thành dual. Source/report-prefix/link QA cuối xem `source-qa-r1-final.json` trong parent run và `documentation-qa-final.json` của R1; các file QA ghi kết quả sau khi append này được kiểm. Không có Git mutation, deploy, G5, NiFi, HTTP8080 hoặc truy cập worktree AI/DB cũ.


### R1 — Kiểm tra cuối sau mọi attempt

Source pin: **127 file backend + 968 file native snapshot khớp source đã kiểm thử**, root POM không đổi; 86 migration/convergence resources không drift. Xem [final source pin QA](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/final-source-pin-qa.json). SHA-256 giữ nguyên bằng chứng kiểm thử; không chạy lại suite không bị ảnh hưởng.

Sau cả attempt SELECT bị RAM chặn, kiểm tra cuối **142 PID đã biết, 0 tiến trình thuộc R1 còn sống**; con số 137 ở mục trước là lần kiểm trước attempt cuối. 85 container kế thừa giữ nguyên metadata, replacement và DataFlow stopped/exit0, native failed stopped không đổi; không listener 13328/13329. Năm signer synthetic mới đã DPAPI-sealed. Giữ nguyên toàn bộ volume/schema/history/fixtures.

Trạng thái cuối vẫn **T001–T004 PASS; T005–T006 PARTIAL; G4 PARTIAL; G5_T001_DEPENDENCY NOT_MET; READY_FOR_G5 NO**. Phần thiếu: sáu dual integration và inventory collation mặc định cấp table. Resource guard giữ nguyên và cửa sổ chờ R1 đã hết. Không tự triển khai G5.
