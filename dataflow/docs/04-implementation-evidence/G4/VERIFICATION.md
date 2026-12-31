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


## G4-FINAL-R1-RESUME — Checkpoint 2026-12-30 10:11:16 (+07)

**G4_STATUS=PARTIAL; G5_T001_DEPENDENCY=MET; READY_FOR_G5=NO; STOPPED_AT=G4.** T005 có sáu ca dual thực đạt trên bản sửa cuối; QA toàn G4 chưa đạt vì sự cố bảo toàn session synthetic cũ. Không tự chuyển G5 hoặc sửa Gate/G3. Chương này thay trạng thái hiện hành ở các mục lịch sử phía trên, giữ nguyên các lượt đỏ.

### Baseline và phạm vi

HEAD thực tế `472257eff07edcb3ea4bb2091a5106396665ad78`, branch feature/utb-dataflow; khác e5b2cc2 do commit/push đã được chủ dự án yêu cầu ở phiên trước. Đầu phiên Git sạch; phiên này không stage/commit/push/config mutation. Giữ ARCH-B2/AUTH-D, G4-DEC-001–006. Chỉ resume đúng R1 native d214d11d…/UUID d53c7113… tại13329 và parent DataFlow e5f991fd…/UUID39c1cdce… tại13328; full IDs, proof hashes, owner/project/network/volume/image và source reference trong [Manifest](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-authorization.json). Native lỗi V21 vẫn stopped, metadata không đổi; không truy cập dữ liệu/credential của nó.

Sửa năm file test/harness G4, không đổi production, POM gốc, schema, migration, FK, frontend, HTML, NiFi, SRS hay kế hoạch: G4FinalTestTarget, G4FinalTestTargetTest, G4FinalNativeContext, G4FinalNativeDataflowMySqlIT và G4ResumeIsolationTest. New-run opt-in buộc đúng hai fullID/UUID và original proof SHA; không mở production port guard. [Source QA](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/source-final.json). Native compile gồm969 file, backend127; 86 migration/convergence tài nguyên và production177 class/resource kế thừa không mất hiệu lực do thay domain. Không đếm tests kế thừa là test mới.

### Collation, lineage và dữ liệu

[Matrix expected/actual](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual02-collation-review.json): **245/245 BASE TABLE**, ENGINE/collation khớp DDL; 11/11 column trọng yếu giữ varchar36/utf8mb4/AI, FK internship_cases.student_user_id → users.id đúng. Bảng framework flyway_schema_history có nguồn DDL từ Flyway; 244 bảng còn lại có reference SQL đã pin. [Charset và account TLS](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-table-charset-and-account-tls.json) lấy charset bằng join information_schema.COLLATIONS, không suy từ tên cột. Native server/schema/default table AI; column binary/ascii/as_cs có chỉ định riêng được giữ nguyên. DataFlow vẫn BIN. Không ALTER hay ép đồng nhất column/table.

Native74 và DF3 history được SELECT đối chiếu mọi field có trong bản gốc, checksum/version/success không đổi, không failed. Native71SQL+3Java và source checksum còn đúng pin; validate/no-op74 và3 của R1 được kế thừa. **Không chạy FRESH, migrate, repair/reset/clean/baseline hoặc sửa history trong phiên này.** TLS có cipher được factory kiểm mỗi connection, REQUIRE SSL cho accounts; CA/hostname chưa verify. Hai UUID/server/schema/account khác nhau được kiểm trước JDBC effect; observer fingerprint dùng tài khoản SELECT riêng.

### Kết quả kiểm thử mới và kế thừa

| Suite | Actual | Evidence |
|---|---|---|
| Backend offline verify/repackage |474/474 PASS, 0 fail/error/skip; gồm năm ca resume target mới |[XML474](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-core01-junit/summary.json) |
| Native final unit/contract + isolation |41/41 PASS, gồm ba ca mới; compile source cuối |[XML41](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-native-isolation02-junit/summary.json) |
| Native guard SQL bản cuối |22/22 PASS |[XML22](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-guards-junit/summary.json) |
| Native publisher SQL bản cuối |5/5 PASS |[XML5](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-publisher-junit/summary.json) |
| Dual bản cuối |6/6 PASS, 0 failure/error/skip, exit0 |[XML6](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-dual-boundary-junit/summary.json) |
| Dual lượt đỏ giữ nguyên |4 PASS, 2 FAIL; không gộp retry thành tests mới |[XML đỏ](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-dual-boundary-junit/summary.json) |
| Kế thừa |30 historical +26 SQL mới, original native74 migration; production/domain không đổi |R1/parent evidence ở các mục trước; không gọi là rerun mới |

| Method dual | Expected | Actual cuối |
|---|---|---|
| nativeSessionToActualGrantAndReadPreservesIndependentDataVector | Native session → signed grant → current projection; no TX over port; vector unchanged; sources/timestamps/counts | PASS |
| revokeNativeMembershipAfterReadDiscardsProjectionAndInvalidatesGrant | Post-read native revoke returns404, discards projection, revokes grant; DF vector unchanged | PASS |
| nativeVersionDriftAfterReadNeverReturnsOldProjection | Post-read version drift503/DF_G4_SCOPE_DRIFT; no stale projection or DF effect | PASS |
| localRootRevocationAfterNativeGrantHidesRead | Direct read hidden404 and transport filter403; no projection; four receipts retained | PASS |
| unavailableNativeGrantIs503AndNoProjectionOrDatabaseEffect | Missing provider503, no projection or DF effect | PASS |
| forgedGatewayScopeAndIngestTokenCannotReuseNativeGrant | Wrong subject / ingest credential403 with no projection or subject leakage | PASS |

SessionRepository/JPA/UserRepository/AuthorizationPolicy/CaseRuntime/JdbcPlacementRead/native publisher và DataFlow ServiceRequestFilter/G4CoverageReadService chạy thật với hai MySQL đồng thời. **Mock servlet và lời gọi port in-process là lớp transport thử nghiệm; không phải HTTP socket, HTTPS hoặc browser E2E.** No TX native over I/O và read-only DF vector được assertions kiểm. Child-revoke/stale-context variants kế thừa từ SQL gateway riêng, không tự gọi chúng là dual mới. [Runtime cuối](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-runtime.json).

Golden observer mới:20 occurrence,12 accepted/4 duplicate/4 invalid,16 result,4 receipt,6 work,12 link,0 confirmed snapshot; [Golden summary](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/golden-observer-final.json). W42 hai flags/một group, W47 hai links và selected0 kế thừa bằng chứng SQL/domain không đổi; reader SELECT phụ đã chọn nhầm before-method rồi gặp DB đã cleanup khi sửa sang after-method, không được dùng làm proof mới cho các chi tiết đó. Không sửa golden theo actual. A.workDate/B.updatedAt, code point/Vietnam week, O19 UNKNOWN/O20 authoritative WRONG và provider503 vẫn thuộc regression hợp lệ; không PREVIEW/CONFIRM/S1.

### Các lỗi và sự cố bảo toàn phải review

1. resume-dual01: runner đọc history DF3 chỉ có version/checksum/success nhưng đòi description/type/script không được lưu. Sửa so sánh theo field gốc, giữ exact count/checksum; không sửa DB. resume-dual02: fingerprint cũ từ chối identifier có số. Sửa whitelist identifier chuẩn và mười ca kiểm tra, vẫn chặn backtick/semicolon/ký tự SQL nguy hiểm. Hai lượt chưa ghi fixture.
2. resume-dual03: helper bắt cả denial phải HTTP200 làm hai ca lỗi. Bản sửa truyền403/503 đúng error contract, assert null projection/redaction code; giữ direct hidden404 riêng trong ROOT case. Ba unit isolation/denial mới PASS, sau đó toàn6 cuối PASS. Không bỏ assertion hoặc nới policy.
3. **Bảo toàn dữ liệu lượt03 KHÔNG ĐẠT:** observer kiểm587 dòng native có trước attempt, thiếu **28 SPRING_SESSION +55 SPRING_SESSION_ATTRIBUTES**. Không thiếu digest ở bảng native khác; DataFlow giữ5531/5531 dòng trước lượt03. Constructor Spring Session JDBC4.1.1 mặc định cron0* mỗi phút; afterPropertiesSet tự tạo scheduler dọn session hết hạn toàn schema, attributes xóa theo session. Fixture review ban đầu đã bỏ sót lifecycle này. [Hồ sơ review](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/DATA_PRESERVATION_REVIEW.md) và [Bytecode dependency](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/spring-session-lifecycle-bytecode.txt).
4. Đã gọi setCleanupCron("-") **chỉ trong fixture test**; unit chứng minh không tạo taskScheduler/JDBC cleanup, không đổi login/timeout/permission production. Lượt04 fingerprint đầy đủ cả session giữ tất cả dòng tồn tại trước lượt04 ở cả hai DB. **Điều này không khôi phục83 dòng cũ, không làm lượt03 thành PASS.** Không có backup nội dung session được xác minh trước sự cố, hash không phải backup. Không tự restore/recreate fixture cũ hay tạo database khác. Cần chủ dự án review ngoại lệ lịch sử hoặc phương án restore từ bản sao hợp lệ nếu có; chưa phê duyệt phương án nào.
5. Có một lần validator kế thừa ghi lại metadata/timestamp file QA cũ đầu phiên. Đã ghi [Incident](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/incident.json); không tự tuyên bố mọi byte evidence cũ nguyên vẹn. Source/test output khác vẫn được đối chiếu độc lập trên snapshot mới; mọi output tiếp theo thuộc phiên mới.

### Tài nguyên, cleanup và giới hạn

Opt-in5% chỉ cho run này, reserve **842.464.666 byte**, native JVM1280MiB, mỗi MySQL cap1GiB/CPU1, helper ít nhất512MiB và tăng theo helperRSS+256MiB. Model mặc định20%, sai opt-in và ngưỡng5% được kiểm trước runtime; không đổi guard/script chung. Dual cơ sở4.868.996.506 byte; ba mẫu QPC cách≥10s+fourth+fresh trước từng start/JVM. Min Available toàn lượt03/04 **4731113472 byte ≈ 4.406 GiB**, pause chờRAM thêm0ms/900000ms; không hạ cap. Không OOM/swap/restart trong monitor đã ghi. Guard20% khởi động gốc chưa được nghiệm thu theo profile gốc; không nâng NFR hoặc Gate từ ngoại lệ5%. CPU/disk/VM headroom được kiểm trước chạy, memory/cgroup/helper/commit lấy mẫu; không tuyên bố quan sát liên tục hoặc benchmark toàn hệ thống.

[Final safety](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/final-safety.json):84 container ngoài hai đích không đổi metadata, 0 added/removed, passive8080 không đổi. Hai DB stopped/exit0, OOMfalse/restart0, relay13328/13329 đóng; không NiFi, G3, AI, Docker/WSL restart hoặc API ngoài. [Process proof](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/process-final.json):180 PID đối chiếu,0 owned alive; không dừng PID khác.22 signer synthetic mới niêm phong CurrentUser DPAPI, round-trip kiểm đúng, plaintext dọn; giữ schemas/volumes/history/fixtures/evidence. **Runtime cleanup hoàn tất; bảo toàn dữ liệu lịch sử không đạt vì83 dòng đã nêu.**

| Task theo P09 | Status | AC / giới hạn |
|---|---|---|
| DF-G4-T001 | PASS | TC048/049: required/date/status/week; backend474 and real native22, domain unchanged. |
| DF-G4-T002 | PASS | TC039/050/051: current native session/authority, signed scope and source ownership; native22/publisher5/dual6. |
| DF-G4-T003 | PASS | TC018/026/049: canonical/locator/replay/dedup; valid inherited SQL30+26 on unchanged production. |
| DF-G4-T004 | PASS | TC052–055 G4: operator catalog/project, exact linking/conflicts; inherited SQL and new dual Golden. No decision/selection. |
| DF-G4-T005 | PASS | Six final dual methods PASS, real two-server context and no cross-DB application connection; old SQL/F03 variants inherited separately. |
| DF-G4-T006 | PARTIAL | Technical regression final PASS, but pre-attempt native sessions not preserved. Requires owner review; no restore authorized. |

Cạnh trực tiếp G5-T001 chỉ từ T005: **MET** ở tầng functional. QA T006 và readiness toàn G4: **PARTIAL/NO** vì bảo toàn dữ liệu cần review. Không chuyển sang G5, không chuyển thiếu sót sang G9. [Facts](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-facts.json) là checkpoint mới; các chỉ thị NEXT tự chuyển phase trước đây không được áp dụng.

`G4_TABLE_COLLATION=PASS; G4_DUAL=6/6 PASS,0 FAIL,0 ERROR,0 SKIP,0 NOT_RUN; G4_T001_TO_T006=PASS,PASS,PASS,PASS,PASS,PARTIAL; G4_STATUS=PARTIAL; G5_T001_DEPENDENCY=MET; READY_FOR_G5=NO; G3_ACTIONS_THIS_SESSION=0; NIFI_STARTS_THIS_SESSION=0; AI_8080_ACTIONS_AND_OBSERVED_CHANGES=0/0; CLEANUP=RUNTIME_STOPPED_EXIT0_WITH_RECORDED_DATA_PRESERVATION_INCIDENT; STOPPED_AT=G4`


## G4-FINAL-CLOSEOUT — 2026-12-30 10:33:25 (+07)

**T001–T006 PASS; G4 PASS với ngoại lệ một lần đã được chủ dự án duyệt có điều kiện và nay ACCEPTED_VERIFIED. G5_T001_DEPENDENCY=MET; READY_FOR_G5=YES.** Không xóa hoặc đổi nhãn FAIL lịch sử. Chỉ thị mới cho chuyển G5 và dừng sau G5; không G3/NiFi/G6.

| Kết luận | Nguồn và phép đối chiếu | Kết quả / giới hạn |
|---|---|---|
| CLOSE-001 — Exact native and parent DataFlow identity/proof chain | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-authorization.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-resource.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/dataflow-resource.json` | PASS |
| CLOSE-002 — Recomputed multiset: exactly 28+55 old native rows missing; no other missing digests | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-native-prior-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-native-prior-final.json` | PASS; Digest comparisons cannot reconstruct row content or map individual session/attribute parent IDs. Insertions are permitted separately; an old-row modification is detected as a missing digest. |
| CLOSE-003 — DataFlow old rows preserved, independently recomputed | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-prior-fixtures-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-prior-fixtures-after.json` | PASS |
| CLOSE-004 — Synthetic provenance: absent initial container, unique new empty volume/schema, FRESH0tables, exclusively synthetic fixtures, stopped continuity | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-resource.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native01-inventory-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-runtime.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/docker-preflight.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-01/src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeFixture.java` | PASS; No inspected content of unrelated volumes. Exclusive synthetic environment is established by empty-schema proof, source/snapshot, unique owned mount and stopped metadata continuity, not by session-table names alone. Individual session expiry/ID links are not available from hashes. |
| CLOSE-005 — Session parent-child schema relationship exists | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual02-collation.json` | PASS; Individual digest-to-parent correlation unavailable. FK schema plus immutable migration provides relationship; no fabricated per-row mapping. |
| CLOSE-006 — Cleanup lifecycle and prevention before bean initialization | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/spring-session-lifecycle-bytecode.txt`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-01/src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeContext.java`; `src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeContext.java`; `src/test/java/vn/utbridora/auth/dataflow/G4ResumeIsolationTest.java` | PASS; No individual historical expiry timestamp is asserted. Cause is supported by default job/lifecycle, broad expiry DELETE and confinement of missing old digests to session tables. |
| CLOSE-007-NATIVE — Dual04 preserves all rows existing immediately before it | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-native-prior-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-native-prior-final.json` | PASS; Does not restore the 83 missing historical rows. |
| CLOSE-007-DATAFLOW — Dual04 preserves all rows existing immediately before it | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-prior-fixtures-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-prior-fixtures-after.json` | PASS; Does not restore the 83 missing historical rows. |
| CLOSE-008 — Independent raw XML hash/count/zero fail/error/skip validation | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/*-junit/*.xml`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/*-junit/summary.json` | PASS; XML is one primary evidence stream; duplicated Markdown summaries are not independent tests. |
| CLOSE-009 — Final workspace/snapshot source pin remains valid | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/source-final.json` | PASS; Source pin check has output only in new closeout folder; no inherited validator executed. |
| CLOSE-010 — Production177 class/resource identical to parent; SQL30+26 inheritance valid | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/df-01/target/classes`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-12/target/classes`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/legacy-30-method-source-proof.json` | PASS |
| CLOSE-011 — QA metadata incident isolated; primary snapshot/XML hashes independently rechecked | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/final-source-pin-qa.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/final-source-pin-qa.mjs`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/incident.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/source-final.json` | PASS; The overwritten QA at timestamp and original file-byte provenance are not trusted. Original timestamp cannot be restored. This incident is excluded from the 83-row exception; mandatory source/binary/XML checks are re-established independently here. |
| CLOSE-012 — 245 tables/11 columns/FK/actual charset verified | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual02-collation-review.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-table-charset-and-account-tls.json` | PASS |
| CLOSE-013 — Protected metadata and clean shutdown evidence | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/final-safety.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/process-final.json` | PASS; Historical metadata/OS observations only; no current Docker or protected volume content inspection during offline closeout. |

Bằng chứng máy đọc: [14 đối chiếu độc lập](../../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/closeout-verification.json), [raw XML parser](../../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/xml-review.json), [baseline trước sửa](../../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/baseline.json). Không coi hai Markdown trùng nội dung là hai nguồn độc lập. XML 474/41/22/5/6 được đọc lại bằng System.Xml với DTD/network resolver tắt, SHA từng file khớp archive; 30+26 SQL kế thừa khớp raw XML và production177 class/resource. Không có test runtime mới ở closeout. Validator regex XML ban đầu đọc thiếu testcase đã được thay parser chuẩn, giữ bản lỗi trong output mới; không sửa test để khớp parser.

Nguồn gốc synthetic dựa trên container chưa tồn tại trước R1, volume riêng mới/schema0tables trước FRESH được test, source fixture độc quyền UUID mới/email synthetic.invalid, users54 phù hợp 27 fixture hai user, đúng mount duy nhất và stopped continuity từ R1 đến resume. Không suy nguồn gốc từ tên session table. Multiset tính lại587 dòng: thiếu28 session+55 attributes; không thiếu digest bảng khác; DataFlow5531/5531 giữ nguyên. FK session/attributes có trong metadata; digest không chứa ID/expiry nên không gán cha/con hoặc giờ hết hạn cho từng dòng. Không inspect nội dung volume ngoài artifact.

**PRESERVATION_DUAL03=FAIL; RESTORED=NO; EXCEPTION_83=ACCEPTED_VERIFIED; PRESERVATION_DUAL04=PASS.** Ngoại lệ chỉ đúng83 dòng synthetic lịch sử, không cho phép mất thêm dữ liệu hoặc nâng mọi NFR/gate. Không có backup nội dung được xác minh; hash không phục hồi nội dung. setCleanupCron("-") trong fixture trước lifecycle được source/unit41 và dual04 fingerprint kiểm chứng, không thay production expiry/login.

**QA_METADATA_REVIEW=INDEPENDENTLY_REESTABLISHED.** QA cũ bị ghi lại không còn là authority về timestamp/original bytes; không phục dựng thời gian. Source snapshots, pin, XML gốc và binary177 đã đối chiếu lại riêng, không cần dùng timestamp bị ảnh hưởng. Sự cố QA được xử lý bằng chứng độc lập, không gộp vào ngoại lệ83. Giữ toàn bộ hồ sơ cũ.

AC T001–T005 giữ các kiểm chứng G4 hiện hành; T006 chốt hồi quy hợp lệ kèm ngoại lệ đã duyệt và giới hạn proof in-process/mock servlet trên hai MySQL thật, không HTTP/browser E2E. S10 chi tiết W42/W47/selected0 giữ từ SQL hợp lệ không đổi production. Collation245/245, columns11/11; nguyên tắc tài nguyên profile5% lịch sử không tự nâng formal20% hay Gate0/A–E. Closeout chỉ đọc artifact, không Docker/DB/credential/DPAPI cũ. G3 và evidence gốc giữ nguyên byte theo baseline phiên, trừ append các báo cáo G4 được duyệt.
