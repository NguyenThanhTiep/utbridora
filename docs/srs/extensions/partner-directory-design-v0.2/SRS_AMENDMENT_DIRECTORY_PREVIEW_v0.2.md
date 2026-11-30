# Amendment danh bạ đối tác bản review 02

Trạng thái **REVIEW_02_NOT_EFFECTIVE**. Cập nhật sáu yêu cầu review của người dùng sau SRS tích hợp v1.1. Không sửa DEC v1.0 đã niêm phong. Các điều khoản DPR dưới đây thay bản dự thảo review01 khi review delta; không tự trở thành contract/API/runtime hiệu lực.

## 1 Đối tượng sản phẩm và câu chữ quyết định

UT.Bridora hướng đến người tìm hiểu và đại diện Nhà trường/Doanh nghiệp. Trước xác minh tổ chức, hệ thống chưa có căn cứ biết một cá nhân thực sự đại diện bên nào. Ép chọn nhãn “Trường/Doanh nghiệp” hoặc nhập tên tổ chức không xác minh được quan hệ đó. Vì vậy phương án đề xuất vẫn dùng điều kiện kỹ thuật ACTIVE + proof email, đồng thời nói đúng audience khi xin phép công bố.

| Phương án | Lợi ích | Đánh đổi | Đề xuất |
| --- | --- | --- | --- |
| Mọi cá nhân ACTIVE+proof email | Khám phá ngay, không application; một cơ chế nhất quán cho tài khoản mới/cũ | Có thể gồm sinh viên, nhân sự hoặc người tìm hiểu chưa thuộc tổ chức | Chọn làm phương án review; thông báo rõ cho publisher |
| Thêm chọn mục đích “Nhà trường/Doanh nghiệp/Đang tìm hiểu” | Cá nhân hóa điểm vào và bộ lọc | Chỉ là tự khai; không thu hẹp được audience theo tư cách thật | Tùy chọn, bỏ qua được; không là authorization |
| Bắt application hoặc mandate | Biết thêm ngữ cảnh/authority | Chậm thấy giá trị; không đáp ứng mục tiêu khám phá trước application | Không chọn cho discovery sớm |
| Chỉ theo lời mời hoặc domain email | Có thể giới hạn thử nghiệm vận hành | Không chứng minh tư cách đại diện, loại nhầm email cá nhân; thêm friction | Không dùng làm quy tắc mặc định |

**DEC-01 dự thảo:** Danh bạ đầy đủ giữ workspace VERIFIED và current authority như v1.0. Khám phá giới hạn phục vụ tài khoản cá nhân ACTIVE đã xác thực email hiện hành, không yêu cầu application/membership/mandate. Đối tượng sản phẩm là người tìm hiểu hợp tác Nhà trường/Doanh nghiệp, nhưng email proof không bảo đảm người xem thuộc hay đại diện tổ chức nào. Chỉ nội dung có release phù hợp được đọc; không quyền gửi kết nối hoặc xem nghiệp vụ riêng.

**DEC-02 dự thảo:** Công bố trong mạng lưới đủ quyền và chia sẻ cho nhóm cá nhân ACTIVE+proof là các lựa chọn riêng, tự nguyện và gắn đúng snapshot/projection/policy. Tổ chức cũ không tự opt-in. Đồng ý hồ sơ không tự bao gồm website, số chỗ dự kiến hay hoạt động nếu những nhóm này chưa được chọn riêng. Publisher có thể tắt từng nhóm, tắt audience sớm hoặc gỡ toàn bộ theo phạm vi; không sửa lịch sử nghiệp vụ.

**NET-DIR delta:** NET-DIR-01 có hai reader scope độc lập; NET-DIR-03 lọc audience trước count/facets/paging; NET-DIR-04 bổ sung thông tin đủ đánh giá nhu cầu, môi trường và điều kiện; NET-DIR-05 vẫn không public cho khách và không PII/student/private evidence. Mở nội dung giới thiệu đầy đủ đã chọn cho discovery không mở full workspace hoặc các quan hệ riêng.

## 2 Identity và quyền khám phá

**DPR-01 — Audience rõ ràng.** Mỗi read cần account ACTIVE, phiên hợp lệ, email proof gắn đúng user+email hiện hành và không account restriction áp dụng. Không application, role, membership hoặc khai tên tổ chức trước khi xem. Tài khoản sinh viên, nhân sự, Admin hay người tìm hiểu đáp ứng điều kiện cũng có thể xem đúng projection này; không gọi họ là “đối tác đã xác minh”. Chọn quan tâm Nhà trường/Doanh nghiệp/Tất cả chỉ cá nhân hóa tìm kiếm, có thể bỏ qua/đổi mà không tăng quyền.

**DPR-02 — SELF và workspace tách biệt.** Discovery giới hạn dùng SELF; full reader dùng workspace hiện hành. Đổi email vô hiệu điều kiện proof cũ. Application bị từ chối/rút không tự khóa SELF; account bị hạn chế thì chặn theo phạm vi. Workspace mất quyền không tự chuyển âm thầm sang discovery và giữ lại full data. Người có nhiều tổ chức chọn workspace rõ ràng; target filters không chứng minh affiliation.

## 3 Ba quy tắc độc lập về tổ chức đích

**DPR-03 — Không suy mandate thành visibility.** Tách ba predicate và kiểm lại ở các endpoint/port tương ứng:

1. **Quản lý hồ sơ:** actor hiện tại có quyền `partner:profile:manage`, mandate và tổ chức hợp lệ mới sửa nháp, đổi audience, publish/unpublish. Người hết hạn/thu hồi mandate mất quyền ngay; không được tận dụng session cũ. Điều này không tự rút publication/release đã được người đó tạo hợp lệ khi còn quyền.
2. **Nhận đề nghị mới:** cấu hình acceptingConnections=true, org/current publication đủ điều kiện nền, không restriction liên quan và có ít nhất một actor hiện có quyền nhận/xử lý đề nghị của tổ chức. Thiếu actor thì `canReceiveNewConnections=false`; UI đối ngoại chỉ nói “Tạm ngừng nhận đề nghị mới”. Không cho người cũ nhận mail bằng quyền đã mất, không tự cấp người thay, không xóa request cũ; hạn/expiry vẫn theo nền. Điều kiện có current receiver là delta cần bổ sung contract NET-CON, không sửa v1.0 âm thầm.
3. **Hiển thị publication:** dựa trên org VERIFIED, current publication được tạo hợp lệ, release đúng audience còn hiệu lực, không unpublish hoặc quyết định hạn chế nội dung/tổ chức có scope phù hợp, và mỗi asset/signal còn được phép phục vụ. Không đòi người đã publish còn mandate, cũng không đòi tổ chức luôn có primary hiện hành chỉ để tiếp tục đọc snapshot. Bỏ riêng signal hết hiệu lực, không giữ badge quyền đại diện từ snapshot cũ.

| Sự kiện | Quyền quản lý | Nhận mới | Publication |
| --- | --- | --- | --- |
| Một thành viên thường rời tổ chức | Người đó mất phần quyền của mình | Theo current receiver còn lại | Không tự ẩn |
| Người publish hết mandate, có đại diện khác đủ quyền | Người cũ bị chặn, người mới theo grants | Theo current receiver | Giữ bản/release hợp lệ; người mới không buộc republish để hiện lại |
| Không còn ai có quyền quản lý/nhận | Không ai tự sửa; recovery theo luồng nền | Tạm ngừng | Giữ bản/release hợp lệ, không tự ẩn hoặc tự gia hạn quyền |
| Hạn chế ACCOUNT/MANDATE của một người | Chặn đúng actor/mandate | Tính lại receiver còn lại | Không mặc định thành hạn chế nội dung của cả org |
| ORG SUSPENDED/hạn chế directory có thẩm quyền | Theo scope quyết định | Chặn theo scope | Ẩn theo current org/content policy, không lộ lý do private |
| Chỉ tắt nhận | Không đổi | Không nhận mới | Vẫn xem được |
| Chỉ rút release sớm | Theo grants | Full NET-CON theo nền | Sớm ẩn, nội bộ còn nếu đủ điều kiện |
| Unpublish/quyết định gỡ nội dung có scope | Theo grants/purpose | Không nhận mới nếu thiếu publication | Ẩn đúng phạm vi; history giữ nội bộ |

Không có grace period tự gia hạn mandate. Khi nghi publication/release được tạo trái quyền, phải có kiểm tra và quyết định hạn chế/gỡ đúng scope/căn cứ/audit; không coi mọi nội dung trước đó vô hiệu chỉ vì người publish vừa mất quyền. Restore org không tự phục hồi release đã rút; mandate mới không tự khôi phục thứ đã bị unpublish. Snapshot vốn chưa bị gỡ không cần “hồi sinh” chỉ vì đổi người.

## 4 Đồng ý công bố và nội dung hữu ích

**DPR-04 — Đồng ý đúng audience.** Checkbox mặc định bỏ chọn trên dữ liệu cũ. Trước xác nhận phải xem nội dung thực tế và copy sau:

> Tôi đồng ý chia sẻ phần hồ sơ đã xem trước với mọi tài khoản cá nhân ACTIVE đã xác thực email trên UT.Bridora, kể cả người chưa nộp hồ sơ tổ chức, sinh viên hoặc người đang tìm hiểu. Hệ thống chưa xác minh họ thuộc hay đại diện Nhà trường/Doanh nghiệp. Phần này không mở cho khách chưa đăng nhập và không cấp quyền gửi đề nghị trao đổi.

Publisher được giải thích rằng người đọc có thể lưu/chụp nội dung; ngừng chia sẻ chỉ chặn lần phục vụ tiếp theo. Không dùng câu “chỉ trường và doanh nghiệp xem” hoặc gộp đồng ý vào nút xác thực/kích hoạt tổ chức. Lưu actor có authority lúc cấp release, audience/policy/version, publication/projection hash, các nhóm field đã chọn và thời điểm thu hồi. Lịch sử hoạt động/đối tác/sinh viên có quyền công bố độc lập, không suy từ checkbox hồ sơ.

**DPR-05 — Snapshot và thay đổi.** Draft không sửa published. Công bố bản mới và các release được chọn commit nguyên tử; mỗi bản xác nhận đúng nội dung/nhóm sẽ hiển thị, không tự mang thêm field hoặc giá trị từ opt-in cũ. Publisher tắt sớm không gỡ bản nội bộ. Không tạo hai phiên bản hồ sơ khác nhau âm thầm cho hai audience. Request lặp/CAS/audit/outbox giữ nền; lỗi không đổi current publication.

**DPR-06 — Bản giới hạn đủ để đánh giá, không phải teaser.** Hồ sơ sớm có thể hiển thị đầy đủ description, lĩnh vực/chương trình/công việc, địa điểm, lịch, điều kiện, khả năng hướng dẫn, ảnh và source labels đã được chọn công bố. Không khóa nội dung giới thiệu hữu ích chỉ vì chưa application. Website chính thức HTTPS và số chỗ dự kiến là các nhóm lựa chọn riêng; có nhãn tự khai, không biến thành capacity/Cooperation đã duyệt.

Hoạt động/timeline được thiết kế cho cả hai audience, nhưng chỉ có số/item khi từng nguồn/definition/privacy/release của chính audience đó đủ. Chưa có adapter thì không phát hành số; không bắt buộc tổ chức mới có lịch sử để publish. Không cung cấp contacts EMAIL/PHONE trong discovery hiện tại; website tổ chức là ngoại lệ được lựa chọn riêng, không thu thập tự động. Không PII/giấy tờ/reviewer notes/student data hoặc quan hệ riêng với workspace người xem. Bảng field chi tiết và ví dụ có trong governance/UX.

## 5 Tìm kiếm, CTA và contract delta

**DPR-07 — Tìm kiếm.** Giữ filter tên/loại/ngành mapping/địa phương/thời gian/tiếp nhận; count/facets chỉ trong scope. Sort tên chuẩn hóa+ID, page25/max100; không ưu tiên lâu năm/số lịch sử/điểm AI. Policy ban đầu đề xuất60 reads/identity/60s bằng shared store,429/Retry-After, không export bulk. Đây là lựa chọn cần kiểm tải, không cam kết chống mọi scraping.

**DPR-08 — Hành động.** Discovery cho phép đọc/tìm hiểu nhưng không tạo request hoặc thông báo tới đối tác. CTA hoàn tất/theo dõi xác minh đúng application hoặc danh sách để chọn; chưa application thì bắt đầu có chủ đích. Full reader vẫn cần hai org/profiles/current grants/quota và current receiver trước lệnh gửi. Chưa bàn giao kết nối ở lượt4 thì nói chưa khả dụng, không báo gửi thành công giả. Known partners đi T5 trực tiếp theo guard nền vẫn hợp lệ.

**DPR-09 — Thu hồi đúng phạm vi.** Mỗi request kiểm viewer identity/proof, org/content policy, publication/release và file/signal validity. Current mandate kiểm khi quản lý/nhận kết nối, không thêm thành điều kiện phục vụ snapshot. Xóa cache/revoke object URL khi mất scope/đổi audience; private/no-store, Range cùng guard. Không hứa thu hồi bytes người xem đã lưu.

**DPR-10 — Tương thích.** Không auto-opt-in, không tự tạo proof/mandate/bulk VERIFIED, không reset DB hoặc sửa checksum cũ. Bổ sung versioned eligibility ports tách `canManageProfile`, `canReceiveNewConnections`, `canViewPublication(audience)`. Candidate discovery routes, release groups/schema, privacy, errors/permission/audit, publisher invitation outbox và retention phải vào G1 delta version mới; chưa sửa bundle v1 niêm phong. Rollback tắt reader mới, giữ history và dữ liệu nền.

**DPR-11 — Hoạt động và backlog.** Một layout mới/lâu năm; dữ liệu có source/definition/asOf/release hoặc state rõ. Không điểm uy tín, không tự duyệt. Bookmark/lưu quan tâm và AI hỗ trợ soạn/tags là backlog **OUT_OF_CURRENT_DELTA**, không API/schema/UI thao tác thật hoặc dependency trong lượt3/4 khi chưa chốt contract riêng. Các guard AI mô tả cho tương lai không biến thành Must implementation hiện tại; không đổi matching/model/lab.

## 6 Danh bạ có nội dung khi ra mắt

**DPR-12 — Mời công bố tự nguyện.** Bổ sung onboarding publisher vào lượt3:

1. Người vận hành có purpose phù hợp lập danh sách ứng viên từ organization hiện có, VERIFIED và authority nguồn đủ. Chỉ xem metadata vận hành được phép. Không dùng dữ liệu partner directory chưa công bố để làm marketing công khai.
2. Xác định người hiện có quyền quản lý profile. Không có người đủ quyền thì đưa việc recovery trong luồng nền; không seed role/mandate hoặc gửi quyền cho nhân sự cũ. Gửi thông báo mời qua kênh nền khi chính sách thông báo cho phép; đây là lời mời xem và quyết định, không phải opt-in.
3. Người nhận đăng nhập → recheck current authority → xem lợi ích và audience thật → soạn hồ sơ nếu chưa có, hoặc xem projection từ bản đã published → preview hai audience → chọn nhóm chia sẻ → xác nhận. Không tự scrape website, tải logo công khai, hoặc lấy giấy tờ/PII để điền profile.
4. Đồng ý hợp lệ mới tạo release theo version/CAS. Từ chối/bỏ qua/hết hạn không thay publication hoặc audience. Trạng thái invitation gồm cần mời/đã mời/đã đọc/đồng ý/từ chối/hết hạn; invite status không thay release authority. Cùng campaign+org+audience không gửi trùng; dùng outbox/quota/retry nền, hủy pending nếu mất authority. Có từ chối lời mời/không nhắc lại chiến dịch, tách thông báo bảo mật bắt buộc.
5. Dashboard ra mắt chỉ đếm nguồn thật: hồ sơ hợp lệ đã opt-in theo loại/ngành/địa phương, lời mời chưa xử lý và lỗi gửi. Đây là metadata quản trị, không public số organization ẩn. Chưa đặt ngưỡng số đối tác tối thiểu hoặc KPI chuyển đổi khi chưa có căn cứ sản phẩm.

Danh bạ trống phân biệt: không có hồ sơ phát hành cho audience, filter không khớp, đang tải và nguồn lỗi. Trống thật có hướng dẫn xác minh/giới thiệu tổ chức, giữ đường quay lại; không ép application chỉ để xem số giả. Hướng dẫn nền tảng hoặc trang mô phỏng có thể mở riêng, luôn có nhãn DEMO và không vào kết quả/count/sort của đối tác thật. Không thêm card tổ chức cũ chưa opt-in, số thành tích hoặc logo đối tác để làm đầy màn.
