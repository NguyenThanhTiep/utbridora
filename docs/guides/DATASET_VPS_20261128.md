# Chuyển VPS sang bộ dữ liệu mới

Quy trình này thay dữ liệu bằng bộ 2.000 sinh viên qua **volume MySQL mới và volume tệp trống**. Volume cũ không bị xóa hoặc gắn vào ứng dụng mới. Image backend/frontend/MySQL được giữ đúng ID đang chạy; script chỉ hỗ trợ backend V44 có SHA-256 đã đối chiếu trong mã. SSH, domain, proxy, scanner và model không được cấu hình lại.

## Chuẩn bị gói và cấu hình riêng

Chuyển gói importer bổ sung lên `/home/utbadmin/` bằng SCP với tài khoản `utbadmin` và dedicated key hiện có. Không dùng root SSH/SCP. Giải nén thành `/home/utbadmin/utbridora-dataset-importer-20261128/`; đối chiếu SHA-256 của gói và `importer.jar` với manifest phát hành trước khi chạy.

Sao chép `source/scripts/dataset-20261128/vps-config.example.json` thành cấu hình riêng ở `/home/utbadmin/dataset-vps.private.json`; đặt quyền 600. Điền toàn bộ đường dẫn tuyệt đối và thông tin sau:

- `composeArgs`: project, env và **đầy đủ các file Compose đang dùng** trên VPS, theo đúng thứ tự. Lấy project/config files từ labels của container backend hiện tại; đối chiếu với lệnh vận hành đang dùng. Không lấy file staging mẫu thay cho cấu hình runtime.
- `stateDir`: một thư mục mới, ví dụ `/var/lib/utbridora-dataset-20261128/run-01`. Mỗi lần chuẩn bị dùng thư mục khác; kết quả cũ không bị ghi đè.
- `importerJar`, `manifest`, `importerJarSha256`: trỏ đúng JAR và manifest trong gói bổ sung.
- `gmailBase`: Gmail thật bạn kiểm soát, không có phần `+alias`.
- `demoPassword`: mật khẩu mới cho 2.080 tài khoản tổng hợp; `adminEmail` và `adminPassword`: ADMIN kỹ thuật riêng, không trùng alias dataset. Dùng mật khẩu khác nhau và đạt chính sách hiện hành.

Không commit cấu hình, Gmail hoặc mật khẩu. Python 3.10 trở lên và Docker Compose có `config --format json` phải sẵn có. Script dùng image đã có với `--pull=never`; cần ít nhất 6 GiB RAM còn khả dụng và 5 GiB dung lượng trống, cộng đủ chỗ cho SQL và tệp riêng tư thực tế. Tắt công việc bảo trì/deploy khác trong lúc thực hiện.

## Kiểm tra và nạp vào volume riêng

Trong terminal VPS đã đăng nhập bằng `utbadmin`:

```bash
chmod 600 /home/utbadmin/dataset-vps.private.json
SCRIPT=/home/utbadmin/utbridora-dataset-importer-20261128/source/scripts/dataset-20261128/vps_dataset.py
CONFIG=/home/utbadmin/dataset-vps.private.json
sudo python3 "$SCRIPT" plan --config "$CONFIG"
sudo python3 "$SCRIPT" prepare --config "$CONFIG"
```

`plan` chỉ đọc metadata. `prepare` kiểm tra backend JAR, tạo network nội bộ không mở cổng, MySQL 2 GiB/2 CPU và job Java 3 GiB/2 CPU. Job chạy UID 10001, root filesystem chỉ đọc, không khởi động HTTP/SMTP/worker. Nó migrate database trống, nạp bộ mới và đối chiếu đủ 58 bảng. Gmail được gắn khi import; không có thư kích hoạt.

Trong phần backup, script dừng frontend/backend cũ, kiểm tra không còn client kết nối database, dump SQL, sao lưu tệp riêng tư và cấu hình. Nó restore SQL cũ vào schema kiểm tra trên MySQL mới rồi so số bảng/số dòng. Sau đó khởi động lại hai container cũ. **Bước này có gián đoạn ứng dụng**; website vẫn dùng dữ liệu cũ cho đến bước chuyển bên dưới.

Chỉ tiếp tục khi nhận `READY_NOT_APPLIED`. Nếu lỗi, giữ nguyên state và tài nguyên để rà soát; không xóa marker rồi chạy lại. Một số lỗi có thể để MySQL thử nghiệm dừng; script không tự tiếp tục một lần chuẩn bị chưa hoàn tất.

## Chuyển ứng dụng sang dữ liệu mới

Sau khi rà cấu hình và kiểm tra các giới hạn nghiệp vụ trong [hướng dẫn dataset](DATASET_20261128.md#giới-hạn-ảnh-hưởng-đến-việc-test):

```bash
sudo python3 "$SCRIPT" apply --config "$CONFIG" --replace-all-data
```

Lệnh dừng frontend/backend, tạo **backup mới tại thời điểm chuyển**, restore thử lần nữa rồi dừng MySQL ứng viên để nhả volume. Compose thay container MySQL/backend/frontend với đúng image cũ, gắn hai volume mới, bootstrap ADMIN và chờ healthcheck. Cuối cùng script kiểm tra 2.081 tài khoản, toàn bộ số lượng fixture, receipt mới và tên volume thực tế. Thành công trả `APPLIED_NEW_DATASET`.

Các session, token, outbox và tệp cũ không được sao chép sang database/volume mới. Người dùng phải đăng nhập lại bằng tài khoản mới. Nếu kiểm tra sau chuyển thất bại, script thử quay lại volume và cấu hình cũ. Nếu rollback cũng thất bại, nó dừng frontend/backend và ghi `ROLLBACK_REQUIRED_KEEP_ALL_VOLUMES`; giữ các volume và backup, không chạy `down -v`.

## Giữ bộ mới cho các lần vận hành sau

Khi trạng thái là `APPLIED_NEW_DATASET`, luôn dùng wrapper trong `stateDir`:

```bash
sudo /var/lib/utbridora-dataset-20261128/run-01/compose-new-dataset.sh ps
sudo /var/lib/utbridora-dataset-20261128/run-01/compose-new-dataset.sh logs --tail=100 backend
sudo /var/lib/utbridora-dataset-20261128/run-01/compose-new-dataset.sh up -d --no-build --pull never
```

Wrapper giữ các file runtime cũ cộng `cutover.compose.private.json`, trong đó volume mới và image hiện tại được chỉ định rõ. Cập nhật các quy trình deploy/service quản lý Compose để dùng cùng override này. Chạy lại lệnh Compose cũ thiếu override có thể gắn lại volume cũ. Không đổi project name, không dùng script reset local và không chạy gói seed cũ trên VPS.

Lưu ý override đang pin image cũ để bảo toàn ứng dụng trong lần thay dữ liệu này. Khi nâng cấp ứng dụng về sau, phải rà và cập nhật pin image có chủ đích, vẫn giữ ánh xạ volume mới.

## Khôi phục bộ cũ khi cần

```bash
sudo python3 "$SCRIPT" rollback --config "$CONFIG" --restore-old-data
```

Rollback dừng ứng dụng, dùng `rollback.compose.private.json` để gắn lại volume và image trước chuyển. Nó không merge các thay đổi đã phát sinh trong bộ mới. Kết quả `ROLLED_BACK_TO_OLD_DATASET` có nghĩa dữ liệu cũ đã được khôi phục có chủ đích; wrapper của bộ mới sẽ từ chối chạy.

Backup SQL/tệp/cấu hình và thông tin tài nguyên được giữ trong `stateDir`, chỉ root truy cập. Kết quả restore là kiểm tra cấu trúc và số dòng, không thay cho diễn tập khôi phục toàn bộ ứng dụng. Gói này đã được kiểm tra importer trên MySQL riêng; quy trình đổi volume VPS cần được thực thi và xác nhận trên VPS, không suy từ bằng chứng kiểm thử local.
