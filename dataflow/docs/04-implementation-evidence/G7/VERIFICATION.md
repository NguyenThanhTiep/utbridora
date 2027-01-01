# FINAL-R1 — kiểm chứng hiện hành 01/01/2027

[Ma trận task/AC, số ca và giới hạn](G7_FINAL_R1_RESULTS.md). Proof mới là browser/HTTP/SQL hai backend/hai MySQL với dữ liệu synthetic; clock/canary và hai contract202/429 được tách riêng.

| Kiểm chứng | Kết quả mới |
|---|---|
| Frontend | 13 unit/contract; TypeScript app/tests; Vite442modules PASS, còn chunk530/612kB |
| Helper | 15 Python +2 Node redaction canary PASS |
| Hành trình thật | CREATE201 → UPDATE200 cùng report → submit/review → revision2/manual protection PASS_SCOPED |
| 202 thật | Refresh UNVERIFIED/fence, handoff COMMITTED/SYNC_PENDING, phục hồi004; một command/một report |
| ACK/idempotency | Scope mới, đóng phiên/login/004; replay200/khác payload409; một effect |
| Desktop | Chromium1366/1920, browser zoom100/125/150 thật và CSSzoom riêng, keyboard/contrast PASS_SCOPED |
| Guard | Tám probe chỉ đọc, sai owner/run/host/UUID/secret/truststore/cổng đều chặn đúng |
| Renewal | Duy Gateway v1→v2 apply/no-op; mới Gateway/lease/anchor apply/no-op/stale CAS PASS_SCOPED |
| Restart | Cùng ID/image/mount/cap/UUID; 242 native business tables và12DF không đổi, auth/audit chỉ tăng; DEMO_INPUT0output |
| Duy gốc | 245 native/12DF đối chiếu binary-safe; mọi business table giữ nguyên, auth/audit thêm nhưng không mất hàng; NEGATIVE securityVersion3/audit3 |
| Gói image | PASS_SCOPED export/load/FRESH:4image/36layer nén; tar734.744.576byte;5service healthy;74+3 migrations/no-op;E2E96,084giây, không build/pull app |

Runtime đầu kiểm gói: `g7-duy-20270101T050534Z-14c57b15`; auto rehearsal104,238giây, artifact `browser-rehearse-2027-01-01T05-17-15-429Z.json`. Các artifact còn lại được liệt kê trong checkpoint/manifest ignored của run. Build tại candidatefdb1dc60; hash toàn bộ build input trùng source cuối. Final helper được lấy lại bằng Git từ clone sạch và chạy phần bị ảnh hưởng, không chép private/cache.

Runtime image-bundle độc lập: `g7-duy-20270101T053635Z-e4bb0dd5`; source FRESHc94f8087, helper cuối09188725. Source Git bundle không chứa ignored files; mới hoàn toàn DB/UUID/CA/key/account/cache, default3scope và không fault profile. Setup-ready05:40:27UTC (khoảng232giây tính từ run-ID); native74/DF3 validate và lần hai0migration, failed0. Hành trình thứ hai96,084giây, artifact `browser-rehearse-2027-01-01T05-42-07-006Z.json`. Đây là lượt chạy lại trên bản cài khác, không cộng milestone thành test mới. Helper cuối chỉ thêm guard phiên bản Python và in tiến độ không buffer; build input/image vẫn trùng. Docker engine/image cache vẫn cùng máy; không nhận offline hoặc máy chủ dự án đã kiểm.

SHA256 của `g7-images.tar`: `bf0249143736644b7fdedd833ecacca4c87bbb60777f2f5c1c138365c9c6960b`. Gói local được bàn giao riêng theo manifest/checksum, không upload Git/registry/release. Source Git bundle/manifest được cập nhật sau commit tài liệu cuối, giữ cùng digest phần code đã kiểm và giữ image tar nguyên byte.

Post-apply lease đã bắt503 ở ROOT thử: signed timestamp cần UTC-Z và catalog mới cần provisioning/audit digest tương ứng. Đã sửa chỉ DEV helper/one-shot source (ngoài image build context), không đổi backend hoặc image. Transaction thiếu Clock trước ghi được giữ và đối soát CAS8→9/catalog3; Gateway001/refresh200 chạy lại đạt. Sau đó gia hạn REHEARSAL có output: CAS10→11/catalog2; no-op; browser feedback giữ revision2DRAFT/version6/manual marker, review1 trong history và khóa overwrite. `lease-business-preservation.json` chứng minh245native/12DF: chỉ session/audit Native thêm, DF chỉsource_connection/audit_log theo impact; snapshot/report_sync/work/evidence và mọi bảng còn lại không đổi. Các container thử được dừng mềm, giữ dữ liệu.

Giới hạn: 429 runtime NOT_RUN_BY_SCOPE (chỉ tạo ở ingestion private); Firefox/file-state/full matrix/manual QA còn chờ; Gate A/NiFi và PRE-C02 chưa được thay thế. Auto rehearsal có46Console errors từ API nền shell, zero uncaught/private/wrong-origin; xem danh sách cụ thể trong RESULTS. Không nhận full UX/Network PASS. Attempt đỏ được giữ, gồm lỗi cwd/lệnh kiểm và selector probe, rồi chạy lại đúng; không nới oracle.

---
## Lịch sử trước cập nhật hiện hành

> FINAL-R1 — 01/01/2027: C01–C07 hiện hành thay điều kiện chờ publish trước đây trong đúng scopeG7. Đã pin/bảo toàn source, backupprivate, gia hạn Gateway đến cậnloạitrừ2027-01-02T17:00:00Z (cuối02JanVN), CASv2/no-op/login001PASS; lease/anchor/builderDuykhôngđổi. Frontend13unit/contractPASS (11kếthừa+2môphỏng202/429),7renewalunit+2redactioncanary+real-authfixed-clockPASS. Launcher PowerShell/FRESH/RESUME/renew và packaging đang được kiểm từcandidate sạch; chưa nhận CLEAN_SOURCE_INSTALL/IMAGE_BUNDLE/AUTO_REHEARSAL choFINAL-R1 khi chưa cóartifact thực. ManualQA/rehearsalPENDING. Xem [OwnerQuickStart](G7_OWNER_QUICK_START.md). Phần dưới là lịch sử được giữ; privatepathsđược lọc khi đưa raGit.

# G7 — bảng bằng chứng hiện hành

Runtime local ignored: `dataflow/runtime/target/g7-duy-20270101T023718Z-5a621796/`. Tên từng attempt, hash và trạng thái ở `browser-evidence-index.json`; retries/oracle corrections không cộng thành test chức năng mới. Không QA thủ công/checklistX. [Implementation](G7_IMPLEMENTATION_REPORT.md) ghi flags và giới hạn.

| Mapping / phạm vi | Lớp và kết quả thực | Evidence |
|---|---|---|
| Source/DEV/migrations | SHA98paths;5ownedservices/TLS/UUID;native74+DF3validate/no-opPASS | intent/source-baseline/database-bindings/resume-runtime;`*-migration-resume01.log` |
| T001 FR012/027/029 UI001/003/008 API001/005 | Native context/2sources/evidence/scoped refresh200, real login/CSRF/cookiesPASS | browser-readiness, browser-desktop-check, browser-demo-readiness |
| T002 FR009–019/029 UI002–006/008 API002/003 | Resolve/exclude/PREVIEW5work10evidence/CONFIRM/CREATE/UPDATE +native readbackPASS | prior browser-to-draft/update; CREATE attempt đầu chỉ đến201, readback ở feedback/update sau |
| T002 Link/Restore/decision-only | UI Link/resolve/exclude/RESTORE ghi thật; snapshotDECISION_ONLY không handoff; restore giữhistoryPASS | browser-actions, browser-decision-only; DF audit MANUAL_LINKED/RESTORED/SNAPSHOT_CONFIRMED |
| T003 FR020–024 UI007/008 API004/008 | Native submit/review/revision2/manualedit; current2/historicalreview1 đúngPASSscoped | browser-mentor-review, native-manual, feedback; native-revision attemptFAILoracle200vs201 được readback xác nhậncommit, không replay |
| T004 NFR011/012 TC085/086 | Chromium2desktop/CSSzoom100/125/150/Tab+ShiftTab/modaltrap/errorfocus/Escape/focusreturn/nooverflowPASSscoped | browser-desktop-check +PNGs; source cuối compile/unitPASS |
| T004 contrast | Visible text3tabs, computedRGB/alpha compositing/settledstyles≥4.5PASSscoped | browser-contrast; đo ban đầu frame giữa transitionFAIL giữ |
| T005 TC034/036/037/061/065/084 subset | Real400UI giữ6proposal; 409two-tabs giữproposal;503UI giữproposal+invalidatepreview;401sessionrevokeclearUI | browser-decision-only/actions/outage/session-revoke |
| T005 wrongactor/scope/CSRF | Wrongstudent404, malformed400, nonMonday422, missingCSRF403; Mentorwrongreport/student-onlyDFdeny | browser-negative-read (browserfetch, khôngUIrenderingclaim), browser-mentor-negative |
| T005 lostACK/reopen/idempotency | ActualserverCREATE201, ACKdrop, close/relogin,004COMMITTED; replay200cùngreport/diffbody409; SQLoneeffectPASSscoped | browser-recovery FAILoracle201vsreplay200 +browser-recovery-resumePASS; source deliver()200replay; resume-effect-proof |
| Manual protection / native link | UI004MODIFIED/nativeprojection giữ, consent/update khóa; clickMởUTBridora đúngcurrentmanualrevision | browser-feedback/native-open |
| Demo setup | Student/Mentor2logins/context riêng,2sources/Mentor đúnggroup/nativeUI;0demooutputs | browser-demo-readiness; không là rehearsal7–10phút hoặc manualQA |
| Unit/compile/build | 11unit/contractPASS; app+testtscPASS; bundle442modulesPASS | unit-final-source.log; final-source-checks.json; Vitechunk>500kBwarning giữ |
| Preservation/effects | 245native/12DF fingerprint, repairinsert-only bảo toàn; nativeledger/DFaudit; exact scoped outputcounts | `*-fingerprint-*`, resume-effect-proof.json, final-preservation.json |

12action gốc đều có lượt UI thật tương ứng trong tập trên; không đồng nghĩa mọi AC/negativecase của từng action đã đủ. UPDATE là variant handoff, không đổi số12. Chưa đủfullT001–T005/GateC/G7.

NOT_RUN/PENDING: runtime202/429; đầy đủfile/CLEAN/nativeattachment/order cases; mọirevoke/TTL/session/unknowncommitvariant; allstates/Firefox/nativebrowserzoom/a11y certification; prolongedretention/load; mộtlượt demo7–10phút được đo và Duy QA. Unit429/error normalization chỉ là unit, không runtimePASS. GateA/NiFi frozen, C02metadataDEFERRED_BY_OWNER. T004/T005 giữ PARTIAL_DEPENDENCY_PENDING.

Browser success scopes có0uncaught/boundaryviolation trong phần đãassert; console vẫn có401prelogin/moduleoptional503/404 và failures dự kiến. Không tuyên bố mọiconsole sạch hoặc khôngcòn mọi defect. Không HAR/trace/cookie/sessiondump. Secret emission ở attempt route.fetch lỗiCA đã xử lý thu hồi synthetic sessions, xem report; không giá trị bí mật trong docs.

Failed setup/runner/oracle/UI evidence giữ riêng. Không xóa volume init01, không reset/drop/truncate/repair/clean/restore/FKbypass. Ledgerread/observercounts không thay toàn bộ các proof chưa thực hiện.
