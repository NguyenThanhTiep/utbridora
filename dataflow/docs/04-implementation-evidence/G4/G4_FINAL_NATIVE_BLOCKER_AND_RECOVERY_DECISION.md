# G4-FINAL — Native V21 và quyết định khôi phục cần cấp quyền riêng

Ngày 29/12/2026 (+07). Trạng thái: **BLOCKED_BY_FAILED_NATIVE_MIGRATION**. Đây là hồ sơ lỗi và phương án để chủ dự án review, không phải quyền thực hiện repair hoặc tạo instance khác. Các phê duyệt G4-DEC-004/005/006 giữ nguyên.

## 1. Kết quả đã đối chiếu

Nguồn: [metadata SELECT sau lỗi](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-readonly01-native-metadata.json), [lỗi V21](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-sql04-migration.log), [runtime và cleanup](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-sql04-runtime.json).

| Thuộc tính | Actual |
|---|---|
| Container mới của G4-FINAL | `0790f5be83a51302e95f20096e9d349a800c4c12594065101bd0632c580af214` |
| Server UUID | `81ddd3f6-039f-11f2-b08c-c2c5c6be2dc9` |
| Schema / loopback relay | `utbridora_df_demo` / `127.0.0.1:13329` |
| MySQL | 8.4.10, image index/platform đúng pin đã duyệt, cap1GiB/CPU1, internal network riêng |
| Default schema collation | `utf8mb4_0900_bin` |
| `users.id`, `placements.student_user_id`, `terms.id` | `utf8mb4_0900_ai_ci` |
| Lỗi | MySQL3780/HY000, `internship_cases.student_user_id` không tương thích FK tới `users.id` |
| History | V1–V20 success; V21 failed; chưa đủ74 migration |
| Dữ liệu user native | 0 user; chưa tạo fixture session/authority G4 |
| Native guard/publisher/dual integration | NOT_RUN; không gọi unit/mock là native SQL PASS |

Bootstrap của phiên đã dùng default collation DataFlow cho cả native. V1 và các bảng trước V21 khai báo `DEFAULT CHARSET=utf8mb4` nên dùng default charset collation `_0900_ai_ci`; V21 không khai báo charset nên thừa kế schema `_0900_bin`. Đây là lỗi cấu hình bootstrap của Codex. Không sửa V1/V21, FK hoặc policy để né lỗi. Mã bootstrap cho **lần tạo mới được cấp quyền sau này** đã được sửa phân biệt native `_0900_ai_ci` và DataFlow `_0900_bin`; sửa mã này không sửa schema hiện tại.

Hai lỗi harness trước đó cũng được giữ nguyên bằng chứng: thiếu tài nguyên SQL legacy/shape cho checksum Java, rồi gọi validate khi toàn bộ migration còn pending. Snapshot đã bổ sung đúng tài nguyên nguồn; bước trước migration đã kiểm schema rỗng/0 applied/74 pending, không bật ignore patterns, không FRESH lần hai. Lượt kế tiếp mới áp dụng được V1–V20 và gặp lỗi collation thật ở V21. Không xóa các lượt đỏ hoặc ghi chúng thành PASS.

## 2. Vì sao dừng nhánh native

Chỉ thị G4-FINAL mục6.1 cấm `DROP`, `TRUNCATE`, Flyway `clean/repair/baseline` và sửa lịch sử migration. Mục6.2 giới hạn tối đa một instance mới cho mỗi môi trường. Instance native duy nhất đã được tạo; lịch sử hiện có một migration failed. Chạy migrate tiếp nguyên trạng không hoàn tất lineage, còn reset/repair hoặc tạo instance thay thế vượt quyền đang có. Không dùng schema khác, bỏ FK, H2, bảng giả hay đánh dấu success thủ công.

Instance, network, volume và history lỗi được giữ lại; MySQL được dừng bằng SIGTERM sau xác minh ownership. Lượt `native-readonly01` chỉ SELECT metadata, dù nhãn coordinator cũ ghi `COMPLETE_TESTS_READ_XML`: **không có test nào trong lượt này**, không phải migration PASS. Không truy vấn schema/volume/credential native cũ hoặc AI để tìm đường vòng.

## 3. Phương án để review — chưa được duyệt

| Phương án | Thay đổi cần cấp quyền thêm | Ưu / hạn chế | Đề xuất |
|---|---|---|---|
| R1 — Một native replacement độc lập | Cho phép thêm đúng1 native instance/volume mới cho đợt sửa; giữ instance lỗi dừng để đối chiếu. Tái dùng cổng13329 khi trống, owner/run/network/credential mới, không chạy đồng thời hai native | Bảo toàn nguyên trạng history lỗi, không repair/reset. Cần thêm dung lượng và quyền vượt giới hạn số instance hiện tại | **RECOMMENDED, NEEDS_AUTHORIZATION** |
| R2 — Khôi phục tại chỗ | Phê duyệt riêng phạm vi sửa default collation và xử lý failed migration history sau khi chứng minh từng effect V21 | Không thêm instance nhưng đụng history; cần review DDL thực tế và quyền repair cụ thể, không được suy từ quyền G4 cũ | Không thực hiện trong phiên này |

R1 chỉ nhằm hoàn tất G4, không cấp quyền G5, production, AI, reset DB cũ, Git mutation hoặc deploy. Trước FRESH trên replacement phải kiểm đúng default schema/server/table collation, đủ71SQL+3Java cùng tài nguyên convergence, schema mới rỗng và pin nguồn. Sau đó cần74 apply, validate/no-op,27 biến thể guard/publisher SQL dự kiến (22+5) và6 ca tích hợp đồng thời khi đủ RAM. Đây là số test được định nghĩa, **không phải kết quả đã chạy**.

Ngưỡng tài nguyên và ownership hiện có giữ nguyên: reserve Windows20%; native full-JVM budget1280MiB, MySQL1GiB và helper512MiB; cả hai DB chỉ được chạy đồng thời khi có đủ tổng ngân sách và native migration đã qua gate. Không tăng timeout vô hạn hoặc hạ ngưỡng để ép PASS.

## 4. Phần tiếp tục được độc lập

DataFlow V1–V3 và dữ liệu của nó độc lập với lỗi native. Hoàn thiện SQL ownership/catalog/Gateway phía DataFlow, observer, regression và tài liệu vẫn nằm trong quyền hiện có. Những kết quả đó phải được ghi đúng tầng; không ghép hai phía riêng thành native→DataFlow integration, và không chuyển thiếu sót G4 sang G5/G9. Kết quả task/readiness cuối xem [báo cáo G4](G4_COMPLETION_AND_G5_HANDOFF.md) và [VERIFICATION](VERIFICATION.md).

## 5. R1 đã được chủ dự án duyệt — 29/12/2026 (+07)

Chỉ thị **G4-FINAL-NATIVE-RECOVERY-R1** cấp quyền thêm đúng một native replacement; giữ nguyên native lỗi stopped và mọi volume/schema/history/evidence. R2 không được duyệt. Không repair/reset/clean/DROP/TRUNCATE, không sửa migration/FK. Cho phép resume đúng DataFlow G4-FINAL đã có với VALIDATED/no-op, fixture/attempt mới; không database G4A-FIX03/G2/G3 hoặc AI. Có cửa sổ chờ RAM mới tối đa900giây, giữ reserve20%/MySQL1GiB/nativeJVM1280MiB/helper512MiB và chuỗi3+1+fresh. Tự tiếp tục74migration/22guard/5publisher/6dual khi đủ bằng chứng và tài nguyên; không tự G5.

Run R1: `dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/`. Manifest r1-authorization.json ràng buộc quyền và frozen native; parent DataFlow chỉ được nhận qua đúng original proof hash/fullID/UUID/owner/network/volume/schema/image. Không mở production port guard. Các phần "chưa được duyệt" phía trên là lịch sử trước chỉ thị này, không còn là trạng thái quyết định R1 hiện hành. Trạng thái nghiệm thu cập nhật sau khi runtime kết thúc; phê duyệt không tự đồng nghĩa PASS.

## R1 — Kết quả thực thi và checkpoint cuối

2026-12-30 00:16:37 (+07). Quyết định R1 đã được thực hiện, không còn trạng thái NEEDS_AUTHORIZATION cho replacement đã tạo. Instance native lỗi ban đầu vẫn stopped, volume/schema/history V21 failed và evidence giữ nguyên; metadata trước/sau không đổi.

Replacement `d214d11d6498161e28fe45b2fedb07a50df799459445030b87555a3f7d329690`, UUID `d53c7113-03a5-11f2-b74a-de2bb0960bfc` đã áp dụng 74 migration, validate PASS, no-op lần hai 0, không failed. Bootstrap AI đúng và 11 column/FK trọng yếu được kiểm thật; 22 guard SQL + 5 publisher SQL PASS. Đây là việc giải quyết lỗi bootstrap trên môi trường mới, không phải repair lịch sử môi trường lỗi. [R1 facts](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-facts.json) và [báo cáo cuối G4](G4_COMPLETION_AND_G5_HANDOFF.md) là checkpoint hiện hành.

Ngưỡng dual **7,396,390,503 byte = 6.888425 GiB**. Mẫu screening dual cuối: **6,226,132,992 byte = 5.798538 GiB**, thiếu **1,170,257,511 byte ≈ 1.090 GiB**. Đây là mẫu tại 2026-12-30T00:03:24.5727518+07:00, không phải cam kết RAM hiện thời. Cửa sổ RAM R1 đã hết (900.005 ms đo pause). Sáu dual integration và readback riêng table-default collation chưa chạy do guard; lượt SELECT cuối không thêm thời gian chờ. ****G4_STATUS = PARTIAL; G5_T001_DEPENDENCY = NOT_MET; READY_FOR_G5 = NO. G5 = NOT_STARTED.**** Không cần tạo native replacement khác cho phần còn lại. Hai resource được phép đều stopped/exit0; giữ dữ liệu để review. Không G5. Việc tiếp tục cần tài nguyên đủ theo guard và cửa sổ runtime hợp lệ, dùng đúng R1/parent target, VALIDATED/no-op, fixture mới; không sửa DB lỗi, không FRESH lại hoặc đụng AI.
