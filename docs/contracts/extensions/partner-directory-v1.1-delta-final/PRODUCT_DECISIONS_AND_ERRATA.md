# Quyết định sản phẩm và sửa câu chữ SRS

Nguồn thẩm quyền: thông điệp **QUYẾT ĐỊNH SẢN PHẨM — UT.BRIDORA PARTNER DIRECTORY** do người dùng gửi ngày 29/11/2026 trong phiên làm việc. Đây là quyết định của người dùng, không phải lời nhắc trong tài liệu đính kèm. Codex được tự chốt chi tiết kỹ thuật trong phạm vi QD-01–07; thay đổi sản phẩm/privacy ngoài phạm vi phải xin duyệt riêng. Contract delta vẫn chờ phê duyệt trước code/deploy.

Trong thông điệp rà soát cuối, người dùng đồng ý phần quy tắc nghiệp vụ RC1, giữ QD-01–07 và yêu cầu xác nhận bốn mục trước phê duyệt toàn bộ. RC2 khắc phục receiving/filter, giới hạn đọc được định danh, tương thích UUID/Error, ràng buộc schema/catalog/legacy IDs và độ đủ của preview. Đây không phải quyết định sản phẩm mới hoặc quyền bắt đầu lập trình. RC1/SRS REVIEW03 và receipts cũ giữ nguyên.

| Quyết định đã chốt | Hành vi bắt buộc | Cụ thể hóa trong RC2 |
| --- | --- | --- |
| QD-01 | ACTIVE + proof email hiện hành; không application/membership/mandate; bao gồm sinh viên/người tìm hiểu; không gửi ConnectionRequest | SELF_PROOF, hai reader route độc lập, không suy affiliation từ intent |
| QD-02 | Công bố tự nguyện trong mạng lưới; chia sẻ sớm riêng, mặc định tắt, đúng phiên bản/nhóm; xem trước chính xác | Release set, immutable snapshot, preview receipt, CAS; không seed opt-in |
| QD-03 | Nội dung khám phá hữu ích; website/số dự kiến/activity chọn riêng; không email/phone/private/student | Allowlist DTO và nhóm CORE/WEBSITE/EXPECTED_PLACES/ACTIVITY |
| QD-04 | Quản lý, nhận mới, hiển thị độc lập; mất mandate không tự ẩn; không current receiver tạm ngừng nhận | Ba port/version fence; legacy read/file adapters cũng áp quy tắc mới |
| QD-05 | Một layout responsive mới/lâu năm; không sao/uy tín/xếp hạng/ưu tiên tuổi đời | Cùng component, placeholder, trạng thái nguồn trung lập, sort tên |
| QD-06 | Metric có định nghĩa/nguồn/state/asOf/owner/release; ACCEPTED ≠ APPROVED ≠ hoàn thành | Metric Dictionary, source artifacts, deferred metrics không có value |
| QD-07 | Bốn lượt; lượt3 profiles/media/preview/publication/discovery/mời tự nguyện; lượt4 connections/relations/sources/integration; bookmark/AI ngoài | Trace theo work package, không thêm lượt bắt buộc, không làm mã trong công việc này |

## Errata áp dụng trong bản REVIEW03

REVIEW02 đã có receipt hash nên giữ nguyên file đó. [REVIEW03](../../../srs/extensions/ORGANIZATION_NETWORK_SRS_v1.1_REVIEW_03.md) là bản kế tiếp để review, thay đúng các câu sau; không ghi lại approval cho bytes cũ.

| Vị trí REVIEW02 | Điểm dễ hiểu sai | Cách đọc đã sửa |
| --- | --- | --- |
| §8.3 | “org/status/current authority” có thể buộc target còn primary mới được đọc | Current authority của **viewer** theo audience; target chỉ kiểm org/publication/release/content/file hiện hành. Không target mandate gate để xem snapshot hợp lệ |
| §10 sửa/công bố | Chưa nêu authority lúc confirm và release CAS | Actor mandate hiện hành, preview chính xác, CAS draft/publication/release; mất quyền chặn actor |
| §10 đọc full | Có thể gộp viewer với target | Viewer mandate vẫn giữ; target visibility độc lập mandate người publish |
| §10 gửi đề nghị | Thiếu current receiver | Bổ sung current receiver tại commit, giữ quota/cặp/TTL và quyền cũ |
| DEC-10 trong bản tích hợp | “mới → chưa có lịch sử” có thể biến thiếu nguồn thành rỗng | Chỉ nói chưa ghi nhận khi nguồn đủ chứng minh; thiếu nguồn dùng SOURCE_INCOMPLETE |
| §18–20 các chữ “đề xuất/chờ chốt” | Lẫn quyết định sản phẩm với phê duyệt Contract | QD-01–07 đã chốt sản phẩm; chi tiết RC2 chưa được duyệt; record nguồn review giữ lịch sử |

Các DEC v1.0 giữ nguyên file/hash. QD-01/02 làm rõ amendment phạm vi DEC-01/02; QD-04 bổ sung receiver readiness vào NET-CON-01 và sửa target visibility trong delta. Không sửa ngược snapshot, thay nghiệp vụ T5/T3, quota/TTL/cooldown, consent/share, quyết định hai người hoặc auto-review.

## Chi tiết kỹ thuật được chốt để review

API tách SELF và workspace; preview TTL15 phút; campaign/invitation TTL30 ngày; không nhắc lại tự động trong campaign; shared read budget60 request/identity/60 giây; queue tối đa100 org/lệnh và100 org/người vận hành/ngày. Đây là thông số RC2 có version, chưa cấu hình runtime. Thay đổi thông số vận hành không được dùng mở rộng audience hoặc quyền công bố.

Metric hợp tác cần giao thức công bố quan hệ/phòng suy diễn ngoài căn cứ hiện tại: RC2 **hoãn giá trị**, không tự thêm bilateral consent flow hoặc hạ privacy để đủ số. Chỉ ngày/dấu mốc kích hoạt có source contract để triển khai nguồn ở lượt4. Không có chính sách sản phẩm mới nào được mặc nhiên phê duyệt trong RC2.
