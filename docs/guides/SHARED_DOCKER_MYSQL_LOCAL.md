# BE local và Docker dùng chung MySQL

Cấu hình máy phát triển ngày 14/11/2026, source main `f731320`.

Hai BE dùng cùng MySQL Docker và schema `utbridora`: BE Windows qua
`127.0.0.1:3307`, BE Docker qua `mysql:3306`. Workbench kết nối
`127.0.0.1:3307`, user `bridora`, mật khẩu hiện có trong `.env.local`.
Không dùng mật khẩu `root` của MySQL Windows cho kết nối này.

## Cách chạy

Mở Docker Desktop. Nếu stack chưa chạy, tại thư mục chứa `pom.xml`:

```powershell
.\run-local.cmd start
```

Khi stack đang healthy thì không cần chạy lại lệnh start. Giữ MySQL và BE Docker
chạy khi sử dụng cấu hình chung; dừng Docker sẽ ngắt DB của BE Windows.

Terminal BE, tại thư mục chứa `pom.xml`:

```powershell
.\run-mysql-local.ps1
```

Lệnh này gọi `run-mysql-docker.ps1`, dùng JDK 21, cổng 8080, T5 Flyway locations
đã xác minh từ DB thật. Mật khẩu được đọc trong bộ nhớ từ `.env.local`, không tạo
bản sao mật khẩu hoặc tài khoản mới. Seed/bootstrap và các worker nghiệp vụ trên
BE Windows đều tắt; BE Docker tiếp tục sở hữu các tác vụ nền.

Terminal FE:

```powershell
cd web-demo
npm ci
npm run dev -- --port 5173 --strictPort
```

Chỉ cần `npm ci` khi cài lần đầu hoặc lockfile thay đổi. Mở
`http://localhost:5173`. Giao diện Docker vẫn ở `http://localhost:8088`.

## Kho file và mail

Kho file tiếp tục ở volume Docker `utbridora-local_local_files`, giữ nguyên quyền
riêng tư của adapter Linux. NTFS bind mount đã bị loại vì không đáp ứng chmod/chown
của adapter; không hạ guard để vượt lỗi này.

FE local dùng cấu hình ignored `web-demo/.env.local`:

```properties
API_PROXY_TARGET=http://localhost:8080
API_FILE_PROXY_TARGET=http://localhost:8088
```

Các đường `/api/v1/files...` đi qua BE Docker; API nghiệp vụ còn lại đi qua BE
Windows. Cookie/session/CSRF dùng chung qua database, xác thực và kiểm tra quyền
file vẫn áp dụng. **Gọi API file trực tiếp tại cổng 8080 không được hỗ trợ trong
cấu hình này**; storage của BE Windows để trống và từ chối thao tác file.

Mailpit SMTP được bind riêng `127.0.0.1:1026`, giao diện hộp thư vẫn ở cổng 8026.
Không gửi email thử trong quá trình xác minh cấu hình.

## Cấu hình cũ và truy vết

`run-mysql-windows.ps1` giữ cách chạy cũ với MySQL Windows 3306,
`utbridora_dev`, cấu hình `.env.mysql-local`; DB này độc lập. Nếu chủ động quay về
cách cũ, FE phải đặt `API_FILE_PROXY_TARGET=http://localhost:8080` để không trộn
metadata của hai DB. Cấu hình dùng chung mặc định không nhập dữ liệu từ DB Windows.

Không commit/chia sẻ `.env.local`, `.env.mysql-docker`, `.env.mysql-local` hoặc
backup dữ liệu. Chưa commit/push các thay đổi dành riêng cho máy này. Backup,
kiểm tra runtime/proxy và quyết định kho file nằm tại
`D:\HKDN-TTTV-UTH\.work\shared-mysql-docker-20261114`.
