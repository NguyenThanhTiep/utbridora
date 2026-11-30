# Từ điển chỉ số và dấu mốc hoạt động

Không có metric đã chạy hoặc được nghiệm thu trong RC2. Lượt3 triển khai UI/state sau khi Contract được duyệt; nguồn READY dưới đây thuộc lượt4. READY_TO_IMPLEMENT là đủ đặc tả để viết adapter có gate, không phải cho phép tự phát hành số. [Registry](metrics.json) là bản máy đọc.

## 1 Phân loại chốt trong delta

| Key và nhãn | Đơn vị và định nghĩa | Nguồn, trạng thái, owner | Kết luận |
| --- | --- | --- | --- |
| platformActivatedSince — Được kích hoạt trên UT.Bridora từ | Ngày lần đầu tổ chức được kích hoạt có bằng chứng; không phải số năm kinh nghiệm | T1: NEW_ORGANIZATION APPROVED + target org khớp + immutable ORG_APPLICATION_DECIDED history của cùng transaction; occurred_at nguồn. Owner T1 lifecycle | READY_TO_IMPLEMENT_SOURCE_GATED; legacy thiếu first-activation proof → SOURCE_INCOMPLETE |
| distinctApprovedCooperationPartners — Đối tác có hợp tác được duyệt | COUNT DISTINCT counterpartOrgId trong Cooperation **hiện APPROVED**, lũy kế mọi kỳ tới asOf. Ba cooperation với một đối tác tính1; CANCELLED không tính | T5 cooperations/cooperation_history; owner T5. Có state/model nguồn nhưng chưa có giao thức phát hành quan hệ/phòng suy diễn đủ audience | DEFERRED_PRIVACY_RELEASE_PROTOCOL; không value ở RC2 |
| completedActivities — Hoạt động đã hoàn thành | Chưa có định nghĩa đơn vị đợt/hoạt động hoàn thành có owner thống nhất | Cooperation enum không có completed-period; completion của Case/Placement không tự định nghĩa một đợt hợp tác | DEFERRED_NO_AUTHORITATIVE_DEFINITION; không value |
| activeActivities — Hoạt động đang diễn ra | Cần actual-start và effective-end của đơn vị hợp lệ | APPROVED hoặc lịch tự khai chưa chứng minh bắt đầu; owner T3/T5 cần chốt nguồn riêng | DEFERRED_NO_AUTHORITATIVE_DEFINITION; không value |
| recordedActivityTimeline — Dấu mốc được hệ thống ghi nhận | RC2 chỉ allowlist PLATFORM_ACTIVATED, một item/org; cùng nguồn activation-date | T1 source; T5 sanitized projection. Không login/mail/profile update/connection accepted hoặc kể chuyện thành tích | READY_TO_IMPLEMENT_ACTIVATION_ONLY; phần timeline hợp tác tiếp tục hoãn |

Không metric student/count nhóm nhỏ/rating/response rate/trust score. ExpectedPlaces là trường tự khai có nhãn **Dự kiến**, không source metric, không approved capacity.

dataMode DEMO/OPERATIONAL từ tổ chức/source và sourceMode của căn cứ phải được giữ. DEMO hoặc MOCK luôn có nhãn mô phỏng gần dấu mốc, không thành xác minh pháp lý thật; LEGACY_UNKNOWN thiếu proof không vào nhánh AVAILABLE. Nhãn hoạt động không tự cấp quyền đại diện hoặc chấp thuận theo trường.

## 2 Định nghĩa ngày kích hoạt

ACTIVATION-DATE-1 đọc successful NEW_ORGANIZATION application được approve, liên kết target organization sau transaction, original submission/policy/history proof. `org_application_history.occurred_at` của ORG_APPLICATION_DECIDED/APPROVED là thời điểm nguồn; chỉ dùng khi chứng minh đó là lần khởi tạo tổ chức. Tham chiếu source chính xác ở SOURCES. Restore/JOIN/CHANGE không reset; không MIN timestamps tùy tiện. Trường hợp seed/import/legacy không đủ original event → SOURCE_INCOMPLETE, không dùng organizations.created_at, migration time hoặc tuổi pháp nhân.

Date trình bày Asia/Ho_Chi_Minh; instant nguồn giữ UTC. Value chỉ ngày, không trả application/history/actor/evidence IDs. asOf là cutoff nguồn mà adapter đã kiểm đủ, không browser request time. Artifact hash bind event identity/version/effectiveAt và value đã preview; certification asOf là metadata phục vụ hiện hành, không là nội dung tự khai. Source adapter có thể xác minh lại **cùng event/version/value** trong snapshot nguồn mới và trả certification cutoff mới; không cần đại diện công bố lại chỉ để làm mới chứng nhận nguồn không đổi. Chỉ cập nhật asOf khi đã thực sự hoàn tất kiểm nguồn tới cutoff đó. Source certification quá86400s → STALE/null; nguồn lỗi → TEMPORARILY_UNAVAILABLE, không tự lấy request time làm asOf.

Nguồn correction thay event/value → artifact cũ không còn serve, WITHHELD/SOURCE_INCOMPLETE theo phạm vi; tạo artifact/preview/release mới trước hiển thị ngày mới. Không cho đại diện sửa ngày hay asOf. Rebuild deterministic theo org+definition+sourceWatermark, không publish từ job. Timeline dedupe org+ACTIVATION-DATE-1, không thêm event tương lai từ quyền công bố cũ.

## 3 Privacy và release nguồn

ACTIVITY mặc định off; metricKeys chọn rõ cho từng audience. Profile opt-in không tự chọn hoạt động. Preview đúng sanitized artifact mà reader sẽ xem; release bind publicationVersion+audience+metricKeys+artifact hashes. Khi cập nhật source thay artifact, không tự phát hành dữ liệu/counterpart mới. Ngày kích hoạt chỉ nói trạng thái nền tảng, không xác minh pháp lý hoặc bảo lãnh chất lượng.

Count approved partners có định nghĩa toán học ở RC2 nhưng không được công bố cho full hay early tới khi có contract riêng đủ owner/relation rights/inference privacy. Không đếm riêng tập đã cho phép rồi trình bày như tổng toàn bộ; không trả hasHistory hoặc số bị ẩn. Consent T5/student/placement không thay directory release. Quy tắc công bố hai bên, unit/completion nguồn mới hoặc ngưỡng suy diễn mới là thay đổi cần phê duyệt riêng, không tự xây trong lượt4.

## 4 State và value

| State | Giá trị RC2 | Copy đối ngoại |
| --- | --- | --- |
| AVAILABLE | Chỉ ngày activation hoặc timeline activation đủ source/release | Có nhãn nguồn và asOf đúng nghĩa |
| NO_RECORDED_ACTIVITY | Không phát hành cho các metric RC2 hiện tại, vì chưa có metric đếm với coverage/zero definition được duyệt | Slot UI thiết kế cho tương lai; không tự gán tổ chức mới về rỗng |
| NOT_PUBLISHED | null; timeline[] | Thông tin hoạt động chưa được công bố trong chế độ này |
| SOURCE_INCOMPLETE | null; timeline[] | Chưa có đủ nguồn để hiển thị thông tin hoạt động |
| TEMPORARILY_UNAVAILABLE | null; timeline[] | Chưa tải được nguồn hoạt động. Bạn vẫn xem được giới thiệu |
| WITHHELD | null; timeline[] | Chưa đủ điều kiện công bố thông tin hoạt động |
| STALE | null; timeline[] | Thông tin hoạt động cần được cập nhật |

Outer activity.state AVAILABLE nếu có ít nhất một giá trị/item hợp lệ; nếu không có, chọn trạng thái không tiết lộ dữ liệu ẩn. Thiếu release ưu tiên NOT_PUBLISHED; thiếu quyền nguồn → WITHHELD; chưa adapter/coverage → SOURCE_INCOMPLETE; lỗi nguồn → TEMPORARILY_UNAVAILABLE; quá freshness → STALE. Không giá trị cũ trong response hidden. Schema oneOf hiện tại không có nhánh numeric0 cho metric chưa sẵn sàng.

## 5 Tiêu chí source READY khi làm lượt4

Owner adapter phải chứng minh lineage/coverage, schema value, effectiveAt/asOf/definitionVersion, stable dedupe, correction/rebuild deterministic, current privacy/release và thử negative source unavailable/legacy/revoke/race. Không đưa ra UI số nếu chỉ có fixture, approval state hoặc mock. Thiếu gate ghi limitation và giữ state, không tự thêm số mẫu/nguồn mới để đánh dấu xong. Không tạo lượt5 bắt buộc vì metric hoãn.
