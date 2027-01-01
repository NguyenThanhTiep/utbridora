# FINAL-R1 — Draft PR DataFlow G7 desktop và Docker DEV tái tạo

Base `feature/utb-dataflow`; head `feature/utb-dataflow-g7-duy`. Commit/push thường và Draft PR được C06 cho phép; không merge/deploy. SHA40 và URL PR được kiểm lại sau publication, không tự tham chiếu commit đang tạo trong file này.

Bổ sung workspace desktop DataFlow dùng session/CSRF thật: hai nguồn, quyết định, preview/confirm, CREATE/UPDATE có consent và bảo vệ sửa tay, Native navigation, feedback/revision/history và reconcile. Thêm bộ DEV năm service riêng, CA/UUID/owner guards, input synthetic qua ingestion thật, finite authority provisioning/renewal, wrapper Windows và image handoff local. Không sửa production auth/ledger/writer/schema/migration/G4/G5/G6.

Validation mới: 13 frontend unit/contract + TypeScript app/tests/Vite;15Python/2redaction canary; cold source install; auto rehearsal104,238giây;202/ACK/idempotency thật;Chromium2desktop/browserzoom100/125/150/keyboard/contrast;8guard checks;Gateway/lease/anchor renewal;restart/data preservation. Image tar4image/734.744.576byte đã nạp FRESH riêng:5service/74+3migrations và E2E96,084giây, không build/pull app. [Quick Start](G7_OWNER_QUICK_START.md), [Results/AC/ca hoãn](G7_FINAL_R1_RESULTS.md).

Draft vì Gate A/NiFi/PRE-C02, Firefox/file-state/full matrix, manual QA/rehearsal còn thiếu. Có cảnh báo404/503 của shell chung trên dữ liệu tối thiểu; không tuyên bố Console/Network sạch, fullG7/GateC hoặc máy chủ dự án đã được kiểm. Không upload image/DB/private/credential/backup/raw logs lên PR hoặc registry.

---
## Bản nháp và checkpoint lịch sử

> FINAL-R1 — 01/01/2027: C01–C07 hiện hành thay điều kiện chờ publish trước đây trong đúng scopeG7. Đã pin/bảo toàn source, backupprivate, gia hạn Gateway đến cậnloạitrừ2027-01-02T17:00:00Z (cuối02JanVN), CASv2/no-op/login001PASS; lease/anchor/builderDuykhôngđổi. Frontend13unit/contractPASS (11kếthừa+2môphỏng202/429),7renewalunit+2redactioncanary+real-authfixed-clockPASS. Launcher PowerShell/FRESH/RESUME/renew và packaging đang được kiểm từcandidate sạch; chưa nhận CLEAN_SOURCE_INSTALL/IMAGE_BUNDLE/AUTO_REHEARSAL choFINAL-R1 khi chưa cóartifact thực. ManualQA/rehearsalPENDING. Xem [OwnerQuickStart](G7_OWNER_QUICK_START.md). Phần dưới là lịch sử được giữ; privatepathsđược lọc khi đưa raGit.

# Draft PR — chưa commit/push/tạo PR

Title: G7 desktop DataFlow workspace and isolated Duy DEV runtime

Base: `feature/utb-dataflow`; compare: `feature/utb-dataflow-g7-duy`. HEAD nền `31f129e69e739f1483acba1eeb09f8f86215aa06`; source mới còn local modified/untracked, GitHub compare chưa thể hiện thay đổi chưa publish.

Thay shell DataFlow bằng desktop workflow dùng native context/session/CSRF, đối soát2nguồn, quyết định/preview/confirm, create/update nháp cóguard, native navigation và feedback/recovery theo revision. Thêm DEV Docker riêng với owner/run/schema/UUID/TLS guards và input synthetic độc lập; giữ production backend/migrations/security/ledger/writer/POM.

Validation:11unit/contract;app/testTypeScript;VitebundlePASS. Native74/DF3migrationvalidate/no-op; actualbrowsercreate/update/submit/Mentorreview/revision/history/manualprotection;Link/Restore/decision-only;400/401/403/404/409/422/503;two-tabs/lostACK/reopen/idempotency;Chromium2desktop/CSSzoom/keyboard/contrastscoped. SQLledger/audit/fingerprint trongreport. Browserfailedattempts vàsourceoraclesđãđốichiếugiữ nguyênlịchsử.

Chưa đủfullG7/GateC:GateA/NiFifrozen,C02metadatahoãn,202/429runtimevàmandatorycasescònthiếu,Firefox/fullstate/filematrix/rehearsal7–10phút/manualQA. Khôngnângstatushay dùngmocknhậnruntimePASS. Scope/testlimitationschi tiết trongIMPLEMENTATION/VERIFICATION.
