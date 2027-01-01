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
