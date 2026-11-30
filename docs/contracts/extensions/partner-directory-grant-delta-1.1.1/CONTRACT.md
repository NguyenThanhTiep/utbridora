# Delta kỹ thuật cấp quyền đối tác 1.1.1

Đã được người dùng duyệt: “Chấp thuận delta cấp quyền tường minh”. Kế thừa toàn bộ Contract 1.1.0 và QD-01–07; bundle đã niêm phong giữ nguyên.

`MandatePlan.partnerPermissionCeiling` là danh sách tùy chọn, mặc định rỗng, unique, tối đa ba code trong SCHEMA_OVERLAY.json. Áp dụng cho quyết định ban hành mandate mới NEW/JOIN/CHANGE_REPRESENTATIVE của cả Nhà trường và Doanh nghiệp. Admin chọn tường minh; server kiểm role catalog rồi hợp nhất với schoolPermissionCeiling khi INSERT mandate mới trong giao dịch duyệt hiện có. Không tự thêm quyền vào payload cũ, không cập nhật mandate cũ, không sửa publication, primary hoặc membership ngoài quyết định hợp lệ. Không dùng schoolPermissionCeiling để lách lựa chọn đối tác.

Sensitive plan, snapshot/hash, read/checker và receipt so khớp bao gồm trường mới; thứ tự danh sách được canonical như các ceiling khác. CHANGE_REPRESENTATIVE vẫn cần nominee consent và hai Admin độc lập. Quyền connection có thể được ghi vào mandate nhưng chức năng chưa sẵn sàng ở lượt 3.

Không thêm API, database column hoặc mail system. 22 operations/53 schemas directory của 1.1.0 giữ nguyên; đây là overlay MandatePlan của owner T1 trên các operations ghi trong APPROVAL.json. Error/transport T1 giữ nền: SCHEMA_VALIDATION cho unknown/duplicate/invalid input, MANDATE_PLAN_INVALID cho ceiling sai nguồn. Replay khác body xung đột theo ledger, rollback không cấp quyền một phần.

Acceptance triển khai: payload cũ → không quyền đối tác; explicit School/Enterprise → đúng subset; unknown/duplicate/oversize/bypass ceiling → reject; self-review/stale/checker/replay vẫn chặn; không đổi mandate đã tồn tại; checker thấy đúng phạm vi. Trạng thái kiểm thử được ghi bằng kết quả thực ở biên nhận lượt 3, không coi phê duyệt thiết kế là QA PASS.
