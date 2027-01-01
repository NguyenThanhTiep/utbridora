# FINAL-R1 — chủ dự án chạy G7 trên Windows

Đây là Docker DEV riêng, không deploy production và không dùng checkout AI. Chỉ desktop. Nguồn: `https://github.com/NguyenThanhTiep/utbridora.git`, branch `feature/utb-dataflow-g7-duy`; SHA40ký tự và DraftPR được gửi sau publication. Dùng đúng SHA đã gửi, không tự lấy main.

Điều kiện thực: Windowsx64, GitforWindows (kèmOpenSSL), DockerDesktop Linuxcontainers/Compose≥2, PowerShell5.1+, Python≥3.11 và Node≥24. Java/Maven/NodeVite/provisioning chạy trong image/CLIcontainer; không cần Java/Maven host. Browser launcher dùng Node/Playwright ở checkout riêng và tải Chromium khi chưa có. Cài lần đầu cần mạng tới nguồn công khai của Git/npm/Maven/Docker/Playwright. Không có quyền hoặc công cụ nào trên máy chủ dự án đã được kiểm trực tiếp.

Nếu thiếu Python/Node, lấy archiveportable từ [Python Windows](https://www.python.org/downloads/windows/) hoặc [Node.js](https://nodejs.org/en/download), đối chiếu SHA256 của họ rồi dùng `local-tools.ps1 -Archive <zip> -Sha256 <sha> -Tool python|node`; chỉ giải nén dưới runtimeignored và dùng PATH của terminal hiện tại. Pythonembeddable phải hỗ trợstdlib/ssl; Nodearchive cầnnpm. Không installer toàn máy, không đổiExecutionPolicy toànmáy. Doctor báo đúng phần thiếu; không giả thiết có cache/cert/PATH của Duy.

## Lấy source vào thư mục mới

```powershell
$ErrorActionPreference='Stop'
$sourceCommit='SHA_40_KY_TU_DUY_GUI'
if($sourceCommit -notmatch '^[a-f0-9]{40}$'){throw 'Dán SHA40 đã nhận trước khi chạy.'}
$demoDirectory=Join-Path $env:USERPROFILE 'utb-g7-demo'
if(Test-Path -LiteralPath $demoDirectory){throw 'Chọn thư mục mới; giữ checkout đang có.'}
git clone --branch feature/utb-dataflow-g7-duy https://github.com/NguyenThanhTiep/utbridora.git $demoDirectory
if($LASTEXITCODE -ne 0){throw 'Clone thất bại; không chuyển branch hoặc chạy trong checkout hiện tại.'}
Set-Location -LiteralPath $demoDirectory -ErrorAction Stop
git switch --detach $sourceCommit
if($LASTEXITCODE -ne 0){throw 'Không pin được SHA bàn giao; dừng tại đây.'}
.\dataflow\dev\g7-duy\g7-demo.cmd demo
```

Lệnh `.ps1` trực tiếp trên terminal Duy bị chặn bởi policy mặc định (ScriptsDisabled). Lệnh thực đã kiểm là **`.\dataflow\dev\g7-duy\g7-demo.cmd demo`**. Wrapper dùng RemoteSigned chỉ ở tiến trình PowerShell con, không đổi LocalMachine/CurrentUser hoặc vượt GroupPolicy. Không tắt TLS/CSRF/datasource guard. Nếu GroupPolicy vẫn chặn, giữ lỗi và làm theo chính sách máy.

Lệnh demo tự doctor → FRESH nếu chưa córun, hoặc RESUME đúngresources nếu đã có → mở hai cửa sổ đăng nhập thật student/Mentor riêng. FRESH dùng profileDEV hữu hạn: credential24giờ, lease48giờ, anchor7ngày, cert14ngày/CA30ngày tính từ lúc cài, không có ngày02/01 cố định cho máy mới. Intent được ghi trước tài nguyên; UUID/schema/CA/key/password mới, không dùng UUID/port/credential của Duy. Chỉ lần đầu mới seed input qua signedcatalog/ingestionthật, không seed output.

URL mặc định `https://localhost:19460`; nếu cổng thuộc hệ thống khác, chọncổngtrống19460–19500 và inURLthật. Không dùng8080. PrivateAPIs và haiDB không publishhost. Hai browsercontext táchcookie, TLS pin đúngleaf saukiểmCA/SAN/time; không importCAtoànmáy. Launcher không tự CONFIRM/CREATE/submit/review. Chọn tuần ghi trong fixture-intent nếu lịch hiện tại đã đổi tuần. Xem [kịch bản](G7_DEMO_AND_OWNER_HANDOFF.md).

## Trạng thái, gia hạn và dừng

```powershell
.\dataflow\dev\g7-duy\g7-demo.cmd status
.\dataflow\dev\g7-duy\g7-demo.cmd renew -Kind gateway -Until <UTC_CO_TIMEZONE> -ExpectedVersion <VERSION>
# Chỉ sau khi đã đọc dry-run:
.\dataflow\dev\g7-duy\g7-demo.cmd renew -Kind gateway -Until <UTC_CO_TIMEZONE> -ExpectedVersion <VERSION> -Apply
.\dataflow\dev\g7-duy\g7-demo.cmd stop
```

`renew -Kind lease -Root <ROOT_HIEN_HANH>` chọn đúng một ROOT; `renew -Kind anchor -Purpose SOURCE_OWNERSHIP|CATALOG|GATEWAY_GRANT` chọn mộtpurpose. Đíchphải được ownerchọn rõ, tương lai, trongquyềnCA/anchor/lease; CAS/audit/backupgiữlịchsử. Không auto-renew403, không bulkrenew, không xóa marker/FRESH đểnéhết hạn. Status in metadatahạn/cậnloạitrừ và phiênbản, không password/verifier/key.

Gia hạn lease phát hành thế hệ signed SOURCE/CATALOG mới ở UTC `Z`, rồi gọi đúng CatalogProvisioningService hiện hữu với ROOT CAS. Vì catalog có thế hệ mới, candidate/link version tăng một lần; snapshot/command/report/review cũ được giữ làm lịch sử và phải xem trước/xác nhận mới trước lần ghi tiếp theo. Dry-run nêu rõ impact này. Nếu bước provisioning thất bại, giữ transaction/audit và lỗi, không gọi FRESH hoặc tự sửa SQL/signed file; đối soát bước còn thiếu trước retry.

Nếu status có `pendingCatalog=true`, dùng đúng `pendingCatalogTransaction` và `version` của máy đang chạy: `python dataflow/dev/g7-duy/lease_catalog.py resume --transaction TEN_TU_STATUS --expected-version VERSION` để dry-run; thêm `--apply` sau khi đối chiếu ROOT/version. Công cụ gọi lại đúng CatalogProvisioningService bằng CAS hoặc xác nhận replay đã commit, không ký lại, đổi hạn/key hoặc seed. Hoàn tất transaction này trước gia hạn khác. Snapshot/command/report đã có vẫn được giữ. Bản thử cũ trước khi có tên transaction trong status cần đọc checkpoint private để xác định đúng folder, không chọn đoán.

Stop chỉ dừng đúngrun/IDs/owner/UUID, giữ haiDB/volume/key/report/history. Chạy demo lần hai là RESUME, không seed hoặc tạoDBtrùng. Scope đã tiêu thụ được giữ; dùng checkout/projectkiểmriêng và fixtureREHEARSALmới cho diễn tập, không xóa outputDEMO_INPUT. Tài khoản được tạo cục bộ trong privatecredentialfile cóACL; launcher sử dụng trongbộnhớ, không gửi mật khẩu qua chat/PR/log.

## Nạp gói image local

Gói không nằm trên GitHub/registry; người gửi cung cấp thư mục vàchecksum qua kênh được phép. Chỉ localpath trên máyDuy không có nghĩa người nhận đã nhậnfile. VerifySHA256SUMS/manifest trước load. Có `utbridora-g7.bundle` đểclone sourcecôngkhai tạiSHAđãghi; saucloneđặt origin về URLrepođúng. Dùng `load-images.ps1 -BundleDirectory <THU_MUC_GOI>` rồi từsourceđãpin chạy `g7-demo.cmd demo -Images <manifest.json_tuyet_doi>`. Không pull/buildapp nếu đủimageIDs khớp sourceDigest; hosttool/browserdependencies vẫn có thể cần mạng. Không tuyên bố offline khi chưa kiểm.

KhôngmergePR/deploy/AI/NiFi. G3/GateAđóngbăng nên fullGateC/G7chưaPASS. QA và rehearsal có người thuyết trình cần chủ dự án/Duy xác nhận thật; kết quả tự động ghi riêng.

Sau khi nhận gói riêng và chọn đúng thư mục đã nhận, có thể kiểm mọi file và nạp image như sau (không dùng đường dẫn máy Duy):

```powershell
$bundle=(Resolve-Path '.\g7-image-bundle').Path
Get-Content -LiteralPath (Join-Path $bundle 'SHA256SUMS.txt') | ForEach-Object {
  $expected,$name=$_ -split '  ',2
  $actual=(Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $bundle $name)).Hash
  if($actual -ne $expected){throw "Checksum mismatch: $name"}
}
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\dataflow\dev\g7-duy\load-images.ps1 -BundleDirectory $bundle
.\dataflow\dev\g7-duy\g7-demo.cmd demo -Images (Join-Path $bundle 'manifest.json')
```

Đường image đã nạp không build/pull app nếu đủ đúng ID; Python/Node/npm/Chromium vẫn là dependency host và có thể cần mạng. Gói Git source trong bundle có public templates/fixture/scripts qua repo; không chứa runtime/private. Không tuyên bố offline verified. Để diễn tập mới sau khi scope đã có output, giữ run hiện có và dùng một clone/thư mục mới để FRESH namespace riêng; dừng run cũ trước, không xóa DB hoặc marker để làm sạch.

## Tài khoản và tuần

Launcher tự đăng nhập hai vai trò bằng tài khoản synthetic mới. Nếu cần đăng nhập bằng tay, đọc `g7-duy-active.json` trong `dataflow/runtime/target`, rồi mở cục bộ `fixture-intent.json` của run để lấy email/tuần và file `private/credentials.json` để xem mật khẩu đúng vai trò. Đây là dữ liệu riêng trên chính máy chạy; không gửi file, chụp mật khẩu hoặc đưa vào Git/chat. Không dùng tài khoản chủ dự án có sẵn. Chọn scope DEMO_INPUT cho trình diễn; REHEARSAL dành cho kiểm tự động đã ghi output.

Đã kiểm wrapper trong clone có dấu cách, build lạnh, hai phiên hiển thị và gọi lại không tự ghi. Kiểm tự động mở rồi đóng browser riêng bằng cờ smoke; khi người dùng chạy bình thường, browser giữ mở. Chưa xác nhận trực tiếp máy chủ dự án. Một số API nền của shell chung thiếu dữ liệu synthetic (thông báo/hồ sơ/partner) còn trả 404/503 và hiển thị cảnh báo phạm vi; luồng DataFlow và Native report/Mentor đã chạy được. Không nhận Console/Network toàn ứng dụng là sạch.
