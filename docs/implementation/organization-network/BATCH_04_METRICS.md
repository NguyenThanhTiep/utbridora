# Lượt 4 — kết luận triển khai nguồn hoạt động

Giữ nguyên [Metric Dictionary đã duyệt](../../contracts/extensions/partner-directory-v1.1-delta-final/METRIC_DICTIONARY.md). Kết quả test thực được ghi riêng trong biên nhận lượt 4; bảng này mô tả phạm vi mã nguồn.

| Key | Phần triển khai | Nguồn và gate |
| --- | --- | --- |
| platformActivatedSince | Adapter có gate, ngày ở Asia/Ho_Chi_Minh; không phải tuổi đời/kinh nghiệm | T1 NEW_ORGANIZATION APPROVED, submitted snapshot, policy và immutable decision history khớp; org/source dataMode giữ nguyên. Không dùng organizations.created_at |
| recordedActivityTimeline | Chỉ PLATFORM_ACTIVATED, tối đa một item/org | Cùng lineage activation; definition riêng, dedupe artifact; không thêm sự kiện connection accepted, login, sửa profile hoặc email |
| distinctApprovedCooperationPartners | Hoãn; không value hoặc số 0 thay thế | DEFERRED_PRIVACY_RELEASE_PROTOCOL; chưa có giao thức quyền công bố quan hệ/phòng suy diễn đủ audience |
| completedActivities | Hoãn; không value | DEFERRED_NO_AUTHORITATIVE_DEFINITION; APPROVED không chứng minh hoàn thành |
| activeActivities | Hoãn; không value | DEFERRED_NO_AUTHORITATIVE_DEFINITION; lịch tự khai không chứng minh actual start |

T1 sở hữu nguồn pháp lý và kích hoạt. `OrganizationActivationEvidence` cung cấp proof riêng cho `PartnerActivity`; response chỉ ngày, định nghĩa, nguồn, cutoff và nhãn dataMode/sourceMode được phép. Không lộ application/history/user/evidence ID trong activity projection. DEMO/MOCK hiển thị nhãn mô phỏng gần dữ liệu; fixture không chứng minh production source.

ACTIVITY mặc định không được chọn. Preview và release bind publicationVersion, audience, metricKeys và artifact hash. Thay đổi nguồn/value làm artifact cũ WITHHELD; GET/rebuild không tự phát hành artifact mới. Rút nhóm không lấy artifact hiện hành để mở rộng release cũ. Nguồn lỗi trả TEMPORARILY_UNAVAILABLE/null và vẫn giữ giới thiệu hợp lệ. Nguồn thiếu/legacy không đủ proof trả SOURCE_INCOMPLETE. Không sửa số liệu qua editor hoặc AI.

`as_of` là certification cutoff sau kiểm đủ nguồn, không lấy từ đồng hồ trình duyệt. Có thể recertify cùng event/version/value theo dictionary; source/value thay đổi cần preview/release mới. Tệp artifact bị sai hash/value không được dùng. Ngày kích hoạt không cấp mandate hoặc bảo lãnh chất lượng.

Feature flag activity mặc định false. Việc bật trong TestPropertySource và dữ liệu tổng hợp chỉ phục vụ kiểm thử riêng. Bookmark và AI hỗ trợ hồ sơ tiếp tục ngoài phạm vi bốn lượt. Các metric hoãn không tạo lượt 5 bắt buộc.
