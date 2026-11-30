# Demo danh bạ trên nền 2.000 sinh viên

Phạm vi người dùng đã chấp thuận: ghép importer, giữ nền dataset, chuẩn bị 25 tổ chức VERIFIED **mô phỏng** và 10 PENDING trong môi trường riêng. Không reset database hiện hữu, không deploy/VPS, không tra cứu thuế LIVE, không gửi thư đến bên ngoài và không thay các Contract niêm phong.

## Mở demo riêng

Yêu cầu Windows PowerShell, JDK 21 (`JAVA_HOME` hoặc `PATH`), Node/npm và Docker Desktop ở chế độ Linux containers. Launcher dùng Maven Wrapper của repo và tự `npm ci` nếu chưa có frontend dependencies. Lần đầu cần Internet để tải dependencies/images. Tại thư mục repo vừa clone/pull:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-partner-demo.ps1
```

Launcher chỉ dùng Compose project `utbridora-partner-demo-20261130`, database/volume mới; không đọc `.env.local` đang dùng. Trên checkout mới, thông tin truy cập được sinh trong `.local-data/partner-demo-20261130/access.private.json` bên trong repo. `LOGIN.private.txt` cùng thư mục ghi tài khoản và mật khẩu dùng trên máy đó. Các file này bị Git ignore; không sao chép mật khẩu của máy người khác.

Worktree ban đầu có state riêng tại workspace thì launcher tiếp tục dùng state đó. Có thể chỉ rõ `-StateDirectory <duong-dan-state-rieng>`. Nếu đã có volume demo nhưng mất config, launcher dừng để yêu cầu khôi phục; không tự đổi mật khẩu hoặc reset volume. Nếu jar đã build đúng source hiện tại, thêm `-SkipBuild`; đã có dependencies có thể thêm `-Offline`. Kiểm công cụ mà không khởi động hoặc ghi dữ liệu: `powershell -ExecutionPolicy Bypass -File scripts/start-partner-demo.ps1 -CheckPrerequisites`.

## Dev đã có dữ liệu local

Nếu muốn **thay database dev cũ bằng bộ nền 2.000 sinh viên**, chạy tại repo:

```powershell
.\run-local.cmd reset-demo
```

Lệnh chỉ dành cho database dev trong Compose project/file env đã chọn. Nó build/preflight trước, backup SQL và cấu hình vào `.local-demo-backups/`, kiểm tra restore trong schema riêng, rồi mới thay dữ liệu; giữ volume tệp cũ để rollback. Nếu backup/restore verification thất bại thì không reset. Nếu import/khởi động/kiểm tra cuối thất bại sau reset thì thử khôi phục SQL, cấu hình và volume cũ; nếu rollback chưa xong phải giữ ứng dụng dừng và xử lý bằng backup. Không dùng trên production/VPS. Không chạy lệnh reset chỉ vì muốn mở danh bạ.

`reset-demo` nạp **bộ nền** (35 tổ chức PENDING), dùng mật khẩu `DEMO_PASSWORD` và Admin `BOOTSTRAP_ADMIN_PASSWORD` trong `.env.local` của máy dev, thường ở cổng 8088. Nó không tự tạo 25 publication/mandate/kết nối cho danh bạ.

Để demo **đầy đủ chức năng danh bạ mới** giống bộ ảnh, chạy launcher `start-partner-demo.ps1` ở trên: tạo một database riêng ở cổng 13379 và UI 15179, nạp lại cùng fixture nền rồi chuẩn bị 25 VERIFIED mô phỏng, 10 PENDING, 18 early/25 full và 4 connection. Có thể chạy trực tiếp launcher này dù đang có database dev cũ; không bắt buộc reset database cũ trước.

Mở [hướng dẫn demo từng chức năng](../handoff/partner-demo-dev-handoff-20261130/HUONG_DAN_DEMO_VA_BAN_GIAO_UI.html). Dữ liệu nền ở `src/main/resources/demo/dataset-20261128/`; kịch bản bổ sung và artwork trong `PartnerDemoBootstrap`/`PartnerDemoMedia` của source, không cần SQL dump hoặc mật khẩu của máy tác giả.

Theo dõi `.local-data/partner-demo-20261130/backend.log`. Chỉ mở khi có `PARTNER_DEMO_READY` hoặc `PARTNER_DEMO_ALREADY_PREPARED_NO_CHANGE`:

- Trang khách: `http://127.0.0.1:15179/mang-luoi-doi-tac`.
- Đăng nhập: `http://127.0.0.1:15179/dang-nhap`.
- Khám phá sớm: `/partners/discovery`.
- Danh bạ đầy đủ: `/partners/directory`, chọn tổ chức có mandate.
- Quản lý publication: `/partners/manage`.
- Kết nối: `/partners/connections`.

Địa chỉ từng vai trò và org ID nằm trong payload `ALL_DONE` của bảng riêng `partner_demo_steps`; bộ bàn giao xuất danh sách vai trò không kèm mật khẩu. Không sao chép mật khẩu vào ảnh, log hoặc tài liệu bàn giao.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-partner-demo.ps1 -Stop
```

Dừng chỉ các tiến trình demo có PID/command khớp và project riêng; giữ volumes. Không dùng `down -v` hoặc reset dữ liệu đang dùng.

## Dữ liệu và nguồn

Blob `dataset-v1.json.gz` và manifest gốc ngày 28/11 giữ nguyên bytes. Importer được mở rộng cho schema V49, vẫn kiểm khóa ngoại, checksum, receipt và từ chối database có dữ liệu khác. CLI `--partner-demo` chỉ cấp marker sở hữu khi chính nó tạo schema trống; không nhận một database đang có dữ liệu để tự sửa.

Tổng 2.080 tài khoản dataset và một Admin bootstrap; không sinh lại sinh viên hoặc đổi mật khẩu của họ. Trên schema demo này, provenance của 35 tổ chức được ghi DEMO. Bốn trường và 21 doanh nghiệp đi qua JOIN_REPRESENTATIVE, email proof mô phỏng, hai tệp minh chứng có nhãn, scanner, checklist ORG-DEMO-1 và quyết định của Admin độc lập. Mandate được cấp tường minh ba quyền partner. Mười tổ chức còn PENDING; một đại diện có bản nháp application để xem luồng chưa xác minh. Không trực tiếp UPDATE status để bỏ qua workflow.

25 publication bản đầy đủ, 18 publication cho khám phá sớm; các nhóm WEBSITE/EXPECTED_PLACES được lựa chọn riêng. Năm tổ chức tắt tiếp nhận. Có bốn cặp connection ở trạng thái PENDING, NEEDS_INFORMATION, ACCEPTED và DECLINED, được tạo bằng service hiện hành. Không tự sinh Cooperation hoặc Placement từ ACCEPTED.

Ảnh bìa/logo là artwork hình học nguyên bản có nhãn MÔ PHỎNG, không tải logo thật từ Internet. Danh mục `DEMO-SECTORS-1` và `DEMO-LOCATIONS-1` là danh mục minh họa có source label, không giả mapping chính thức. Các sự kiện thực tập hồi cứu của dataset không được chuyển thành thành tích mới. ACTIVITY không được chọn tự động; không tạo số lịch sử hoặc bằng chứng kích hoạt giả.

Proof được tiêu thụ qua service trong trình chuẩn bị demo riêng, token chỉ ở bộ nhớ. Nó không chứng minh người thật đã sở hữu hộp thư. Mail worker/campaign/AI và tax LIVE tắt ở cấu hình riêng; không sửa cờ môi trường đang dùng. Scanner là ClamAV thật với chữ ký thử vô hại, chỉ dùng file tổng hợp; không phải bộ antivirus dùng cho vận hành thật.

## Kiểm chứng

`PartnerDatasetDemoIT` dùng MySQL, Mailpit và ClamAV Testcontainers mới: nạp toàn bộ dataset, kiểm migration V49, số lượng, mật khẩu không đổi, mandate/publication/media, hai projection và replay không ghi thêm. `PartnerDemoGuardTest` kiểm scope/server không hợp lệ bị từ chối trước khi ghi. Kết quả và ảnh thực được ghi ở bộ bàn giao riêng; không suy thành QA PASS hoặc kiểm chứng môi trường production.

Bookmark, AI hỗ trợ, ranking và các metric hoãn vẫn ngoài phạm vi. Màn danh bạ sử dụng API đã chốt; việc thêm ảnh bìa vào card không mở rộng quyền đọc media.
