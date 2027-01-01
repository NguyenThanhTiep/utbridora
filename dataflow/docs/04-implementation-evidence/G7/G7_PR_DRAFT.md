> FINAL-R1 — 01/01/2027: C01–C07 hiện hành thay điều kiện chờ publish trước đây trong đúng scopeG7. Đã pin/bảo toàn source, backupprivate, gia hạn Gateway đến cậnloạitrừ2027-01-02T17:00:00Z (cuối02JanVN), CASv2/no-op/login001PASS; lease/anchor/builderDuykhôngđổi. Frontend13unit/contractPASS (11kếthừa+2môphỏng202/429),7renewalunit+2redactioncanary+real-authfixed-clockPASS. Launcher PowerShell/FRESH/RESUME/renew và packaging đang được kiểm từcandidate sạch; chưa nhận CLEAN_SOURCE_INSTALL/IMAGE_BUNDLE/AUTO_REHEARSAL choFINAL-R1 khi chưa cóartifact thực. ManualQA/rehearsalPENDING. Xem [OwnerQuickStart](G7_OWNER_QUICK_START.md). Phần dưới là lịch sử được giữ; privatepathsđược lọc khi đưa raGit.

# Draft PR — chưa commit/push/tạo PR

Title: G7 desktop DataFlow workspace and isolated Duy DEV runtime

Base: `feature/utb-dataflow`; compare: `feature/utb-dataflow-g7-duy`. HEAD nền `31f129e69e739f1483acba1eeb09f8f86215aa06`; source mới còn local modified/untracked, GitHub compare chưa thể hiện thay đổi chưa publish.

Thay shell DataFlow bằng desktop workflow dùng native context/session/CSRF, đối soát2nguồn, quyết định/preview/confirm, create/update nháp cóguard, native navigation và feedback/recovery theo revision. Thêm DEV Docker riêng với owner/run/schema/UUID/TLS guards và input synthetic độc lập; giữ production backend/migrations/security/ledger/writer/POM.

Validation:11unit/contract;app/testTypeScript;VitebundlePASS. Native74/DF3migrationvalidate/no-op; actualbrowsercreate/update/submit/Mentorreview/revision/history/manualprotection;Link/Restore/decision-only;400/401/403/404/409/422/503;two-tabs/lostACK/reopen/idempotency;Chromium2desktop/CSSzoom/keyboard/contrastscoped. SQLledger/audit/fingerprint trongreport. Browserfailedattempts vàsourceoraclesđãđốichiếugiữ nguyênlịchsử.

Chưa đủfullG7/GateC:GateA/NiFifrozen,C02metadatahoãn,202/429runtimevàmandatorycasescònthiếu,Firefox/fullstate/filematrix/rehearsal7–10phút/manualQA. Khôngnângstatushay dùngmocknhậnruntimePASS. Scope/testlimitationschi tiết trongIMPLEMENTATION/VERIFICATION.
