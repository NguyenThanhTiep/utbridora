# Điểm nối cấp quyền đối tác — delta đã được duyệt và triển khai

Trạng thái: **APPROVED_USER_ASYNC_REPLY — IMPLEMENTED_AND_AUTOMATED_CHECKS_PASSED**. Không sửa Contract 1.1.0 đã niêm phong. QD-01–07 và ba predicate giữ nguyên. Những phần mô tả đề nghị bên dưới giữ lại để giải thích xung đột ban đầu; kết quả hiện hành ở BATCH_03_RESULT.json.

## Xung đột đã thấy trong mã nguồn

- Contract 1.1.0 `permissions.json` và Data model §5 đòi đúng code đối tác trong ceiling của current mandate; role ceiling không là grant, không tự mở rộng mandate cũ.
- `OrganizationReview.java`, phần tạo mandate sau approval, chỉ lưu `mandatePlan.schoolPermissionCeiling` vào `permission_ceiling_json`. Đối với ENTERPRISE, danh sách này bắt buộc rỗng. Do đó luồng xét duyệt hiện hữu không thể cấp hợp lệ một enterprise mandate có `partner:profile:manage` hoặc `partner:directory:read`.
- Admin UI hiện cũng chỉ chọn ceiling nghiệp vụ Nhà trường. Bỏ kiểm ceiling hoặc tự thêm ba code vào mọi PRIMARY/migration sẽ vi phạm Contract đã duyệt.

Khám phá SELF sau email proof không bị vướng. Việc đọc/sửa/công bố theo tổ chức phải tiếp tục fail closed nếu chưa có quyền nguồn hợp lệ.

## Delta kỹ thuật đề nghị

Giữ nguyên routes và 22 operations directory. Thêm **một trường tùy chọn**, default `[]`, vào `DecisionInput.mandatePlan` của luồng duyệt hiện hữu:

```json
{
  "partnerPermissionCeiling": [
    "partner:profile:manage",
    "partner:directory:read"
  ]
}
```

Allowlist chỉ có `partner:profile:manage`, `partner:directory:read`, `partner:connection:manage`; unique, tối đa 3. Áp dụng cho cả hai loại tổ chức. Admin phải chọn tường minh, mặc định không chọn; không lấy từ vai trò/chức danh, không tự thêm vào payload cũ.

Khi một quyết định APPROVE hợp lệ **tạo mandate mới** theo NEW/JOIN/CHANGE_REPRESENTATIVE, T1 lưu hợp nhất ceiling nghiệp vụ đã chọn với ceiling đối tác đã chọn trong record mandate mới, cùng transaction/audit/provisioning hiện hành. Không UPDATE ceiling của mandate cũ, không tự đổi primary hoặc tạo application thay người dùng. CHANGE_REPRESENTATIVE vẫn nominee consent và hai Admin như nền; NEW/JOIN giữ independent review. Không nới PII, HR/Mentor hoặc quyền chiến dịch.

Sensitive proposal snapshot/hash và checker detail bao gồm trường mới nếu được chọn; checker thấy đúng phạm vi quyền trước xác nhận. Replay/body khác phải conflict, không cấp lại. Payload cũ thiếu trường vẫn có nghĩa không cấp code đối tác mới.

Các mandate đang tồn tại vẫn giữ nguyên ceiling. Nếu một tổ chức đang thiếu quyền, UI thông báo cần quy trình cấp/ban hành mandate có thẩm quyền; không tái dùng CHANGE_REPRESENTATIVE giả hoặc âm thầm “sửa quyền” bằng migration. Một luồng sửa phạm vi mandate đang có, nếu cần, phải có contract riêng; không lồng vào delta này.

## Tệp/kiểm chứng sẽ thay nếu được chấp thuận

- Bản overlay kỹ thuật mới cho `decideApplication` và kiểu plan của `networkProposeSensitive`/`networkReadSensitive`; không sửa bytes bundle cũ.
- Runtime schema input, validation/grant T1 và các checkbox tương ứng trong Admin review.
- Kiểm payload cũ, enterprise/school explicit scope, unknown/duplicate code, rejected/self-review/stale/checker/replay, audit rollback và không đổi mandate cũ.

Đây là điều chỉnh giao diện dữ liệu để cấp đúng các quyền đã được Contract duyệt. Tại thời điểm lập đề nghị, chưa áp dụng vào grant service hoặc Admin form. Sau phê duyệt đã triển khai cùng kiểm thử, không mở rộng quyền mandate cũ.

Người dùng đã chấp thuận: “Chấp thuận delta cấp quyền tường minh”. Overlay kỹ thuật 1.1.1 tại `docs/contracts/extensions/partner-directory-grant-delta-1.1.1/`; PartnerMandateInputTest và PartnerDirectoryIT.partner01/05/07 đã chạy đạt. Phê duyệt thiết kế không được tính thành QA PASS.
