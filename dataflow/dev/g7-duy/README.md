# G7 FINAL-R1 — Docker DEV tái tạo

Điểm vào: `g7-demo.ps1` hoặc wrapper `g7-demo.cmd` nếu terminal chặnps1. Đọc [QuickStart cho Windows](../../docs/04-implementation-evidence/G7/G7_OWNER_QUICK_START.md).

Từrootrepo: `& .\dataflow\dev\g7-duy\g7-demo.ps1 demo`. Các lệnh: doctor/setup/start/status/demo/renew/stop/rehearse. FRESH dùng3scope synthetic mới,2DB/CA/keys/UUIDs/credentials riêng; RESUME xác minh IDs/mounts/cap/UUID/hạn và khôngreseed. Chỉ frontendloopbackHTTPS, không8080. Cần Git/OpenSSL,DockerLinuxamd64,PowerShell,Python3.11+,Node24+ cho browser; không Java/Mavenhost. Thưmục có dấu cách được truyền như mộtargument.

Profilehữu hạn mới: credential24h/lease48h/anchor7d/cert14d/CA30d tính từlúccài. Không dùnghạnDuy làmdefault. `renew` mặc địnhdry-run, cầnđíchtimezone/expectedversion vàapplytườngminh. `-Kind gateway|lease|anchor` táchquyền/hạn; leasechọnmộtROOT,anchorchọnmộtpurpose. Khôngautoextend403/khôngrestorequyềnrevoked.

`-ColdBuild` dùng no-cache vàcacheMaven namespace mới để kiểmkhôngnhờcachecũ. `-TestFixtures` chỉ cho projectkiểmriêng: thêmACK/PENDINGscopes vàopt-inprobeG6cósẵn cóboundedpause trên đúngcommand/pendingcase; defaultdemo khôngbậtprobebean hoặcmountcontrol. KhôngthêmAPI/writer/ledgerpolicy. `browser.mjs rehearse` tựchạyliềnmạch qua2backend/2DB/loginthật, đo thời giankỹthuật, khôngsleepđểđủ7phút. Manualrehearsal/QA ghiPENDINGđếnkhixácnhận.

`package.py <thu_muc_moi>` xuấtimage-save+Gitbundlecommittedpublicsource/manifest/checksums; khôngruntime/private/volume/dump. Khôngpushimage/tar/registry/release. Source chỉ commit/push khi có chỉ thị; báo cáo tiến độ, bàn giao và kết quả kiểm chứng chỉ lưu local trong thư mục bị Git ignore. Khôngmerge/deploy.

Chỉdesktop1366/1920; mộtCodex; RAMR2 dưới5% chỉcảnhbáo, giữcap/serviceguards. G3/NiFi/G8–G10/AIprovider khôngthuộcscope. GateAthiếu nênfullGateC/G7chưaPASS; G7-PRE-C02metadata vẫnhoãn.

DEV networking uses four small subnets selected against current Docker networks and host IPv4 routes. The plan is pinned in the ignored run folder and passed as a Compose override. It preserves existing networks and never changes Docker daemon address pools. If the reserved 10.253.0.0/16 range overlaps every candidate, setup stops with a checkpoint for a local network plan; do not prune networks to continue. Windows needs Get-NetRoute; Linux needs iproute2. Recheck routing changes before resuming DEV.

For an isolated Windows Firefox check, set G7_BROWSER=firefox in the calling process before the browser command. The launcher downloads into that run cache and creates a new Firefox profile for every actor/context. firefox_trust.py imports only that run public CA using the bundled NSS library, reads SSL trust back, and never adopts a user profile or changes machine trust. TLS error ignoring is disabled. G7_DESKTOP_WIDTH accepts only 1366 or 1920 for complete rehearsal; capture pairs remain separate viewport evidence. Clear process overrides for the default Chromium demo. Browser profiles contain sessions and must stay in private storage.
