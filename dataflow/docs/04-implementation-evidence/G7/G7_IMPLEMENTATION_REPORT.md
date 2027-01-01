# FINAL-R1 — cập nhật hiện hành 01/01/2027

Đã hoàn thiện desktop và bộ Docker DEV trong phạm vi C01–C07. Xem [kết quả/AC/ca hoãn](G7_FINAL_R1_RESULTS.md) và [hướng dẫn chủ dự án](G7_OWNER_QUICK_START.md). Không sửa production backend, auth, ledger, writer, migration, G4/G5/G6 hoặc HANDOVER.

- Source và runtime thật đã kiểm theo phạm vi; T001/T004/T005 còn PARTIAL, T003 full/Gate C phụ thuộc Gate A/NiFi. G7_IMPLEMENTATION_COMPLETE=NO, FULL_G7_ACCEPTANCE=NO.
- Auto rehearsal 104,238 giây; CREATE/UPDATE cùng report, nộp, Mentor review, revision/history/manual protection và 202/lost ACK thật đạt. Manual rehearsal/QA vẫn PENDING.
- Gateway Duy CASv2 đã gia hạn đến cận loại trừ 2027-01-02T17:00:00Z; các hạn Duy khác giữ nguyên. Fresh/renewal và replay/CAS đã kiểm độc lập.
- Stop/resume giữ ID/image/mount/cap/UUID, output và key. 242 bảng nghiệp vụ Native và 12 bảng DF không đổi; chỉ thêm session/audit. DB Duy gốc cũng đã đọc đối chiếu: business nguyên vẹn, revoke NEGATIVE security_version3/audit3; dừng lại sau kiểm.
- Đã tạo image tar 734.744.576 byte, bốn image cho năm service, quét36 layer nén, config/history, không có secret của run. Nạp FRESH từ Git/image bundle đạt năm service/74+3 migrations và E2E thứ hai96,084giây; không build/pull app, default profile không bật fault probe. Xem VERIFICATION.
- Checkout cha/AGENTS và runtime AI giữ nguyên. Auto-review từng từ chối ca DB Duy vì nhầm ranh giới; sau khi đối chiếu quyền trực tiếp trong prompt và nhãn/UUID, ca đọc thu hẹp được duyệt và hoàn tất. Không truy vấn DB chủ dự án.
- Kiểm lease sau apply đã bắt503; đã sửa DEV UTC-Z và bổ sung CatalogProvisioningService/ROOT CAS, giữ pending transaction và Clock.systemUTC thật. Đọc lại Gateway ROOT lỗi đã PASS; lease trên scope có report/review giữ nguyên nội dung/history/manual guard. Fingerprint chỉ đổi source_connection/audit DF theo impact đã nêu. Tổng15Python và2canary; các lần lỗi/khắc phục được giữ trong RESULTS.

---
## Lịch sử trước cập nhật hiện hành

Các trạng thái bên dưới là checkpoint lịch sử; không dùng thay cho kết quả FINAL-R1 phía trên.

> FINAL-R1 — 01/01/2027: C01–C07 hiện hành thay điều kiện chờ publish trước đây trong đúng scopeG7. Đã pin/bảo toàn source, backupprivate, gia hạn Gateway đến cậnloạitrừ2027-01-02T17:00:00Z (cuối02JanVN), CASv2/no-op/login001PASS; lease/anchor/builderDuykhôngđổi. Frontend13unit/contractPASS (11kếthừa+2môphỏng202/429),7renewalunit+2redactioncanary+real-authfixed-clockPASS. Launcher PowerShell/FRESH/RESUME/renew và packaging đang được kiểm từcandidate sạch; chưa nhận CLEAN_SOURCE_INSTALL/IMAGE_BUNDLE/AUTO_REHEARSAL choFINAL-R1 khi chưa cóartifact thực. ManualQA/rehearsalPENDING. Xem [OwnerQuickStart](G7_OWNER_QUICK_START.md). Phần dưới là lịch sử được giữ; privatepathsđược lọc khi đưa raGit.

# G7 Dev Duy — báo cáo triển khai và kiểm chứng hiện hành

Cập nhật01/01/2027: đã tiếp tục theo attachment của Duy, sửa prerequisite Mentor và hoàn thiện thêm UI/kiểm thử thật. **G7 chưa đủ nghiệm thu toàn bộ.** Checkpoint PAUSED cũ được giữ làm lịch sử; điểm hiện hành là runtime `checkpoint.json`, [VERIFICATION](VERIFICATION.md) và block đầu root handoff.

Worktree `<REPO>`; branch `feature/utb-dataflow-g7-duy`; HEAD/bàn giao `31f129e69e739f1483acba1eeb09f8f86215aa06`, tree `1729bc690d6e3c5f2ce3be3023a7a9e362973344`. Origin đúng NguyenThanhTiep/utbridora. Mã mới còn modified/untracked; chưa stage/commit/push/PR/deploy. Root checkout AI giữ nguyên ngoài AGENTS.md desktop-only theo user.

| Tín hiệu | Trạng thái và phạm vi |
|---|---|
| SOURCE_COMPLETE | YES — 98/98 đường dẫn bàn giao; backend/migrations/POM/HANDOVER gốc không sửa |
| DEV_RUNTIME_VERIFIED | PASS_SCOPED — DEV riêng5service/2DB/TLS/guards/migration+browser; không là production/GateC |
| UI_API_DEMO_READY | CORE_SETUP_VERIFIED — hai login demo/2nguồn/Mentor scope đã kiểm; kịch bản7–10phút và launcher có sẵn, chưa rehearsal đủ thời gian hoặc QA thủ công |
| T001 | IMPLEMENTED_PARTIAL_ACCEPTANCE — context/2nguồn/3timestamps/table/drawer/scoped read/clear quyền; metadata C02 hoãn, chưa mọi state/mapping |
| T002 | IMPLEMENTED_SCOPED_RUNTIME —12action có handler và lượt UI thật; đủ full edge-case matrix chưa hoàn tất |
| T003 | CORE_API_BROWSER_PASS / PARTIAL_DEPENDENCY_PENDING — create/update/native submit/review/feedback/revision/history thật; actualNiFi/GateA thiếu |
| T004 | CHROMIUM_DESKTOP_SCOPED_PASS / PARTIAL_DEPENDENCY_PENDING —1366/1920/CSSzoom/Tab+ShiftTab/Escape/focus/error/contrast; chưa Firefox/nativebrowserzoom/full state matrix |
| T005 | PARTIAL_DEPENDENCY_PENDING —400/401/403/404/409/422/503,sessionrevoke/two-tab/lostACK/reopen/manualedit/decision-only có proof;202/429 và ca khác còn thiếu |
| G7_IMPLEMENTATION_COMPLETE | NO — còn mandatory cases/acceptance |
| GATE_C | BLOCKED_GATE_A_NIFI_FROZEN; GateB là bằng chứng kế thừa |
| FULL_G7_ACCEPTANCE | NO |

## Source và chức năng

DEV riêng `dataflow/dev/g7-duy`:5service, allowlisted build context, CA/cert/key mới, identities/accounts/mount riêng; datasource pin owner/run/schema/account/UUID/TLS VERIFY_IDENTITY. Native/DF không đọc DB nhau, app không có root/migrator credential. Chỉ frontend loopbackHTTPS19460. Native scheduler/worker/JDBC cleanup tách trước init trong DEV launcher; production policy/security/writer/ledger/algorithms không sửa.

Frontend: typed contracts/API/error+202 adapter, native current-case/week/session/CSRF, overview/evidence drawer, resolve/link/exclude/restore, PREVIEW/CONFIRM, explicit create/update, server command recovery, native link, current/revision/history/manual protection. G1 foundation giữ sau prop dành test. Shared tracked diff chỉ App.tsx, DataflowPage.tsx, dataflow.css, placements.ts, WorkspaceNavigation.tsx; phần mới ở module DataFlow/tests/viteDEV/dev/docs. [PR draft](G7_PR_DRAFT.md) chỉ là tài liệu, chưa tạo PR.

Các lỗi sửa từ browser evidence: Tab thoát modal; Escape không trả đúng opener do async/disabled; preview503 giữ preview/consent cũ khiến Confirm còn bật. Đã trapTab hai chiều, lưu opener trước request, xóa preview/consent khi bắt đầu tính mới và giữ proposal. Scope-invalid còn xóa lựa chọn context khỏi DOM. Giữ failed attempts, không nới timeout/threshold/guard để PASS.

## Runtime thật

Resume trùng39sourcehash checkpoint cũ và đúng5container/image/mount/cap. UUID native `a830dcbb-058d-11f2-9530-8e1c0535dc64`, DF `f5cd8fa2-058d-11f2-b344-6a173f596342`. Native74/DF3 validate PASS, resume migrate0/second0/failed0. Fresh migration không lặp. Volume native attempt02 dùng tiếp; init01 lỗi giữ nguyên.

Fixture input đi qua signed catalog dry-run/apply và ingestion thật, label LOCAL_FIXTURE_BUILDER_NOT_NIFI. Không seed snapshot/report/command. Lỗi interval synthetic Mentor được sửa bằng3assignment INSERT bổ sung REHEARSAL và3DEMO_INPUT, recipe fresh-seed dùng mốc thống nhất. Giữ mọi hàng cũ;245native rowdigests bảo toàn toàn bộ ở từng repair,12DF bảng không đổi. Guard production từ chối interval cũ là đúng; không sửa guard.

REHEARSAL: CREATE201/snapshot1 → UPDATE200 cùng report/snapshot2/native readback → native submit200 → Mentor review200 → native revision2(201) → native manualedit200 → DataFlow current2 không mang review1, history1 giữ review, MODIFIED khóa overwrite. Report `62007eb2-c898-4dcc-a68d-34f59c2b4dd1`, entityVersion6, current2DRAFT, revision1REVIEWED/version4, một review.

NEGATIVE: Link/resolve/excludeCONFIRM → tabkhác409 giữ proposal → RESTORECONFIRM → CREATE thật nhưng chặn riêng browserACK → đóng/relogin/reconcileCOMMITTED → explicit replay200 cùng report và differentbody409 → decision-onlyCONFIRM/handoffdisabled → RESTORE qua nghiệp vụ, giữ lịch sử. SQL ghi đúng1report/1CREATEcommand/1nativecreate+1DFhandoff effect, không duplicate trong ca đã đo. Demo scope vẫn0snapshot/command/report, Mentor prerequisite đã sửa; hai login/scope được kiểm setup, không tiêu thụ outputs.

Browser dùng login/CSRF thật, Secure+HttpOnly, cùng origin; không principal/cookie injection/session SQL. TLSCA/SAN/time/liveleaf và ngoại lệ đúng SPKI, server hops giữ CA+hostname. LostACK là request đi đến server thật qua NodeHTTPS có CA; chỉ ACK bị chặn, không fabricate/mock response. Kết quả replay200 được đối chiếu DataflowG6GatewayService.deliver, revision201 đối chiếu WeeklyReportController; failed runner oracles giữ, các effect đã commit được đọc lại, không lặp CREATE/revision để sửa test.

Một attempt Playwright route.fetch lỗi CA đã in ngoài ý muốn cookie/CSRF của **phiên synthetic NEGATIVE** ra lỗi công cụ. Đã thu hồi các phiên subject đó qua admin native API200; không chạm user/secret chủ dự án. Relay sau đó dùng CA rõ ràng và catch/scrub lỗi, không để route exception in header. Không tái lưu giá trị bí mật vào báo cáo/Git.

## Validation và giới hạn

11unit/contract PASS source cuối; app/test TypeScript compile PASS; Vite bundle442modules PASS (warning chunk>500kB hiện hữu). Chromium1366×768/1920×1080, CSSzoom100/125/150, keyboard/modal/error/Escape/focusreturn/nooverflow và actualcontextclose/relogin2commands PASS. Text contrast computed/composited trên ba vùng đang hiển thị≥4.5; chưa certification/fullstate/drawer/Firefox. HTTP negative probes phân biệt rõ với UIrendering; xem VERIFICATION và artifactindex.

Không có QA thủ công được Duy xác nhận, không đánh X checklist Downloads. Chưa đủ202/429 runtime, all file/CLEAN/order/nativeattachment cases, toàn bộ revoke/expiry/unknown-outcome variants, full state/a11y/browser matrix, retention/load và rehearsal trình bày7–10phút. Source public gateway không có đường429 thông thường ngoài ingestion admission; không gọi private ingestion từ browser hoặc tạo load G9 để ép kết quả. Các ca chưa chạy giữ NOT_RUN; unit429 parsing không thay runtime proof. C02 filename/excerpt/full decision history hoãn, không enrichment backend.

RAMR2 vẫn chỉ cảnh báo. Physical16,312,721,408byte/threshold815,636,071byte; final measurements trong runtime. Cap mỗiDB1GiB/native1536MiB/DF1024MiB/frontend768MiB; một browser/worker, build tuần tự, không NiFi/AI/provider. Không quan sát actualOOM trong các attempts; restart/health/exit được lưu, lỗiTLS/selector/oracle không gọi OOM. Một Codex, chỉ desktop, không mobile/tablet/viewport nhỏ.

Đọc [runbook demo](G7_DEMO_AND_OWNER_HANDOFF.md) để khởi động lại đúng5container giữ dữ liệu/hạn. Run này được dừng mềm khi bàn giao; trạng thái thực cuối ở `stop-runtime.json`. Credential02Jan03:00:57Z/lease03Jan/anchor08Jan; chưa CLIrenewal đã kiểm chứng, cần renewal cóversion/audit, không tựextend/xóa marker.
