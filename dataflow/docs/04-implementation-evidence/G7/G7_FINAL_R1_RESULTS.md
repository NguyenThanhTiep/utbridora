# G7 FINAL-R1 — kết quả và giới hạn, 01/01/2027

Đây là kết quả mới của một Codex trên máy Duy, chỉ desktop. Hướng dẫn người nhận: [Owner Quick Start](G7_OWNER_QUICK_START.md). C01–C07 của FINAL-R1 cho phép đóng gói, commit G7, push thường và Draft PR; không merge hoặc deploy. G7-PRE-C02 về metadata vẫn hoãn.

| Mục | Kết quả có bằng chứng | Giới hạn |
|---|---|---|
| SOURCE_COMPLETE | YES: UI, DEV, fixture, renewal, kiểm gói và tài liệu | Không đồng nghĩa hoàn tất mọi AC |
| DEV_RUNTIME_VERIFIED | PASS_SCOPED: Native/Gateway, DF, hai MySQL, frontend HTTPS thật | Dữ liệu synthetic, không NiFi |
| T001 | PARTIAL: context/tuần/2 nguồn/coverage/view/drawer | Metadata filename/excerpt/history phụ thuộc PRE-C02 |
| T002 | PASS_SCOPED: 12 thao tác, CREATE/UPDATE có điều kiện, refresh/reconcile | Không nhận full ma trận AC/file-state |
| T003 | PASS_SCOPED_LOCAL_FIXTURE_E2E | Full T003 và Gate C phụ thuộc Gate A/NiFi thật |
| T004 | PARTIAL: Chromium, hai desktop, zoom trình duyệt thật, keyboard/contrast | Firefox và QA thủ công còn chờ |
| T005 | PARTIAL: lỗi/quyền, stale CAS, lost ACK và 202 thật | 429 runtime và ma trận sâu còn giới hạn bên dưới |
| UI_API_DEMO_READY | YES_SCOPED_WITH_KNOWN_SHELL_WARNINGS | Có API nền shell trả 404/503 |
| AUTO_REHEARSAL | PASS_SCOPED, **104,238 giây**, không chèn chờ để đủ giờ | Thời gian tự động, không phải thời gian thuyết trình |
| MANUAL_REHEARSAL / MANUAL_DESKTOP_QA | PENDING / PENDING | Không tự đánh dấu thay Duy |
| CLEAN_SOURCE_INSTALL | PASS_SCOPED trên máy Duy, clone có dấu cách | Máy Windows thứ hai chưa kiểm |
| DOCKER_PACKAGE_READY | YES_SCOPED: source build và image load/FRESH đã chạy | Cần host prerequisites thật |
| IMAGE_BUNDLE | PASS_SCOPED_EXPORT_LOAD_FRESH_E2E | Bốn image, giữ engine/cache cùng máy; OFFLINE_VERIFIED=NO |
| RESTART_PRESERVATION | PASS_SCOPED | Đúng run/IDs/image/mount/cap/UUID, không reseed |
| OWNER_MACHINE_VERIFIED | NO | Chưa truy cập hoặc deploy máy chủ dự án |
| G7_IMPLEMENTATION_COMPLETE / FULL_G7_ACCEPTANCE | NO / NO | AC còn mở và dependency chưa được nghiệm thu |
| GATE_C | BLOCKED_GATE_A_NIFI | Không thay Gate A bằng fixture |

## Nguồn, môi trường và cài sạch

Mốc bàn giao là `31f129e69e739f1483acba1eeb09f8f86215aa06`. Clone kiểm gói bắt đầu tại candidate `fdb1dc6084b94e83296084cf592f3f9ad0905304`, build ba image tuần tự với no-cache và namespace Maven mới. Run kiểm là `g7-duy-20270101T050534Z-14c57b15`, hoàn tất setup lúc 05:14:00 UTC. Khoảng run-ID lúc 05:05:34 đến setup-ready là khoảng **506 giây**; riêng thời gian từ intent được ghi 05:06:07 đến ready là khoảng 473 giây. Tải dependency/browser và thời gian trình diễn được đo riêng.

Không chép ignored/private/dependency từ worktree Duy. Hai DB, UUID, CA, key, credential, namespace, network và mount mới; Docker engine và base image công khai vẫn cùng máy Duy. Browser có npm/cache Chromium riêng. Các commit tiếp theo chỉ sửa helper/test/tài liệu; tất cả file trong manifest build context được hash lại và trùng bản đã build. Không tráo image của runtime Duy. Final code được kiểm qua clone sạch, không nhận đã kiểm máy chủ dự án hay offline.

Lệnh `.ps1` trực tiếp bị ScriptsDisabled trên terminal mặc định của Duy. Wrapper `g7-demo.cmd` dùng RemoteSigned chỉ trong tiến trình con đã chạy thực: FRESH/build lạnh, start/resume, demo hai phiên hiển thị, status/renew/stop. Smoke tự đóng đúng browser sau khi hai vai trò đã đăng nhập; chạy demo bình thường giữ browser mở. Điều kiện host thật: Git/OpenSSL, Docker Linux amd64/Compose, PowerShell, Python 3.11+, Node 24+; không cần Java/Maven host.

Gói image đã load và FRESH ở clone thứ hai có dấu cách, run `g7-duy-20270101T053635Z-e4bb0dd5`: năm service healthy, UUID/CA/key/account mới, native74/DF3 migrations, lần hai no-op/failed0, không build/pull app và không bật fault profile. Setup khoảng232giây từ run-ID đến ready. Lượt E2E thứ hai **96,084giây**, artifact `browser-rehearse-2027-01-01T05-42-07-006Z.json`, là lượt chạy lại chứ không cộng thành AC/test mới. Host helper cuối bổ sung kiểm Python3.11+ và xuất tiến độ ngay, đã chạy trong clone; hash toàn bộ image build input không đổi. Image tar734.744.576byte, SHA256`bf0249143736644b7fdedd833ecacca4c87bbb60777f2f5c1c138365c9c6960b`. Không có image/volume/runtime/credential được gửi lên GitHub.

## Hành trình và bằng chứng mới

Lượt liền mạch thực hiện quyết định từ CSV/JSON qua signed catalog/ingestion thật, PREVIEW 5 công việc/10 minh chứng, CONFIRM, CREATE 201, native readback, CONFIRM mới, UPDATE 200 cùng report, submit 200, Mentor được phân công review 200, feedback REVIEWED revision 1, tạo revision 2, sửa tay và MODIFIED khóa overwrite. Revision 2 không nhận review của revision 1; history giữ review cũ. Bằng chứng: `browser-rehearse-2027-01-01T05-17-15-429Z.json` và sáu ảnh mốc trong runtime ignored. Input được ghi rõ **LOCAL_FIXTURE_BUILDER_NOT_NIFI**.

Scope ACK_REHEARSAL mới: Link/resolve/exclude/RESTORE, hai tab stale409, native commit thật rồi cắt ACK, đóng phiên/đăng nhập lại/004, replay cùng key 200, khác body409, một effect. Scope PENDING_REHEARSAL mới với profile test opt-in: seam G6 có sẵn giữ transaction bounded trước commit; 004 trả202 UNVERIFIED và không cho retry; tắt đúng DF của run trước giao nhận, native commit trả202 COMMITTED; phục hồi DF rồi004 xác nhận một command/một report. Default demo không bật probe, không mount control và không có endpoint mới.

Chromium hai desktop 1366×768/1920×1080: `chrome.tabs.setZoom/getZoom` xác nhận 100/125/150%, devicePixelRatio đổi đúng, CSS zoom=1 và không tràn ngang. CSS zoom của ca cũ được ghi riêng. Keyboard Tab/ShiftTab/Escape/trả focus, drawer/error và contrast văn bản ≥4,5:1 đã chạy tự động. Không suy QA thủ công từ ảnh.

Đã giữ attempt đỏ của selector trùng h1/h2 rồi sửa chỉ selector probe và chạy lại; không nới assertion. Một lượt unit từ cwd sai và lệnh Vite sai option thất bại; chạy lại đúng `web-demo` bằng npm script đạt. Kết quả cuối: **13 frontend unit/contract** (11 kế thừa chạy lại + 2 mô phỏng 202/429 có nhãn), TypeScript app/tests và Vite build 442 modules đạt. Vẫn có chunk lớn khoảng 530/612 kB. **15 Python** gồm 7 authority, 3 fixture thời gian/idempotence, 3 scanner và 2 hồi quy signed lease; **2 Node redaction canary** đạt. Clock probe gọi authenticator thật với clock cô lập kiểm giây/nanogiây cuối hợp lệ, cận đầu hết hạn bị từ chối; không phải proof thời gian live.

Tám guard configuration/read-only probe đạt: kết nối đúng, sai owner/run/host/UUID, thiếu secret, truststore không hợp lệ và cổng bận. Không ghi SQL nghiệp vụ. Bản cài mới dùng finite DEV profile theo lúc cài; không hardcode hạn hoặc UUID Duy. Fixture mới chuẩn hóa capture/event theo thời gian thật của tuần Việt Nam; input đã có trên Duy giữ nguyên byte, không viết lại lịch sử.

## Credential và provisioning

Gateway Duy đã dry-run/apply CAS v1→v2, reload đúng DF container, login/session/001 và no-op sau apply đạt. Trước: **02/01/2027 10:00:57 +07:00 = 2027-01-02T03:00:57Z**. Sau: cận loại trừ **03/01/2027 00:00:00 +07:00 = 2027-01-02T17:00:00Z**, bao phủ hết giây 23:59:59 ngày02/01 và từ mốc đó từ chối. Không đổi clock, key hoặc scope bốn operations Gateway; không cấp ingestion.

Giữ riêng lease Duy **03/01/2027 10:00:57 +07:00 / 03:00:57Z** và anchor **08/01/2027 10:00:57 +07:00 / 03:00:57Z**. Builder cũ **02/01/2027 10:00:57 +07:00** không gia hạn. Không tự kéo dài toàn bộ chuỗi. Trên runtime kiểm mới đã dry-run/apply độc lập Gateway, lease đúng một ROOT và anchor đúng một purpose, giữ key/scope, ký/version/CAS/archive/audit; no-op và stale version bị từ chối. Không coi unit clock là proof live.

Kiểm đọc lại sau lease đã bắt được503 dù apply/reload thành công. Hai lỗi DEV: timestamp signed dùng offset `+00:00` trong khi hợp đồng yêu cầu UTC `Z`, và catalog thế hệ mới chưa đi qua CatalogProvisioningService để đồng bộ audit/digest. Đã sửa chuẩn hóa UTC-Z, ký phiên bản tăng giữ evidenceId/body/scope, rồi gọi đúng provisioning service hiện hữu với ROOT CAS; không sửa thuật toán G4, không SQL cập nhật tay hoặc seed. CLI one-shot bổ sung Clock.systemUTC thật và lọc one-off khỏi service thường trú. Lỗi thiếu Clock trước khi ghi được giữ thành pending transaction; dry-run đối chiếu ROOT8→8, apply hợp lệ đưa catalog3/ROOT9 và giữ6work, không đổi thêm hạn/key. Có CLI resume riêng đối soát/replay, không publish signed lại để che lỗi. Gateway001/refresh200 của ROOT lỗi đã chạy lại đạt (`browser-readiness-2027-01-01T05-55-15-969Z.json`).

Lease gia hạn có impact rõ trong dry-run: catalog mới làm candidate/link version tăng một lần, cần xem trước/xác nhận mới trước ghi tiếp; snapshot/command/report/review cũ được giữ nguyên. Bước kiểm trên REHEARSAL đã có output dùng ROOT CAS10→11/catalog2, không chạy lại CREATE hoặc INSERT fixture. Fingerprint/readback chi tiết của lần này trong `FINAL-R1/lease-business-preservation.json`; áp dụng vẫn yêu cầu kiểm nghiệp vụ sau reload, không nhận apply thành runtime PASS.

## Các phần hoãn theo C05 và việc cần xác nhận

- **429 runtime NOT_RUN_BY_SCOPE**: nơi tạo429 tìm thấy là `IngestionAdmission` private; Gateway có adapter chuyển429, nhưng không có điều kiện công khai phù hợp để ép429 mà không tạo tải/mở private endpoint. Unit mô phỏng kiểm retry delay và không tự retry; không nhận runtime PASS.
- **Firefox NOT_RUN**: không có Firefox trong hai đường cài chuẩn hoặc công cụ NSS local cho profile tin đúng CA riêng. Không dùng ignoreHTTPS/trust-all hoặc import CA hệ thống để chạy qua. Chromium desktop là browser demo đã kiểm.
- **File PENDING/CLEAN/order runtime đầy đủ, review đến trễ, lịch sử TTL/attempt/fence sâu và ma trận lỗi/quyền toàn bộ** còn PARTIAL/NOT_RUN. Chưa có proof CLEAN nên giữ FILE_NOT_CLEAN; demo chính không có tệp Native. So sánh ba trường/thứ tự file có unit proof riêng, không thay bằng kết luận runtime.
- **PRE-C02 metadata và Gate A/NiFi** vẫn phụ thuộc quyết định/hệ thống ngoài G7; không sửa API001/005, production schema, auth, ledger, writer hoặc G4/G5/G6 để lấy PASS.
- **CR FINAL-R1-SHELL-001 — OPEN, ngoài phạm vi G7**: auto rehearsal ghi 46 Console errors, không có uncaught error hoặc gọi API sai origin/private. Có401 trước login,404 notifications/academic profile/case theo vai trò,503 partner eligibility/directory/media và một409 CSRF đã phục hồi. Tái hiện: FRESH profile tối thiểu → đăng nhập student/Mentor → mở DataFlow/Native report, xem Network của các endpoint trên. Cần điều tra prerequisite/cách hiển thị cảnh báo ở shell chung trong tác vụ riêng; chưa kết luận nguyên nhân backend. Không gọi Console/Network toàn ứng dụng là sạch hoặc mở rộng seed toàn bộ nghiệp vụ partner để che lỗi. Luồng report/Mentor vẫn đạt; owner cần xem cảnh báo tại QA desktop.
- **Manual QA và rehearsal 7–10 phút** còn PENDING. Kịch bản dự kiến8phút30giây nằm trong [runbook](G7_DEMO_AND_OWNER_HANDOFF.md); không thêm sleep để biến104giây tự động thành8phút.

## Bảo toàn, đóng gói và publication

Trạng thái restart, gói image và publication cuối được ghi ở đầu `VERIFICATION.md` và checkpoint FINAL-R1 trong runtime. Không đưa raw log, cookie, credential, key, dump, volume, node_modules hoặc tar image vào Git. Các bản sao DB/config và attempt lỗi được giữ riêng. Đã rà artifact ngoài private bằng giá trị secret trong bộ nhớ, không in lại cookie/CSRF cũ; không tìm thấy file mới cần cách ly ngoài private. Bằng chứng revoke được kiểm lại riêng trước bàn giao.

Một Codex, build tuần tự, một browser/worker mỗi lượt, giữ caps và RAM R2; mức dưới5% chỉ cảnh báo và không phát hiện OOM trong các ca đã đo. Không sửa checkout cha/AGENTS hay Docker chung. Không dùng runtime/DB/credential chủ dự án, không chạy G3/NiFi/G8–G10/AI/provider và không đụng8080.
