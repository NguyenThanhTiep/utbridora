# FINAL-R1 — mở demo và diễn tập desktop

Chủ dự án dùng [Quick Start](G7_OWNER_QUICK_START.md): clone vào thư mục mới, pin SHA40 được gửi sau publication, chạy `g7-demo.cmd demo`. `.ps1` trực tiếp bị policy mặc định Duy chặn; wrapper đã chạy thực và không đổi policy toàn máy. Hai phiên hiển thị student/Mentor đăng nhập thật, DEMO_INPUT không tự ghi.

Auto rehearsal đã chạy liền mạch **104,238giây**, không sleep kéo dài: 5work/10evidence → CREATE201 → UPDATE200 cùng report → nộp → Mentor review → revision/history → bảo vệ sửa tay. Đây là số đo kỹ thuật. **MANUAL_REHEARSAL=PENDING; MANUAL_DESKTOP_QA=PENDING**. Kịch bản8phút30giây bên dưới vẫn là timebox để Duy trình bày, không phải số đo đã xác nhận.

Bản cài mới cấp thời hạn finite theo lúc cài. Riêng Duy Gateway đã áp dụng CASv2 đến cận loại trừ03/01/2027 00:00:00+07:00 (2027-01-02T17:00:00Z), bao phủ hết02/01; lease03/01 và anchor08/01 giữ nguyên. Không dùng hạn/UUID/key Duy cho chủ dự án. Xem status trước buổi demo; renew cần dry-run/expected-version/apply rõ ràng.

Readiness hai vai trò, hai nguồn, Mentor đúng phạm vi và stop/resume đã kiểm. DB Duy/DEMO_INPUT gốc giữ nguyên. Còn cảnh báo API nền shell404/503 trên fixture tối thiểu; báo đúng khi trình bày. Firefox, ca file sâu,429 runtime và fullGateC chưa PASS. Xem [kết quả và phục hồi](G7_FINAL_R1_RESULTS.md), [QA desktop](G7_FINAL_R1_DESKTOP_QA.md).

---
## Kịch bản và checkpoint lịch sử

Những dòng hạn cũ/chưa có CLI/chưa commit trong phần sau là lịch sử; dùng trạng thái FINAL-R1 phía trên và Quick Start cho bản nhận mới.

> FINAL-R1 — 01/01/2027: C01–C07 hiện hành thay điều kiện chờ publish trước đây trong đúng scopeG7. Đã pin/bảo toàn source, backupprivate, gia hạn Gateway đến cậnloạitrừ2027-01-02T17:00:00Z (cuối02JanVN), CASv2/no-op/login001PASS; lease/anchor/builderDuykhôngđổi. Frontend13unit/contractPASS (11kếthừa+2môphỏng202/429),7renewalunit+2redactioncanary+real-authfixed-clockPASS. Launcher PowerShell/FRESH/RESUME/renew và packaging đang được kiểm từcandidate sạch; chưa nhận CLEAN_SOURCE_INSTALL/IMAGE_BUNDLE/AUTO_REHEARSAL choFINAL-R1 khi chưa cóartifact thực. ManualQA/rehearsalPENDING. Xem [OwnerQuickStart](G7_OWNER_QUICK_START.md). Phần dưới là lịch sử được giữ; privatepathsđược lọc khi đưa raGit.

# G7 — chạy demo desktop và bàn giao cho Duy

Core UI/API đã chạy thật; setup student/Mentor của DEMO_INPUT đã kiểm. **Chưa có một lượt trình bày7–10phút được đo hoặc QA thủ công do Duy xác nhận.** GateC/fullG7 chưa PASS. Runtime dừng mềm cuối phiên theo HANDOVER, giữ DB/volume/fixtures/evidence; xem `stop-runtime.json`/checkpoint hiện hành.

## Mở đúng DEV và browser

```powershell
Set-Location <REPO>
git status --short
python dataflow/dev/g7-duy/g7.py checkpoint
python dataflow/dev/g7-duy/resume.py
node dataflow/dev/g7-duy/browser.mjs demo
```

URL `https://localhost:19460`; launcher kiểm CA/SAN/time/liveleaf, browser giới hạn ngoại lệ đúngSPKI, hai cửa sổ/context đăng nhập thật tách student/Mentor **DEMO_INPUT**. Không tự CONFIRM/CREATE/submit/review. Không importtrustroot toànmáy hoặc trust-all. Chỉ desktop1366×768/1920×1080. Sourcegiữ cap, khôngmở8080/DBhostport/provider/NiFi.

DEMO_INPUT hiện0snapshot/command/report. Prerequisite Mentor thêm3assignment đúnginterval và bảo toànhàngcũ; login/readiness đã PASS. Chọn tuần28/12/2026 nếu ngày hiện tại đã sang tuầnkhác. Không lấy REHEARSAL/NEGATIVE đã cóoutput để chạy lạiCREATE từ đầu. Đã tiêu thụ demo thì giữ output và lập kế hoạchscope mới có authority/bindings đúng; không reset hoặc seed lại trên dữ liệu cũ.

## Kịch bản nói và thao tác — mục tiêu8phút30giây

| Mốc dự kiến | Thao tác và nội dung giải thích |
|---|---|
|0:00–0:45|Giới thiệu student đã login native, case/tuần đúng; đây là syntheticinputquaingestionthật LOCAL_FIXTURE_BUILDER, chưaNiFi/GateA.|
|0:45–1:35|Tổngquan2nguồn CSV/JSON, coverage và3timestamps; null là chưa xácminh. BấmLàmmớidữliệu.|
|1:35–2:35|Đốisoát: mởUTH42, lýdo/chọnIN_PROGRESS; loạiUTH47 với lýdo; drawerlocator/version, nêu metadata filename/excerpt cònhoãnC02.|
|2:35–3:20|PREVIEW:5work/10evidence/0nativefile; đọc3textfields, checkconsent vàCONFIRM snapshot1.|
|3:20–4:10|Chuyểnnháp, chờDELIVERED/đốisoát; MởUTBridora và xemnháp đúngcontent. Không nộptừDataFlow.|
|4:10–5:15|TrởDataFlow, resolveUTH42DONE/lýdo, PREVIEW/CONFIRM mới; Cậpnhậtphảnhồi, explicitconsent UPDATE đúngDRAFT; khôngghiđèmanual/sentstate.|
|5:15–6:10|Native student nộp; cửa sổMentor chọntabBáocáo→sinhviên→tuần, nhập/gửinhậnxét bằngquyềnnative.|
|6:10–7:05|StudentDataFlow Cậpnhậtphảnhồi:currentREVIEWED/reviewđúngrevision/history; receiptDRAFT cũ chỉlịchsử.|
|7:05–8:30|DùngREHEARSALđãcórevision2/manualmarkerđể chỉMODIFIED/khóaoverwrite vàhistoryreview1; dùngevidenceNEGATIVEđể giải thíchlostACK/reopen/replaymộteffect. Nếu mởtrực tiếpthì dùngaccount/scopeđó trongcontextmới, khôngđổiidentitybằngheaderbrowser.|

Đây là **timebox dự kiến**, không phải số đo rehearsal. Lượt demo thực tế cần ghi start/end/status từng bước vào evidence và Duy kiểm UI trực tiếp. Không kéo dài chờ giả để ép đủ7phút; không trình bày video/evidence hoặc unitmock thành liveNiFi/E2E. Các ca503/decision-only/401/two-tabs đã có artifact riêng, không phá demo đang có output để diễn lại mù.

## Nếu lỗi hoặc mất ACK

Giữ trạng thái, đọccommand001, bấmĐốisoátlệnhcũ/004; không coi timeout làrollback, không CREATE mới, không tựretrymutation. Chỉ đúngkey/binding/quyền/TTL/lượt và `retryEligible=true` mới gửi lại; committed thì chỉđọc. Có503trước preview:proposalgiữ nhưngpreview/consentcũ bịxóa, bấmXemtrướclại sauphụchồi. 401/403/404 xóapayload, xácthực/phạmvilại. Không dùngruntimechủdựán hoặc hạguard.

Nếu bước live chưa chạy được, nói rõ dùng sanitizedevidence nào, trạngthái nào chưa kiểm; không nhận fullG7PASS. 202/429runtimevàcácmandatorycasescònthiếu ghi ởVERIFICATION.

## Hạn, dừng và source

Run `g7-duy-20270101T023718Z-5a621796`; project `utb-dataflow-g7-duy-5a621796`. MaterialprivatecóACL dưới runtime ignored; launcher đọc local, khônginpassword/token/key/cookie. Credential02Jan2027 03:00:57Z, lease03Jan, anchor08Jan; kiểmthờigian/cert. Chưa córenewalCLIđãkiểmchứng: renewalrõversion/audit theoHANDOVER, khôngxóamarker/autoextend/chuẩnhoáhạnđểné403.

Đóngbrowser rồi chạy `python dataflow/dev/g7-duy/stop.py`. Chỉdừngđúng5ID/owner/run/UUID, giữmọivolume/schema/evidence/failedinit01. Khôngdown-v/prune/reset/clean/stash. R2RAMchỉcảnhbáo, giữcap vàbảomật.

Source tất cả cònlocalmodified/untracked tạiworktreeG7, HEAD31f129e6. [PRdraft](G7_PR_DRAFT.md) basefeature/utb-dataflow, comparefeature/utb-dataflow-g7-duy; chưacommit/push/PR/deploy. Chỉdesktop, mộtCodex, khôngG3/G8–G10. ĐọcDEV[README](../../../dev/g7-duy/README.md) vàrootAGENT_HANDOFF đểtiếp tục.
