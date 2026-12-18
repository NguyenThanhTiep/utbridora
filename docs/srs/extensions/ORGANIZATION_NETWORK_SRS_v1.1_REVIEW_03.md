<!-- Revision from REVIEW02; original bytes retained. Product QD approved; contract RC1 awaits approval. -->
# SRS mạng lưới tổ chức v1.1 bản review 03 theo quyết định sản phẩm

| Thuộc tính | Giá trị |
| --- | --- |
| Phiên bản | 1.1 REVIEW 03 ngày 29/11/2026 — tích hợp QD-01–07 và Contract delta RC1 |
| Trạng thái | PRODUCT_DECIDED_CONTRACT_PENDING — sản phẩm đã chốt; Contract RC1 chờ review/phê duyệt, chưa sửa runtime hoặc quyết định v1.0 |
| Nhánh làm việc | `feature/organization-onboarding-partners` |
| Nền mã nguồn đã rà | `feature/t5-tax-code-verification` tại `86c029285d1364bdf444f1edff2c0547ad6c8300` |
| Đối tượng sử dụng | Chủ sản phẩm, T1–T5, frontend, QA và người vận hành |
| Phạm vi | Đăng ký và vòng đời tổ chức; đối chiếu bằng chứng; hồ sơ giới thiệu; danh bạ; đề nghị kết nối; các điểm nối với T5; các khoảng trống UX và nộp tệp đã bàn |

UTBridora cho phép người đại diện trường và doanh nghiệp tự lập hồ sơ tham gia, được xét duyệt theo bằng chứng, thiết lập tổ chức và chủ động tìm đối tác. Công cụ tự động hỗ trợ đối chiếu; Admin quyết định kích hoạt tổ chức và quyền đại diện. Nhà trường tiếp tục quyết định việc chấp thuận doanh nghiệp và từng hợp tác trong phạm vi của mình.

Bản này hợp nhất toàn bộ phạm vi NET/ORG kế thừa và yêu cầu mới về khám phá sớm, hồ sơ thống nhất, trách nhiệm dữ liệu và lịch sử hoạt động vào đúng bốn lượt đã chia. Không yêu cầu làm lại lượt1/2 và không tạo lượt5 bắt buộc. Lượt1/2 giữ kết quả tự động đã có; lượt3/4 chưa bắt đầu implementation. Phần kế thừa giữ căn cứ v1.0; các khoản DEC-01/02, NET-DIR và DPR được đánh dấu delta cần contract version mới trước code. Đây là đặc tả tích hợp để review, không tự phê duyệt bytes mới hoặc thay QA acceptance.

QD-01..07 đã được người dùng chốt ngày 29/11/2026; Contract delta RC1 vẫn chờ phê duyệt trước code. REVIEW03 sửa §8.3 và ma trận quyền; REVIEW02 được giữ nguyên theo receipt. Review02 sửa audience disclosure, nội dung hữu ích, ba predicate độc lập, onboarding publisher, mockup và backlog. Mất primary không còn tự ẩn publication hợp lệ. Bản review01 và biên nhận cũ giữ nguyên để truy vết.

Đọc §18 cho delta sản phẩm, §19 cho bốn lượt và §21 cho Contract RC1. [Bộ REVIEW02](partner-directory-design-v0.2/README.md) giữ lịch sử113 requirement/64 ca thiết kế. [Contract RC1](../../contracts/extensions/partner-directory-v1.1-delta-rc1/README.md) có87 ca hiện tại NOT_RUN, đã loại ca AI tương lai khỏi gate. [SRS v1.0](ORGANIZATION_NETWORK_SRS_v1.0.md) và mọi biên nhận cũ giữ nguyên.
## 1 Căn cứ và thứ tự áp dụng

| Căn cứ | Cách sử dụng |
| --- | --- |
| [SRS tổng thể v1.2.4](../UTBridora_SRS_Tong_The_v1.2.4.docx) | Yêu cầu nền; giữ nguyên bytes và thứ tự ưu tiên nghiệp vụ tại §25.8 |
| [Contract v1.1](../../contracts/UTBridora_Contract_Pack_B01_B06_v1.1_Candidate.md) | Căn cứ kỹ thuật đã được người dùng duyệt ngày 13/11/2026; tên Candidate và nhãn chờ duyệt cũ không phủ định quyết định này |
| [SRS vòng đời tổ chức v1.0](ORGANIZATION_LIFECYCLE_SRS_v1.0.md) | Kế thừa đầy đủ ORG-01..ORG-36; bundle gốc SPECIFIED, hiện trạng triển khai đọc §19 và biên nhận lượt1/2 |
| [Contract vòng đời tổ chức v1.0](../../contracts/extensions/organization-lifecycle-v1/CONTRACT.md) | Nền thiết kế cho email proof, application, mandate, thành viên, kỳ, đình chỉ và khôi phục |
| [Bổ sung MST ngày 28/11](../SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md) | Phần DEV11/DEV12 đã viết mã, đang chờ rà soát; không tự trở thành yêu cầu nền đã duyệt |
| [Ma trận phạm vi và nghiệm thu](organization-network-v1.0/ACCEPTANCE.md) | Ca thiết kế cho từng yêu cầu mới; mọi ca ban đầu NOT_RUN |
| [Hồ sơ nguồn nhập nguyên trạng](organization-network-v1.0/DEPENDENCIES.json) | Truy vết bản đặc tả vòng đời tổ chức đã sao chép sang nhánh mới, không bao gồm file môi trường |

SRS v1.2.4 có SHA256 `92efaaec4efb66bfe0fa69e5de6a706476f93f58f808575982b9d95662438bd4`; Contract v1.1 có SHA256 `805b2db30c7a9d4acd76c3d4ed93eeefa149d121a9848f846441294101c68012`. Việc duyệt hai tài liệu này không có nghĩa toàn bộ source hoặc hệ thống đã QA PASS.

Các nguồn được nhập nguyên trạng chỉ mang trạng thái bằng chứng gốc của chúng. Không chạy lại generator hoặc ghi đè biên nhận kiểm tra cũ để biến chúng thành bằng chứng mới. Nếu phát hiện xung đột giữa bản này và một quy tắc nền, phải ghi amendment cụ thể, đối chiếu owner và duyệt trước khi code; không âm thầm chọn một nghĩa trong implementation.

## 2 Phạm vi bàn giao

### 2.1 Chức năng trong phạm vi

1. Đường vào cho người chưa có business role; hồ sơ tổ chức mới, tham gia, thay đại diện và phục hồi quyền.
2. Đối chiếu MST dùng lại phần DEV11/DEV12, bổ sung ngữ cảnh hồ sơ đăng ký và căn cứ quyền đại diện.
3. Admin xét duyệt theo checklist và snapshot; người nộp bổ sung, rút, theo dõi và đề nghị xem xét lại.
4. Trường tạo kỳ đầu tiên, danh mục, mời cán bộ, cấp phạm vi công việc và nhập sinh viên theo ORG-01..ORG-36.
5. Hồ sơ giới thiệu chung cho tổ chức mới/lâu năm; danh bạ đầy đủ theo workspace và projection khám phá giới hạn cho ACTIVE+email proof, không cần application, chỉ hồ sơ opt-in riêng theo delta §18.
6. Đề nghị trao đổi hai chiều giữa trường và doanh nghiệp, thông báo, phản hồi và lịch sử.
7. Điểm nối vào school verification, nhu cầu, hợp tác, đề cử, lời mời, consent/share và Placement hiện hành.
8. Quyền mở minh chứng của người xét duyệt; phân biệt tệp an toàn với nội dung có giá trị xác minh.
9. Cải thiện việc cần làm, giữ dữ liệu chưa lưu, tên hiển thị, nguyện vọng, múi giờ và lựa chọn hồ sơ thực tập.
10. Hoàn thiện nhánh nộp sản phẩm nhiệm vụ bằng URL hoặc bộ tệp theo FR-15/CP-WS2 ở cả backend và frontend.

### 2.2 Nội dung để giai đoạn sau

Không triển khai trong bản này: tự xây eKYC khuôn mặt/liveness, OCR như căn cứ tự phê duyệt, tự duyệt pháp lý, AI chấm điểm uy tín, xếp hạng sao công khai, chat thời gian thực, thanh toán, SMS, danh bạ đầy đủ mở cho người chưa đăng nhập, hoặc tự động thu thập website bên ngoài. Thông tin lịch sử hợp tác trong phạm vi hiện tại chỉ là sự kiện có nguồn và được phép hiển thị; đánh giá uy tín tổng hợp cần đặc tả riêng.

Không đổi renderer/model AI, điều kiện matching, consent, privacy release hoặc các kết quả lab AI để phục vụ tính năng danh bạ. Không đổi dữ liệu demo thành xác minh thực chỉ vì có tên/mã doanh nghiệp lấy công khai.

### 2.3 Hiện trạng tại commit nền để kế thừa

Bảng dưới là checkpoint source nền trước lượt1/2, không phải kết luận các phần đó hiện chưa làm. Trạng thái mới đọc BATCH_01_RESULT/BATCH_02_RESULT và §19; không ghi lại bằng chứng cũ.

| Hạng mục | Hiện trạng tại commit nền | Hành động thiết kế |
| --- | --- | --- |
| Validator và chuẩn hóa tên/địa chỉ | Có mã và unit test | Giữ làm hỗ trợ, không coi điểm giống nhau là kết luận pháp lý |
| Casso/mock và công việc đối chiếu từng lần gửi T5 | Có mã; chưa có kiểm chứng gọi provider thật trong lượt review | Tách lõi dùng chung khỏi quyền đọc hồ sơ T5; giữ lịch sử theo đúng ngữ cảnh |
| Upload minh chứng doanh nghiệp | Có UI chờ quét, kiểm binding và lưu tham chiếu | Tái sử dụng; thêm application root và quyền reviewer phù hợp |
| Cán bộ trường mở nội dung minh chứng | UI hiện chỉ liệt kê tài liệu/mã tệp | Bổ sung metadata và tải nội dung qua kiểm quyền |
| Tổ chức mới tự đăng ký và nhận mandate | Có đặc tả vòng đời v1.0; chưa có mã | Triển khai theo bộ này, không tạo hệ thống identity thứ hai |
| Danh bạ và đề nghị kết nối | Chưa có trong nhánh nền | Thiết kế mới ở PRF, DIR và CON |
| Báo cáo matching theo trường | Có mã mới trong nhánh | Giữ scope và nguồn dữ liệu; không dùng để công khai dữ liệu sinh viên |
| Nộp tệp sản phẩm nhiệm vụ | Backend vẫn từ chối nhánh tệp; UI vẫn gửi URL | Bổ sung SUB ở cả hai phía; FileDropzone dùng chung chưa giải quyết nghiệp vụ này |

## 3 Thuật ngữ và các quyết định độc lập

| Khái niệm | Ý nghĩa và giới hạn |
| --- | --- |
| Identity | Tài khoản cá nhân đang hoạt động; xác thực email chưa tạo business role |
| Application | Hồ sơ người dùng nộp để xin tạo tổ chức, quyền đại diện hoặc thay đổi/khôi phục |
| Organization VERIFIED | Tổ chức được kích hoạt vận hành trên UTBridora theo quyết định T1; không phải bảo lãnh uy tín |
| Representative mandate | Căn cứ và phạm vi được đại diện tổ chức, có thời hạn và có thể thu hồi |
| Evidence check | Một phép kiểm có nguồn, thời điểm, kết quả và phạm vi; không tự cấp quyền |
| Partner profile | Hồ sơ giới thiệu do tổ chức công bố trong mạng lưới; thông tin tự khai tách khỏi thông tin đã được kiểm tra |
| Connection request | Đề nghị trao đổi giữa hai tổ chức; ACCEPTED không phải school verification hoặc Cooperation APPROVED |
| School verification | Nhà trường chấp thuận hồ sơ doanh nghiệp trong cặp school–enterprise; kết quả không áp dụng sang trường khác |
| Cooperation | Nội dung hợp tác cụ thể gắn nhu cầu, trường và kỳ, có phê duyệt riêng |
| Placement | Hồ sơ thực tập của một sinh viên; APPROVED chưa cho làm nhiệm vụ cho đến khi ACTIVE và đến ngày hiệu lực |
| CLEAN | Tệp đạt kiểm tra an toàn theo File Service; không xác nhận giấy tờ thật hoặc người nộp có thẩm quyền |

Không quy đổi các khái niệm trên thành một thang xác minh 0–4 hoặc một điểm uy tín tổng. Giao diện phải hiển thị đối tượng, phạm vi và thời điểm của từng kết quả.

## 4 Tác nhân và trách nhiệm

| Tác nhân | Được thực hiện | Giới hạn |
| --- | --- | --- |
| Người chưa đăng nhập | Gửi đăng ký email, mở liên kết xác thực | Không tra cứu identity riêng, hồ sơ đăng ký hoặc danh bạ nội bộ |
| Tài khoản ACTIVE đã xác thực email — delta v1.1 | Khám phá projection giới hạn của đối tác opt-in, không cần application | Không full directory, contacts/private data hoặc quyền gửi kết nối chỉ nhờ email proof |
| Người nộp đã đăng nhập | Quản lý hồ sơ của mình, tải minh chứng đúng root, trả lời yêu cầu bổ sung | Không có quyền T5 doanh nghiệp chỉ để được tra cứu MST |
| Đại diện tổ chức | Quản lý thông tin giới thiệu, công bố/gỡ hồ sơ, kết nối và mời thành viên theo mandate | Không tự cấp mọi quyền cho mình; không tự là HR/Mentor |
| Cán bộ trường được phân công | Xét duyệt T5, hợp tác và các nghiệp vụ được giao đúng trường/kỳ | Vai trò SCHOOL_STAFF đơn thuần không đủ; Admin không duyệt thay trường |
| Admin nền tảng | Xét application, quản lý mandate và xử lý vi phạm theo authority | Không tự review hồ sơ mình có lợi ích; không mặc nhiên đọc PII sinh viên |
| Người vận hành | Cấu hình nguồn, khóa, policy, quota, thông tin nền tảng và giám sát | Cấu hình provider không phải quyết định phê duyệt tổ chức |
| Sinh viên | Hoàn thiện hồ sơ, gửi nguyện vọng khi được phép, quyết định lời mời và consent, nộp bài | Không tự đăng ký STUDENT qua onboarding tổ chức |
| HR và Mentor | Công việc theo assignment/Case hiện hành | Không được suy quyền từ chức danh tự khai trong partner profile |

## 5 Quyết định kế thừa và delta thiết kế v1.1

DEC-03..11 kế thừa v1.0 đã chốt theo ủy quyền; không mở lại các lựa chọn này. DEC-01/02 dưới đây là câu chữ delta v1.1 cần đưa vào contract mới trước implementation, chưa thay bytes/hiệu lực v1.0. Thời hạn/quota giữ policy version gắn dữ liệu; không đổi deadline request cũ.

| Mã quyết định | Phương án v1.1 và hiệu lực |
| --- | --- |
| DEC-01 | DELTA QD-01: full directory giữ workspace VERIFIED/current viewer authority. Discovery cho mọi cá nhân ACTIVE+proof đúng email, không application/role/membership/mandate; nhắm người tìm đối tác trường/DN nhưng chưa xác minh affiliation. Chỉ release đúng audience, không connection permission; khách không xem. Sản phẩm đã chốt; Contract RC1 chờ duyệt. |
| DEC-02 | DELTA QD-02/03/04: opt-in nội bộ và audience sớm riêng, nói rõ người xem có thể là sinh viên/người tìm hiểu; field groups website/số dự kiến/hoạt động chọn riêng. Mặc định tắt với dữ liệu cũ; invitation không là release; publisher mất quyền không tự rút consent hợp lệ đã cấp. Sản phẩm đã chốt; Contract RC1 chờ duyệt. |
| DEC-03 | Admin quyết định kích hoạt và quyền đại diện; không tự approve bằng MST, OCR, email hoặc điểm tương đồng |
| DEC-04 | Chấp nhận kết nối là tùy chọn trước T5; đối tác đã quen biết đi thẳng vào quy trình T5 hợp lệ |
| DEC-05 | Một đề nghị đang mở cho mỗi cặp school–enterprise; thời hạn 30 ngày kể từ lần gửi đầu; bổ sung không tự kéo dài |
| DEC-06 | Sau DECLINED, mở đề nghị mới cho cùng cặp sau 7 ngày; tối đa 10 đề nghị mới/tổ chức trong rolling 24 giờ, dùng bộ đếm dùng chung |
| DEC-07 | Nhắc đề nghị chưa phản hồi vào ngày 7 và 21, tối đa một sự kiện/mốc; quá hạn không tự đồng ý |
| DEC-08 | LIVE thiếu cấu hình hoặc provider lỗi trả chưa xác minh được; không rơi ngầm về MOCK. MOCK có kết quả mô phỏng và cách trình bày riêng |
| DEC-09 | Logo/ảnh bìa PNG hoặc JPEG, tối đa 2 MiB/ảnh; ảnh được kiểm và phục vụ qua API theo phạm vi partner profile |
| DEC-10 | Chưa mở bảng sao hay điểm uy tín. Tổ chức mới có cùng bố cục chuyên nghiệp; chỉ ghi chưa có hoạt động khi nguồn đủ chứng minh rỗng, còn thiếu nguồn dùng trạng thái tương ứng; không bị gán chất lượng thấp |
| DEC-11 | Thay/thu hồi đại diện chính, đình chỉ theo quy trình thường, khôi phục và phân xử tranh chấp quyền cần hai người đủ authority, độc lập và cùng snapshot. Khẩn cấp có căn cứ: một Admin được phân quyền riêng chỉ tạm khóa phạm vi tối thiểu; ghi lý do/bằng chứng/audit và yêu cầu người độc lập rà trong 24 giờ. Quá hạn phải cảnh báo/chuyển cấp, không tự mở khóa; ngoại lệ không được cấp/khôi phục quyền hoặc thay đại diện |

## 6 Luồng nghiệp vụ chi tiết

### UC-00 Khám phá trước xác minh — delta v1.1

ACTIVE + proof đúng email → Khám phá đối tác → tìm/lọc hồ sơ opt-in → xem projection giới hạn → nếu muốn kết nối thì bắt đầu/theo dõi hồ sơ tổ chức. Không yêu cầu tạo application, nhập giấy tờ hoặc có role trước khi khám phá. Không gửi ConnectionRequest từ audience này. Chuyển sang full directory phải chọn workspace đủ quyền, không tự fallback quyền. Chi tiết §18 và UX đi kèm.

### UC-01 Đăng ký và nộp hồ sơ tổ chức

**Tác nhân:** người đại diện chưa có business role. **Tiền điều kiện:** registration đang được mở theo policy; user không bị chặn theo account policy.

1. Người dùng chọn trường hoặc doanh nghiệp và gửi email. Kết quả công khai hướng dẫn kiểm tra hộp thư/đăng nhập, không tiết lộ account có tồn tại.
2. Người mới mở token, nhập tên và mật khẩu, tạo identity ACTIVE chưa có role. Người có account đăng nhập và thực hiện email proof cho chính identity; không dùng onboarding để reset password.
3. Sau đăng nhập, người dùng vào Hồ sơ đăng ký của tôi; chọn NEW_ORGANIZATION, JOIN_REPRESENTATIVE, CHANGE_REPRESENTATIVE, CHANGE_IDENTITY hoặc RESTORE theo điều kiện của contract vòng đời.
4. Người dùng khai pháp danh, định danh, địa chỉ, kênh chính thức, thông tin người đại diện và căn cứ quyền. Tổ chức đã có người quản lý dùng mời thành viên; không tạo tổ chức trùng để vượt quyền.
5. Hệ thống tạo application DRAFT có root riêng. Người dùng tải tài liệu đúng root, chờ scan và lưu danh sách minh chứng. Tài liệu đăng ký và căn cứ đại diện là hai nhóm bắt buộc theo policy.
6. Người dùng xem lại thông tin, phạm vi quyền đề nghị, chính sách và xác nhận trước khi gửi. Gửi thành công tạo snapshot và submission number; không sửa snapshot khi sửa nháp về sau.
7. Hệ thống lập các phép kiểm theo đúng snapshot. Phần đủ dữ liệu được xử lý tự động; phần không có nguồn hợp lệ ghi chưa đối chiếu được.
8. Người dùng thấy Chờ xét duyệt, ngày gửi, phần đang chờ hệ thống và phần đang chờ Admin; có đường vào lịch sử và hỗ trợ.

**Ngoại lệ:** token cũ/hết hạn có lối gửi lại đúng policy; claim roster/Mentor đang chờ không bị chiếm; mã trùng chuyển đúng purpose; thiếu quyền nominee chưa gửi được; tải chưa CLEAN hoặc một minh chứng sai binding chặn gửi cả hồ sơ. Khi gửi mất phản hồi, kiểm kết quả yêu cầu cũ trước khi tạo lệnh mới.

**Hậu điều kiện:** hoặc tồn tại một submission nhất quán cùng công việc kiểm tra, hoặc toàn bộ lần gửi thất bại; không có role, mandate hay organization VERIFIED được cấp trước quyết định.

### UC-02 Đối chiếu và Admin xét duyệt

1. Worker nhận snapshot có version/policy và gọi adapter phù hợp ngoài giao dịch khóa hồ sơ. Các phép kiểm tên/mã/trạng thái, liên hệ, minh chứng và quyền đại diện được ghi riêng.
2. Nếu LIVE không cấu hình được, timeout, 401/403, quota hoặc schema nguồn bất thường, hệ thống ghi lý do chưa xác minh được. Không chuyển sang dữ liệu mô phỏng.
3. Admin có authority mở đúng application và snapshot; xem thông tin khai, nội dung minh chứng được phép, phép kiểm, nguồn/thời điểm và các khác biệt.
4. Admin đối chiếu phần cần người kiểm. Email proof chỉ là kiểm soát hộp thư; tài liệu quét an toàn chỉ là an toàn tệp. Quyền đại diện phải có bằng chứng độc lập phù hợp loại tổ chức.
5. REQUEST_INFO bắt buộc nêu các mục còn thiếu và lý do; người nộp sửa và gửi snapshot mới. REJECT bắt buộc lý do. APPROVE chỉ khi mọi mục bắt buộc của policy đạt và kiểm tra xung đột lợi ích đạt.
6. Approval cập nhật tổ chức, membership và mandate nguyên tử; không cấp ADMIN, STUDENT, HR hoặc Mentor bằng hồ sơ này. Thay đổi quyền làm phiên cũ được xử lý theo T1, sau đăng nhập lại mới hiển thị quyền hiện hành.
7. Nếu người nộp rút hồ sơ hoặc nominee rút consent trước lúc approve, chỉ một quyết định hợp lệ được ghi; người xét tải lại kết quả, không ghi đè.

**Hậu điều kiện:** quyết định có người thực hiện, snapshot, policy và căn cứ; email thông báo thất bại không đảo quyết định đã lưu. Applicant không xem note nội bộ; người không có scope không đọc được minh chứng hoặc kết quả kiểm tra.

### UC-03 Thiết lập trường và doanh nghiệp sau kích hoạt

**Trường:** người có school mandate mở Thiết lập trường, tạo kỳ DRAFT, lập danh mục, kích hoạt kỳ, mời cán bộ khác và cấp delegation đúng kỳ. Sau đó cán bộ có quyền import sinh viên, theo dõi kích hoạt và duyệt eligibility. Mandate thiết lập không phụ thuộc việc đã có kỳ, không tự cấp PII và không cho tự cấp business delegation.

**Doanh nghiệp:** đại diện hoàn thiện hồ sơ giới thiệu, mời thành viên theo quyền, chuẩn bị hồ sơ theo trường và nhu cầu. Chức danh trong hồ sơ giới thiệu không sinh assignment T3. Cả hai phía thấy danh sách điều kiện chưa hoàn tất thay cho portal rỗng hoặc một lỗi chung không có hướng dẫn.

### UC-04 Soạn và công bố hồ sơ giới thiệu

1. Đại diện chọn workspace từ grants server, mở Hồ sơ đối tác của tổ chức mình.
2. Tên pháp lý/định danh lấy từ nguồn tổ chức có thẩm quyền; muốn đổi đi qua CHANGE_IDENTITY. Phần tự khai gồm giới thiệu, ngành/lĩnh vực, địa điểm, kỳ quan tâm, công việc, điều kiện, khả năng hướng dẫn và trạng thái sẵn sàng.
3. Người dùng tải logo/ảnh bìa và chờ kiểm tra; chọn kênh liên hệ tổ chức được phép công bố. Không lấy email cá nhân từ account để công bố mặc định.
4. Người dùng xem trước đúng projection bên nhận sẽ thấy. Mỗi thông tin tự khai và thông tin được nền tảng kiểm tra có nhãn khác nhau.
5. Khi đủ điều kiện, bấm Công bố trong mạng lưới. Hệ thống tạo published snapshot; bản nháp tiếp theo không thay nội dung đang công bố.
6. Khi cập nhật, người dùng công bố phiên bản mới có kiểm tra lại. Khi gỡ công bố, hồ sơ biến mất khỏi tìm kiếm và direct link không còn trả nội dung cho người ngoài scope; các hợp tác đã có không tự bị hủy.

**Hậu điều kiện:** người khác chỉ thấy bản đã công bố và tài sản thuộc snapshot đó. Thông tin pháp lý được duyệt sau cùng và các cảnh báo hiện hành không thể bị bản nháp marketing che khuất.

### UC-05 Tìm và đề nghị trao đổi hai chiều

1. Thành viên có authority chọn Tìm trường hoặc Tìm doanh nghiệp. Hệ thống chỉ trả hồ sơ đã công bố trong phạm vi hiện hành, có phân trang và bộ lọc.
2. Người dùng tìm theo tên, lĩnh vực/ngành được hỗ trợ, địa phương, thời gian dự kiến và đang nhận hợp tác. Các lựa chọn ngành phải có nguồn/mapping rõ; không tự đồng nhất mã ngành của hai trường.
3. Người dùng mở hồ sơ, xem giới thiệu, nhu cầu, điều kiện và thông tin xác minh. Không xem sinh viên, giấy phép, giấy ủy quyền hoặc ghi chú xét duyệt từ trang này.
4. Người dùng chọn Đề nghị trao đổi, kiểm lại tổ chức gửi/nhận và nhập mục đích, ngành/công việc, quy mô dự kiến, thời gian, địa điểm và nội dung.
5. Hệ thống kiểm authority, trạng thái hai tổ chức, cặp đối tác, version hồ sơ đã xem và quota; tạo một đề nghị PENDING cùng thông báo cho đúng người nhận có quyền.
6. Bên nhận đồng ý trao đổi, yêu cầu làm rõ hoặc từ chối. NEEDS_INFORMATION chỉ cho bên gửi bổ sung nội dung của đề nghị đó; lưu các phiên bản.
7. ACCEPTED mở trang Theo dõi quan hệ với hành động vào T5. Nếu trường chủ động đề nghị, doanh nghiệp vẫn là bên nộp school verification và nhu cầu theo T5.

**Ngoại lệ:** cặp đã có đề nghị mở thì mở bản hiện có; hai bên gửi đồng thời không tự tạo hai quan hệ hoặc tự đồng ý thay bên nhận. Một bên rút và bên kia chấp nhận đồng thời chỉ một lệnh thắng. Chưa phản hồi không đồng nghĩa đồng ý. Đối tác đã quen biết có thể bỏ qua UC-05 và đi thẳng UC-06.

### UC-06 Xác minh theo trường và phê duyệt hợp tác

1. Doanh nghiệp chọn trường đích, mở hồ sơ T5 hiện có hoặc tạo đúng attempt mới theo contract. Có thể điền trước thông tin tổ chức, nhưng phải chủ động chọn minh chứng được phép dùng cho hồ sơ T5; không tái sử dụng fileId sai root.
2. Doanh nghiệp lưu và gửi hồ sơ; worker của nhánh MST tiếp tục lập kết quả cho đúng verificationId/submissionNo. Công việc application của T1 không ghi đè công việc T5.
3. Cán bộ trường có delegation đọc snapshot đã gửi, mở được minh chứng hợp lệ, xem phép kiểm rồi quyết định. APPROVED của Trường A không áp dụng cho Trường B.
4. Doanh nghiệp có thể chuẩn bị nhu cầu DRAFT trước. Gửi Cooperation chính thức phải đạt guard tổ chức, school verification, trường/kỳ/danh mục và version của T5.
5. Trường xét nội dung hợp tác cụ thể: công việc, số lượng, lịch, điều kiện hướng dẫn và tiêu chí. REQUEST_INFO không sửa trực tiếp dữ liệu của doanh nghiệp; người nộp bổ sung và gửi snapshot mới.
6. Cooperation APPROVED cho phép các bước đề cử theo điều kiện còn lại. ACCEPTED của ConnectionRequest không thay bất kỳ guard nào ở bước này.

### UC-07 Đề cử đến thực tập và nộp sản phẩm

1. Trường chọn sinh viên đủ điều kiện theo canonical nomination path hiện hành, gửi lời mời đúng thời hạn.
2. Sinh viên chấp nhận/từ chối lời mời. Đồng ý lời mời và đồng ý chia sẻ thông tin là hai quyết định riêng; consent phải xác định bên nhận, mục đích, trường dữ liệu và thời hạn.
3. Trường thực hiện explicit share trong phạm vi consent và policy. Doanh nghiệp chỉ thấy projection được phép, quyết định tiếp nhận hoặc từ chối.
4. Trường tạo và approve Placement sau khi kiểm lại eligibility, lời mời, consent/share, doanh nghiệp chấp nhận, chỉ tiêu và xung đột. Chỉ khi ACTIVE và đến ngày hiệu lực mới mở nghiệp vụ nhiệm vụ.
5. Coordinator, HR, Mentor được xác nhận/cấp theo chuỗi authority hiện hành. Không lấy chức danh tự khai hoặc quyền đại diện làm quyền T3.
6. Sinh viên mở đúng nhiệm vụ, chọn một trong URL HTTPS hoặc bộ 1–20 tệp PDF/ZIP. Mỗi tệp tải riêng, chờ CLEAN; gửi một lần cho cả bộ, xem kết quả và lịch sử.
7. Khi được yêu cầu sửa, sinh viên nộp phiên bản tiếp theo; bản trước giữ nguyên bộ sản phẩm và người có quyền đọc vẫn đối chiếu được đúng phiên bản.

### UC-08 Thay đổi đình chỉ khôi phục và phản ánh

Thay đại diện cần consent của người mới và review độc lập; không lấy email làm bằng chứng chiếm quyền. Đổi tên/mã đi qua hồ sơ thay identity, giữ ID/liên kết. Mandate hết hạn làm mất authority phụ thuộc, không tự gia hạn consent hoặc token. Provider báo thay đổi có thể tạo việc cần rà; nguồn mất kết nối không tự đình chỉ tổ chức.

Phản ánh có mã theo dõi, căn cứ, phạm vi người xem và trạng thái xử lý. Quyết định nhạy cảm theo quy trình thường dùng hai người độc lập trên cùng snapshot. Nếu có căn cứ cụ thể về chiếm quyền hoặc rò rỉ dữ liệu đang tiếp diễn, Admin có emergency authority được tạm khóa đúng phạm vi tối thiểu theo NET-GOV-08 và §8.6; không phải chờ người thứ hai mới ngăn rủi ro. Người bị phản ánh được bổ sung/đề nghị xem xét theo scope, không được xem danh tính hoặc dữ liệu người phản ánh ngoài policy. Đình chỉ/khôi phục dùng cơ chế vòng đời tổ chức; phải có phương án xử lý các Placement đang có bằng người đủ authority, không tự mở lại Case đã kết thúc.

## 7 Yêu cầu chức năng và giao điểm với yêu cầu nền

Các mã mới có tiền tố NET để không trùng VER/UX hoặc các mã đã dùng ở tài liệu nền. Cả 65 yêu cầu là Must trong phạm vi thiết kế v1.0 đã chốt theo ủy quyền. Các thay đổi đối với contract/policy cũ vẫn phải được cụ thể hóa bằng amendment tại G1; phê duyệt thiết kế không ghi đè bytes tài liệu nền. ORG-01..ORG-36 tiếp tục là bộ yêu cầu nền của onboarding, không bị thay bằng những dòng tóm tắt ở đây. Chủ trì chịu trách nhiệm thống nhất contract và phối hợp các owner khác. Chi tiết ca thuận/nghịch của từng mã nằm trong [ACCEPTANCE](organization-network-v1.0/ACCEPTANCE.md).

### 7.1 Đăng ký và vòng đời tổ chức

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-ONB-01 | Thực hiện trọn ORG-01..ORG-36 từ identity chưa có role đến vận hành, gồm recovery, thay đại diện, đình chỉ/khôi phục và các nhánh lỗi. Không seed organization VERIFIED, term hoặc root delegation để đi tắt E2E. | T1 | ORG-01..ORG-36 |
| NET-ONB-02 | Dùng chung identity, email claim và invitation hiện có. Email đã ACTIVE không bị đổi mật khẩu; pending roster/Mentor không bị takeover. Một người có nhiều tổ chức phải chọn workspace từ quyền server. | T1 | ORG-01..04, ORG-29..30, ORG-35 |
| NET-ONB-03 | Application có DRAFT, snapshot từng lần gửi, policy version và mục đích rõ. Trùng tổ chức được reviewer resolve hoặc chuyển đúng luồng tham gia/khôi phục; không lộ danh sách thành viên cho người ngoài. | T1 | ORG-04..08, ORG-33 |
| NET-ONB-04 | Quyền đại diện có đối tượng, căn cứ, phạm vi và thời hạn; approval cấp đúng role/membership/mandate nguyên tử. Thay người cần nominee consent; không cấp HR/Mentor từ chức danh. | T1 | ORG-11..12, ORG-18, ORG-34 |
| NET-ONB-05 | Trường mới tạo kỳ/danh mục và phân công cán bộ khác từ UI; root không tự cấp PII, không self grant. Doanh nghiệp mới có màn readiness trước T5. | T1/T5 | ORG-13..17, ORG-36 |
| NET-ONB-06 | Sau approve hoặc thay đổi quyền, UI tải lại current grants/readiness; phiên cũ không được giữ quyền hoặc cache riêng của workspace trước. Restore không gia hạn quyền đã hết hạn và không mở lại terminal Case. | T1 | ORG-20..21, ORG-29..30 |

### 7.2 Đối chiếu bằng chứng và MST

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-VER-01 | Dùng lại validator/normalizer/adapter MST qua cổng dùng chung; tách quyền application T1 với school verification T5. Applicant chỉ tra cứu phục vụ hồ sơ mình trong scope; không cấp role doanh nghiệp trước duyệt. | T1/T5 | Nhánh MST, ORG-08 |
| NET-VER-02 | Mọi kết quả nêu sourceMode, provider, checkedAt, trạng thái nguồn và ngữ cảnh snapshot. LIVE không đủ cấu hình hoặc provider lỗi trả chưa xác minh được; không fallback MOCK. MOCK không nhận badge hoặc nhãn diễn đạt xác minh thật. | T1/T5 | DEC-08, FR-TAX-02 |
| NET-VER-03 | Chuẩn hóa và checksum chỉ kiểm cấu trúc; mã 12 số hoặc dạng chưa hỗ trợ có đường đối chiếu thủ công theo policy. Không kết luận tổ chức không tồn tại chỉ từ checksum, NotFound hoặc timeout. | T5 | FR-TAX-01, BR-05 |
| NET-VER-04 | Lưu riêng phép kiểm định danh/trạng thái, tên/địa chỉ, liên hệ, tệp và quyền đại diện; kết quả gồm PASS, MISMATCH, NEEDS_REVIEW, UNAVAILABLE hoặc NOT_APPLICABLE theo ý nghĩa từng phép kiểm. Không suy từ PASS của một mục sang các mục khác. | T1/T5 | ORG-09, UC-02 |
| NET-VER-05 | Chỉ điền ô tên/địa chỉ còn trống hoặc người dùng chủ động áp dụng; đổi mã/org/snapshot phải bỏ kết quả cũ. So sánh gần đúng và điểm hiện có chỉ hỗ trợ rà khác biệt; không dùng để tự merge identity, auto approve hoặc xếp hạng uy tín. | T5 | FR-TAX-02, DEC-03 |
| NET-VER-06 | Công việc đối chiếu gắn context type, context id, submission number và policy/input version. Application và T5 có root/authorization riêng; kết quả lần cũ không được trình bày như kết quả lần hiện tại. | T1/T5 | FR-TAX-03, BR-09 |
| NET-VER-07 | Lưu công việc bền vững, lease và retry hữu hạn; gửi rollback không để job chạy. Recheck không tạo job đang mở trùng, giữ được lịch sử nguồn/thời điểm/kết quả trước thay vì xóa mất chứng cứ đã dùng xét duyệt. | T1/T5 | FR-TAX-03..04, UC-02 |
| NET-VER-08 | Người xét duyệt đúng scope mở được metadata và nội dung minh chứng đúng snapshot qua API private; mọi GET/Range kiểm quyền hiện hành, trạng thái CLEAN và binding. Không tạo URL storage công khai hoặc dùng quyền Admin để đọc PII ngoài mục đích. | T1/T5 | FR-FILE-01..02, ORG-23, ORG-26 |
| NET-VER-09 | Admin duyệt application và cán bộ trường duyệt T5 phải có căn cứ các mục bắt buộc. Email proof, MST khớp, CLEAN và giấy tờ OCR đọc được không tự chứng minh quyền đại diện. REQUEST_INFO chỉ rõ missing fields và lý do; REJECT có lý do. | T1/T5 | ORG-09..11, DEC-03 |
| NET-VER-10 | Kiểm tra lại có thể được khởi tạo do hồ sơ đổi, đến hạn policy hoặc tín hiệu nguồn. Chỉ kết quả đủ căn cứ mới tạo việc rà; gián đoạn nguồn không tự revoke/suspend. Tín hiệu không tự ghi đè quyết định đã có. | T1 | ORG-19..21, UC-08 |

### 7.3 Hồ sơ giới thiệu đối tác

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-PRF-01 | Mỗi tổ chức có một partner profile và lịch sử draft/published snapshots; org VERIFIED không tự công bố. Đại diện có mandate hiện hành mới sửa/công bố theo quyền. | T5/FE | DEC-01..02 |
| NET-PRF-02 | Trường khai ngành, kỳ/thời gian quan tâm, địa phương, yêu cầu doanh nghiệp và người hướng dẫn; doanh nghiệp khai công việc, ngành/lĩnh vực, địa điểm, lịch, số chỗ dự kiến và khả năng hướng dẫn. Thông tin không có phải ghi chưa cung cấp, không dựng dữ liệu. | T5 | UC-04 |
| NET-PRF-03 | Trang chi tiết có ảnh bìa/logo, giới thiệu, nhu cầu, điều kiện, thông tin xác minh và hành động theo quan hệ. Nội dung tự khai có nhãn; thông tin pháp danh/mandate không sửa bằng form giới thiệu. | T5/FE | UC-04, DEC-03 |
| NET-PRF-04 | Logo/ảnh bìa đúng profile root, PNG/JPEG không quá 2 MiB và CLEAN; loại metadata nhạy cảm trước công bố theo contract File Service. Không nạp HTML/SVG hoặc tài liệu định danh làm ảnh giới thiệu. | T1/FE | DEC-09 |
| NET-PRF-05 | Preview đúng audience/nhóm field; snapshot/release nguyên tử gắn policy/projection. Nội dung sớm đủ đánh giá, không teaser. Draft/file lỗi không thay current publication. | T5 | Review02 DPR-04..06 |
| NET-PRF-06 | Tắt audience/nhóm chỉ ẩn phạm vi đó, unpublish ẩn cả hai; metadata/content/Range kiểm current visibility. Mất mandate chặn actor quản lý, không tự rút bản/release hợp lệ. Không current receiver tạm ngừng nhận mới, vẫn đọc profile. | T5/T1 | Review02 DPR-03/09 |
| NET-PRF-07 | Chỉ công bố kênh liên hệ do tổ chức chủ động chọn và có quyền; không tự lấy email/điện thoại cá nhân, giấy ủy quyền, danh sách nhân sự hoặc dữ liệu sinh viên. | T5/T1 | ORG-26, DEC-01 |
| NET-PRF-08 | Một layout cho mọi tuổi đời tổ chức; currentverification tách self-declared, activity có nguồn/quyền/asOf. Phân biệt AVAILABLE, NO_RECORDED_ACTIVITY, NOT_PUBLISHED, SOURCE_INCOMPLETE, TEMPORARILY_UNAVAILABLE, WITHHELD, STALE; không suy thiếu dữ liệu thành0, không sao/uy tín/ưu tiên tuổi đời. Metric chưa đủ nguồn không bật số. | T5 | DEC-10; governance v1.1 |

### 7.4 Danh bạ và tìm kiếm

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-DIR-01 | Full reader giữ workspace/grants. Discovery ACTIVE+proof không cần affiliation/application; mục đích trường/DN tự chọn không cấp quyền. Kiểm publication/release/org/content theo audience, không thêm current primary thành read guard. | T5/T1 | Review02 DPR-01..03 |
| NET-DIR-02 | Tìm theo tên và lọc loại đối tác, địa phương, ngành/lĩnh vực có mapping, khoảng thời gian và trạng thái tiếp nhận. Không dùng nhãn tự do để giả mapping ngành học giữa các trường. | T5 | UC-05 |
| NET-DIR-03 | Áp currentvisibility/audience trước count/facets/paging; page25/max100, sort tên chuẩn hóa+ID. Không số toàn bộ unpublished, không ưu tiên số sinh viên/AI/uy tín/lịch sử chưa có policy. | T5 | DPR-07; NET-NFR-03 |
| NET-DIR-04 | Thẻ cho biết tên, loại, địa phương, giới thiệu ngắn, nhu cầu, phạm vi xác minh và CTA phù hợp. Trạng thái rỗng/lỗi tải có hướng dẫn; không hiển thị ID nội bộ để người dùng tự nhập. | FE | UC-05, UX-04 |
| NET-DIR-05 | Không khách/PII/student/private concerns. Discovery có giới thiệu đầy đủ và nhu cầu; website/số dự kiến/hoạt động chỉ nhóm đã chọn và source/privacy đủ cho audience; không EMAIL/PHONE hoặc quan hệ cặp. Nội bộ giữ quyền riêng. | T5/T4 | Review02 DPR-06 |

### 7.5 Đề nghị kết nối và theo dõi quan hệ

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-CON-01 | Giữ hai org VERIFIED, hai profiles published, current actor/grants, quota và receiver tiếp nhận. Delta REVIEW02 bổ sung effective receiver readiness: có actor hiện được xử lý đề nghị; thiếu thì ngừng nhận mới, không ẩn publication hay cấp quyền thay. | T5/T1 | DPR-03/08; G1 delta mới |
| NET-CON-02 | Nội dung có mục đích, ngành/công việc, quy mô, thời gian, địa điểm và mô tả; DTO không nhận studentIds/private file refs/attachment. Form hướng dẫn không nhập PII hoặc bí mật; không cam kết tự phát hiện mọi PII trong văn bản tự do. Mỗi lần bổ sung có version/snapshot. | T5 | UC-05 |
| NET-CON-03 | Một cặp school–enterprise có tối đa một đề nghị đang mở. Đồng thời gửi hai chiều trả về bản hiện có cho người có quyền; không tự ACCEPTED thay người nhận. Các hợp tác T5 khác nhau không bị gộp theo khóa kết nối này. | T5 | DEC-05 |
| NET-CON-04 | Chỉ bên nhận ACCEPT/REQUEST_INFO khi PENDING, hoặc DECLINE khi PENDING/NEEDS_INFORMATION; chỉ bên gửi bổ sung khi NEEDS_INFORMATION hoặc WITHDRAW trước chấp nhận. Kiểm current quyền/version; lệnh lặp không tạo quyết định mới. | T5 | UC-05, NFR-02 |
| NET-CON-05 | Hết hạn, quota, cooldown và nhắc việc theo policy version DEC-05..07, dùng server clock và store dùng chung. Hết hạn hoặc không phản hồi không tự approve. Đổi policy không sửa deadline của đề nghị đã gửi. | T5 | DEC-05..07 |
| NET-CON-06 | ACCEPTED chỉ xác nhận đồng ý trao đổi; trang quan hệ đưa đúng CTA vào T5 theo cặp tổ chức. Hai bên đã quen biết không bị buộc tạo ConnectionRequest để được dùng T5. | T5/FE | DEC-04 |
| NET-CON-07 | Lịch sử chỉ cho bên gửi/nhận đủ quyền và Admin có mục đích xử lý; chuyển workspace hoặc mất quyền xóa cache. CLOSED của trao đổi không tự revoke school verification, hủy Cooperation hay Placement. | T5/T1 | UC-08 |
| NET-CON-08 | Mỗi transition sinh thông báo trong ứng dụng cho đúng scope và outbox email theo policy. Gửi thư lỗi vẫn giữ kết quả nghiệp vụ; nhắc việc chống trùng. Link chỉ mở dữ liệu sau kiểm quyền, không mang token cấp quyền hoặc PII. | T1/T5 | ORG-24, DEC-07 |

### 7.6 Quản trị và bằng chứng tin cậy

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-GOV-01 | Trang thông tin nền tảng có đơn vị vận hành, kênh hỗ trợ, quy trình xác minh, phạm vi dấu xác minh và lối phản ánh. Dữ liệu vận hành do chủ sở hữu xác nhận; không tự bịa pháp nhân, hotline hoặc cam kết bảo lãnh. | Vận hành/FE | UC-02 |
| NET-GOV-02 | Admin/nhân sự xử lý có authority, phạm vi và dấu vết; hồ sơ do chính họ nộp/được đề nghị quyền phải chuyển người độc lập. Thay/thu hồi đại diện chính, đình chỉ thường, khôi phục và phân xử tranh chấp quyền cần hai người khác nhau, không có xung đột lợi ích, cùng snapshot/version; thay nội dung làm mất hiệu lực chấp thuận trước. Tạm khóa khẩn cấp chỉ theo NET-GOV-08, không dùng ngoại lệ để cấp quyền. | T1 | DEC-11, ORG-30 |
| NET-GOV-03 | Mỗi quyết định lưu actor, căn cứ, policy, snapshot, thời điểm, kết quả và liên kết audit. Nội dung private/reviewer note tách khỏi projection người nộp và danh bạ; không ghi secret hoặc giấy tờ vào audit. | T1 | ORG-26, ORG-33 |
| NET-GOV-04 | Người có quan hệ bị ảnh hưởng hoặc applicant có thể gửi phản ánh/đề nghị xem xét quyết định của mình. Có mã theo dõi, nội dung, căn cứ và trạng thái; chống spam và kiểm quyền tệp. Không tạo quyền tìm kiếm hồ sơ người khác. | T1/T5 | UC-08 |
| NET-GOV-05 | Người được phân công độc lập tiếp nhận, yêu cầu bổ sung, ghi kết luận hoặc chuyển bước xử lý vòng đời. Bên liên quan được trả lời trong phạm vi; chưa có kết luận không công khai cáo buộc hoặc danh tính người phản ánh. | T1 | DEC-11, UC-08 |
| NET-GOV-06 | Suspend/restore và hết hạn mandate được kiểm ở request tiếp theo; tài sản/danh bạ và CTA phản ánh điều kiện hiện hành. Có người đủ authority xử lý Placement bị ảnh hưởng; không tự mở terminal Case hoặc gia hạn consent/token. | T1/T5/T3 | ORG-20..22, ORG-34 |
| NET-GOV-07 | Hiển thị lịch sử hợp tác chỉ từ sự kiện đã được xác minh và projection cho phép. Không công khai đánh giá sao, tỷ lệ tốt/xấu hoặc gán điểm thấp cho tổ chức mới. Tố cáo và số sinh viên tiếp nhận không tự thành điểm uy tín. | T5/T4 | DEC-10 |
| NET-GOV-08 | Admin có emergency authority và không có xung đột lợi ích được tạm khóa phạm vi tối thiểu khi có căn cứ cụ thể về chiếm quyền/rò rỉ dữ liệu đang tiếp diễn. Lưu nguyên tử căn cứ tham chiếu, lý do, phạm vi, actor, version, thời điểm, audit và hạn rà độc lập 24 giờ; chặn ngay request tiếp theo. Quá hạn cảnh báo/chuyển cấp và giữ hạn chế đến quyết định hợp lệ; không tự mở khóa, cấp/khôi phục quyền hoặc thay đại diện. Rà lại và khôi phục theo §8.6, DEC-11. | T1 | DEC-11, UC-08 |

### 7.7 Trải nghiệm và điều hướng các luồng hiện hữu

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-UX-01 | Mỗi việc cần làm có hành động vào đúng bản ghi và tab; kiểm lại quyền/trạng thái khi mở. Nếu bản ghi mất quyền hoặc đã đổi, hiển thị lý do và tải lại, không mở một bản ghi khác. | FE/T1–T5 | UX-01 trong trao đổi |
| NET-UX-02 | Biểu mẫu hồ sơ sinh viên, application, partner profile, đề nghị kết nối và nhu cầu nhận biết dữ liệu chưa lưu khi đổi route/tab/workspace, back hoặc reload. Chọn tiếp tục sửa/bỏ thay đổi; lưu thất bại giữ dữ liệu. Không lưu PII vào localStorage làm autosave. | FE | UX-02 trong trao đổi |
| NET-UX-03 | Mỗi giai đoạn cho biết trạng thái, người/bên cần xử lý, nguyên nhân bị chặn và hành động tiếp. Phân biệt chưa gửi, đang chờ, đã duyệt, đã công bố và thực tập đang hoạt động; không hiển thị QUEUED như đã gửi thư thành công. | FE | UC-01..08 |
| NET-UX-04 | Chọn hồ sơ thực tập từ nguồn có quyền kể cả chưa có nhiệm vụ; nhãn dùng doanh nghiệp/kỳ, không yêu cầu sinh viên tìm UUID. Người phản hồi và trạng thái có tên/nhãn phù hợp projection, không mở PII vượt quyền để lấy tên. | T2/T3/FE | UX-04, UX-06 trong trao đổi |
| NET-UX-05 | Trang tổng quan và cơ hội dùng cùng cách giải thích nguyện vọng. Gửi nguyện vọng không tự là đề cử, lời mời, consent, được nhận hay Placement; CTA chỉ xuất hiện khi guard cho phép. | T2/T5/FE | UX-05 trong trao đổi |
| NET-UX-06 | Menu chỉ dẫn đến màn có hành vi hữu ích. Giữ báo cáo theo trường đã có trong nhánh nền và đúng scope; màn chưa khả dụng ghi rõ điều kiện hoặc chưa triển khai, không giả số liệu. | T5/FE | Nhánh MST và báo cáo |
| NET-UX-07 | Tuần, ngày hạn và ngày hiệu lực dùng quy tắc nghiệp vụ Asia/Ho_Chi_Minh; timestamp truyền/lưu UTC. Máy ở múi giờ khác không làm đổi tuần/hạn của backend; lấy ranh giới từ nguồn có thẩm quyền. | T2/T3/T5/FE | UX-08 trong trao đổi |
| NET-UX-08 | Màn hình dùng được ở desktop 1366×768, mobile 390×844 và 320px; tên dài không che thao tác, hỗ trợ bàn phím, focus, lỗi có nhãn, reduced motion và độ tương phản rõ. Không dựng phần trăm upload khi transport không cung cấp tiến độ. | FE | FR-UPLOAD-01..02, FR-UI-01 |

### 7.8 Nộp sản phẩm nhiệm vụ bằng tệp

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-SUB-01 | Một bài nộp dùng đúng một dạng: URL HTTPS với fileIds rỗng, hoặc 1–20 fileIds UUID phân biệt với url null. Không chấp nhận cả hai/rỗng; chọn lại dạng có xác nhận nếu bỏ dữ liệu chưa gửi. | T3/FE | FR-15, CP-WS2 |
| NET-SUB-02 | Bộ tệp chỉ PDF/ZIP, tối đa 20 MiB/tệp. UI cho chọn nhiều tệp vào hàng chờ nhưng từng resource được upload riêng với TASK_ASSIGNMENT/assignmentId/SUBMISSION; không gộp thành request vượt transport. | T1/T3/FE | R15/G15, CP-WS2 |
| NET-SUB-03 | Backend kiểm mọi tệp còn tồn tại, CLEAN, đúng owner/phạm vi, assignment, purpose, MIME và giới hạn. Một tệp không đạt thì reject toàn bộ bài nộp, không chuyển assignment hoặc tăng version một phần; không tin metadata từ frontend. | T1/T3 | CP-WS2, fail-closed |
| NET-SUB-04 | Nộp lại chỉ theo state/guard hiện hành, tăng version và giữ nguyên bộ URL/tệp, history và review của bản trước. Idempotency, version và transaction ngăn hai bản nộp do double click hoặc replay. | T3 | FR-15/FR-16, CP-WS2 |
| NET-SUB-05 | Sinh viên và người review được phép mở đúng sản phẩm/phiên bản qua backend kiểm quyền hiện hành; tệp chưa CLEAN hoặc đã mất quyền không lấy bytes kể cả Range/link cũ. Có xác nhận kết quả và lối xem lịch sử; không public volume. | T1/T3/FE | CP-WS2, ORG-26 |

### 7.9 Chất lượng dữ liệu và vận hành

| Mã | Yêu cầu và điều kiện nghiệm thu | Chủ trì | Căn cứ |
| --- | --- | --- | --- |
| NET-NFR-01 | Mọi request kiểm account, scope và authority hiện hành; mutation giữ CSRF, ownership và field filtering. Unknown fields, dữ liệu sai kiểu và vượt giới hạn bị từ chối ở server; Admin không là business superuser. | T1–T5 | Contract nền và ORG-26..27 |
| NET-NFR-02 | Mutation không chứa secret dùng idempotency và expectedVersion theo contract; token/password dùng cơ chế riêng của T1. Ghi nghiệp vụ, audit và outbox nguyên tử; replay không gửi thư/tạo effect lần hai, xung đột không ghi đè. | T1/T5 | ORG-25, Contract C.0 |
| NET-NFR-03 | List và bộ lọc áp scope trước count/paging; giới hạn body/page/query theo contract. Quota đề nghị dùng store chung; provider có timeout/cache/quota và secret chỉ ở backend. Không gọi nguồn từ trình duyệt hoặc giữ khóa DB khi chờ mạng. | T1/T5 | DEC-06, FR-TAX-02 |
| NET-NFR-04 | Job bền vững có lease, retry hữu hạn, lịch sử attempt và lỗi được lọc; restart không mất việc, stale worker không ghi đè. Worker đối chiếu tách khỏi Placement/mail/scan; không tự chạy installer, reset dataset hay mở cổng để khắc phục lỗi nguồn. | T1/T5 | FR-TAX-03..04 |
| NET-NFR-05 | Dữ liệu DEMO, nguồn tự khai, kết quả đối chiếu và quyết định con người có provenance riêng. Secret không xuất hiện trong source, bundle, log, audit hoặc tài liệu; retention/legal hold theo policy đã duyệt, không xóa tệp còn history tham chiếu. | T1/Vận hành | ORG-28, ORG-33 |
| NET-NFR-06 | Giữ ID, liên kết, credential, consent/share và quyền lịch sử khi nâng cấp; additive migration theo lineage, không reset DB. V45 của nhánh MST đã chiếm số migration đó; migration mới phải chọn sau inventory thực tế và có rehearsal trên clone. | T1–T5 | ORG-31, migration V45 |
| NET-NFR-07 | Bàn giao có ma trận yêu cầu, ca thuận/nghịch/race và bằng chứng môi trường. Kiểm tài liệu/unit/fixture không thay E2E DB–scan–mail–browser hoặc kiểm chứng provider LIVE; không tự gán QA/R31/nghiệm thu hệ thống. | DEV/QA | ORG-32 |

## 8 Trạng thái và quy tắc chuyển bước

### 8.1 Hồ sơ tổ chức

Giữ state machine của contract vòng đời v1.0: DRAFT → SUBMITTED → APPROVED hoặc REJECTED hoặc NEEDS_CHANGES; NEEDS_CHANGES gửi lại thành SUBMITTED với snapshot mới. WITHDRAWN/EXPIRED là kết thúc của attempt theo contract, không tự mở lại. Nominee consent thay đổi sau submit phải đưa hồ sơ về bổ sung theo đúng contract.

Organization có trạng thái riêng PENDING/VERIFIED/SUSPENDED theo nền. Mandate có hiệu lực riêng; hết hạn mandate không bị diễn đạt thành tổ chức đã giải thể. Partner publication có trạng thái riêng; tổ chức VERIFIED có thể chưa công bố hồ sơ.

### 8.2 Phép kiểm và công việc kiểm tra

| Đối tượng | Trạng thái/kết quả | Quy tắc |
| --- | --- | --- |
| Job | PENDING, PROCESSING, COMPLETED, FAILED | COMPLETED chỉ là xong xử lý; FAILED không kết luận tổ chức gian lận |
| Attempt | Mã lần thử, nguồn, startedAt, finishedAt, kết quả/lỗi | Append lịch sử; worker phải có lease token còn phù hợp khi hoàn tất |
| Check | PASS, MISMATCH, NEEDS_REVIEW, UNAVAILABLE, NOT_APPLICABLE | PASS nêu phép kiểm và sourceMode; không là approve tổ chức |
| TaxAssessment hiện hữu | MATCHED_ACTIVE, INFO_MISMATCH, INACTIVE_OR_INVALID, UNVERIFIED_OFFLINE | Giữ projection compatibility T5; hiển thị thêm nguồn/mô phỏng và ý nghĩa; không map trực tiếp thành Organization status |

Thông số retry nền của MST đang có là tối đa 4 lần với khoảng chờ 30/120/600 giây, lease 120 giây và recheck cooldown 30 giây. Contract mới cần giữ hoặc amendment có lý do; đây không phải bằng chứng đo độ sẵn sàng. Bổ sung job cho application phải chọn cùng chính sách có version hoặc policy riêng rõ ràng.

### 8.3 Công bố hồ sơ đối tác

Partner profile gồm một draft và tối đa một published snapshot hiện hành. Publication state là UNPUBLISHED hoặc PUBLISHED; sửa draft không đổi state của published snapshot. Publish mới thay snapshot đang công bố; unpublish bỏ tham chiếu hiện hành nhưng giữ lịch sử nội bộ. Điều kiện phục vụ nội dung kiểm riêng: quyền người xem theo audience, target org VERIFIED, current publication/release hợp lệ, hạn chế org/content và file/signal policy. Không yêu cầu người đã publish còn mandate hoặc target còn primary để đọc bản hợp lệ. Current mandate bắt buộc khi quản lý và xử lý đề nghị; không current receiver thì tạm ngừng nhận mới, không tự ẩn publication hoặc hủy quan hệ cũ.

### 8.4 Đề nghị trao đổi

| Trạng thái hiện tại | Người thao tác | Hành động | Trạng thái sau | Điều kiện |
| --- | --- | --- | --- | --- |
| Chưa có đề nghị mở | Đại diện trường hoặc doanh nghiệp | Gửi | PENDING | Cặp hợp lệ, hai tổ chức đủ điều kiện, nội dung/quota/cooldown đạt |
| PENDING | Bên nhận | Đồng ý trao đổi | ACCEPTED | Current authority, expectedVersion và chưa hết hạn |
| PENDING | Bên nhận | Yêu cầu làm rõ | NEEDS_INFORMATION | Nêu mục cần làm rõ và lý do |
| NEEDS_INFORMATION | Bên gửi | Bổ sung và gửi lại | PENDING | Snapshot/version mới; không kéo dài expiresAt gốc |
| PENDING hoặc NEEDS_INFORMATION | Bên nhận | Từ chối | DECLINED | Có lý do phù hợp; không sửa hoặc xóa lịch sử |
| PENDING hoặc NEEDS_INFORMATION | Bên gửi | Rút | WITHDRAWN | Chưa ACCEPTED; một lệnh thắng nếu đồng thời có quyết định khác |
| PENDING hoặc NEEDS_INFORMATION | Hệ thống | Đến hạn | EXPIRED | now >= expiresAt; không phát sinh hợp tác |
| ACCEPTED | Một bên đủ quyền | Kết thúc trao đổi | CLOSED | Ghi lý do; không hủy nghiệp vụ T5/T3 |

PENDING, NEEDS_INFORMATION và ACCEPTED giữ khóa một đề nghị mở cho cặp school–enterprise. DECLINED, WITHDRAWN, EXPIRED và CLOSED là terminal; nhu cầu kết nối lại tạo request mới có lineage và áp cooldown phù hợp. Draft form của người dùng chưa phải một đề nghị được bên kia đọc.

Công bố profile và đang nhận đề nghị là điều kiện gửi mới. Tắt tiếp nhận/gỡ công bố không xóa đề nghị đã có hoặc tự hủy hợp tác; xử lý đề nghị cũ tiếp tục kiểm trạng thái org và authority. Bên có quyền vẫn xem nội dung đã được gửi cho mình, nhưng không dùng lịch sử đề nghị để lấy toàn bộ profile hoặc ảnh đã gỡ công bố.

### 8.5 Phản ánh và xem xét lại

SUBMITTED → UNDER_REVIEW → RESOLVED hoặc DISMISSED; NEEDS_INFORMATION có người cần trả lời và nội dung được phép xem. RESOLVED chỉ ghi kết quả phản ánh; suspend/restore/change mandate là lệnh vòng đời riêng, vẫn kiểm quyền và quyết định nhạy cảm. Không tự áp hình phạt từ số lượng phản ánh.

### 8.6 Quyết định nhạy cảm và tạm khóa khẩn cấp

Đây là quy trình quyết định bổ sung cho state machine vòng đời; không tạo trạng thái Organization thứ hai song song. Contract AMD-05 phải ánh xạ hạn chế vào trạng thái/guard hiện hữu theo phạm vi (account, mandate hoặc organization) và version hiện hành. Trạng thái xử lý khẩn cấp không được dùng thay state nghiệp vụ.

| Bước | Chủ thể và điều kiện | Kết quả bắt buộc |
| --- | --- | --- |
| Quyết định thường | Người đề xuất và người kiểm độc lập đều đủ authority, khác userId, không liên quan lợi ích | Cùng snapshot/version, lý do và bằng chứng; chỉ quyết định thứ hai hợp lệ mới áp dụng nguyên tử. Nội dung/authority đổi phải rà lại |
| Tạm khóa khẩn cấp | Một Admin có emergency authority riêng, không có xung đột lợi ích; có căn cứ cụ thể về chiếm quyền hoặc rò rỉ dữ liệu đang tiếp diễn | Chọn phạm vi nhỏ nhất đủ bảo vệ; ghi actor, lý do, evidence refs, snapshot/version, appliedAt và reviewDueAt = appliedAt + 24 giờ theo server UTC. Hạn chế, audit và sự kiện yêu cầu rà cùng giao dịch |
| Rà độc lập | Người khác đủ authority, không liên quan lợi ích và không phải người đã khóa | Xem căn cứ và phạm vi; ghi xác nhận giữ hạn chế, yêu cầu thu hẹp/khôi phục, hoặc chuyển xử lý thường. Kết luận được lưu trước reviewDueAt; không tự tăng hạn bằng sửa timestamp |
| Quá hạn 24 giờ chưa có kết luận | Worker theo dõi hạn dùng store chung và outbox chống trùng | Cảnh báo người vận hành/người có authority thay thế, chuyển cấp và giữ việc ở hàng đợi quá hạn; giữ hạn chế đến quyết định hợp lệ. Không tự mở khóa hoặc coi im lặng là chấp thuận |
| Khôi phục hoặc thay đổi quyền | Quy trình thường với hai người đủ authority và snapshot mới | Kiểm lại các điều kiện còn hiệu lực; không gia hạn mandate/consent hoặc mở Case terminal. Rà khẩn cấp không tự là lệnh khôi phục |

Tạm khóa chỉ giảm quyền; không cấp role, chuyển tổ chức, thay đại diện chính hoặc mở rộng quyền đọc hồ sơ cho người xử lý. Không dùng provider timeout, điểm giống tên, số lượng phản ánh hoặc thiếu người kiểm làm căn cứ khẩn cấp. Nếu thiếu người độc lập, quyết định thường giữ chờ và cảnh báo vận hành; không tự bỏ bước kiểm.

Sau khi commit, thông báo đúng phạm vi cho người có quyền xử lý và bên bị ảnh hưởng với lý do được phép công bố/lối đề nghị xem xét; ẩn thông tin người phản ánh theo policy. Thư lỗi không đảo hạn chế. Request nội dung/ảnh/file tiếp theo phải kiểm lại quyền; cache hoặc phiên cũ không duy trì quyền bị khóa. Việc khôi phục/thu hẹp phải được ghi thành lệnh riêng có audit và kiểm version; không sửa/xóa quyết định đã áp dụng.

## 9 Dữ liệu nghiệp vụ và giới hạn

Định danh dùng UUID, phiên bản số nguyên dương theo contract nền, timestamp RFC3339 UTC và ngày lịch ISO date. Văn bản trim/NFC, email LOWER(TRIM); không bỏ dấu tên để tạo identity key. Bảng dưới mô tả dữ liệu logic, không phải DDL hoặc DTO đã được phê duyệt.

| Dữ liệu | Nội dung chính | Ràng buộc và phạm vi |
| --- | --- | --- |
| OrganizationApplication | owner, purpose, orgType, target/reference, nominee, data, evidence refs, policyVersion, state, version | Kế thừa schema v1.0; owner chỉ xem hồ sơ mình; target ngoài quan hệ không lộ private identity |
| ApplicationSubmission | applicationId, submissionNo, immutable data/evidence/policy snapshot, submittedBy/At | Append, không cập nhật nội dung đã dùng xét duyệt |
| RepresentativeMandate | org, beneficiary, authority scope, validity, căn cứ và quyết định | Theo v1.0; thông tin riêng không nằm trong danh bạ |
| VerificationCheckContext | contextType APPLICATION hoặc SCHOOL_VERIFICATION; contextId, submissionNo, policyVersion, inputFingerprint | Không tạo FK/đường đọc tùy ý giữa hai context; gắn đúng canonical owner |
| CheckAttempt | context, check type, sourceMode, provider, checkedAt, raw status code đã lọc, outcome, reason, source reference | Không lưu access token/secret/full provider body; lịch sử attempt được giữ theo retention |
| PartnerProfile | orgId, draftVersion, publishedVersion, publicationState, self-declared fields | Một profile/org; pháp danh lấy từ tổ chức được duyệt; không sửa ngầm dữ liệu pháp lý |
| ProfilePublication | version, snapshot, publishedBy/At, logo/cover refs, source labels | Chỉ tham chiếu ảnh CLEAN đúng root; tải nội dung luôn kiểm current visibility |
| ConnectionRequest | schoolOrgId, enterpriseOrgId, senderOrgId, receiverOrgId, senderActor, state, policyVersion, expiresAt, version | Hai org khác loại; sender là một trong hai; unique cặp đang mở theo trạng thái ở §8.4 |
| ConnectionSubmission | requestId, sequence, purpose, ngành/công việc, quantity, period, location, message, createdBy/At | Snapshot riêng, chỉ hai bên có quyền; không chứa sinh viên hoặc hồ sơ xác minh riêng |
| ConnectionDecision | requestId, expectedVersion, decision, reason, actor, occurredAt | Sender không quyết định thay receiver; append lịch sử; từ chối không là blacklist công khai |
| ReviewCase | loại application/connection/org concern, requester, affected context, nội dung, evidence, state, người xử lý, decision refs | Scope riêng; người ngoài không truy vấn theo mã/email để lấy hồ sơ |
| SensitiveDecision / EmergencyReview | target/scope, action, snapshot/version, maker/checker, authority, reason/evidence refs, appliedAt, reviewDueAt, review result, escalation refs | Dữ liệu logic cần chốt AMD-05; emergency chỉ giảm quyền, không dùng review state để tự mở quyền; kết luận/audit giữ lịch sử |
| Notification | business event id, recipient scope, message template, destination ref, delivery state | Không dùng notification payload làm nguồn cấp quyền |

Các trường profile dùng giới hạn thiết kế: giới thiệu ngắn 1–300 ký tự, mô tả 1–5.000 ký tự, điều kiện hợp tác tối đa 3.000 ký tự, website HTTPS tối đa 2.048 ký tự; tối đa 20 địa phương, 50 mã lĩnh vực/ngành và 20 khoảng thời gian quan tâm. Không có mô tả thì không công bố; các mục còn lại ghi chưa cung cấp. Số chỗ dự kiến nullable, nếu khai là số nguyên 1–10.000 và được ghi rõ là tự khai; không phải chỉ tiêu Cooperation.

Đề nghị có mục đích 1–200 ký tự, mô tả 1–3.000 ký tự, công việc/ngành tối đa 20 mục, khoảng ngày bắt đầu không sau ngày kết thúc, quy mô dự kiến nullable hoặc số nguyên 1–10.000, địa điểm tối đa 500 ký tự. Không đưa giấy tờ hoặc PII sinh viên vào mô tả. Lý do quyết định 1–1.000 ký tự khi bắt buộc; internal note tách projection. Các giới hạn này đã chốt trong thiết kế v1.0 và cần đi vào schema của contract mới.

ReviewCase có nội dung 1–3.000 ký tự, loại yêu cầu và tham chiếu context được server kiểm scope; tối đa 10 tệp PDF/PNG/JPEG, 10 MiB/tệp, CLEAN và đúng root riêng. Bổ sung lời giải trình tạo phiên bản, không sửa nội dung người khác. Nội dung phản ánh là private; hệ thống không cam kết hiểu đúng mọi cáo buộc bằng tự động, không công khai từ khóa cáo buộc lên profile.

Minh chứng application và T5 tiếp tục PDF/PNG/JPEG, tối đa 10 MiB/tệp và 20 tham chiếu; ảnh profile theo DEC-09. Sản phẩm nhiệm vụ giữ PDF/ZIP 20 MiB và 1–20 tệp theo CP-WS2, không nhầm policy của hai mục đích.

## 10 Ma trận quyền theo sản phẩm

| Thao tác | Người thực hiện hợp lệ | Điều kiện phải kiểm lại |
| --- | --- | --- |
| Tạo/sửa/gửi application | Owner có email proof | Account, purpose/target, nominee consent, state, version, file binding |
| Tra cứu phục vụ application | Owner hoặc reviewer có scope application | Không cấp permission T5 cho roleless; input gắn mục đích và quota |
| Xem application/minh chứng | Owner hoặc reviewer đúng scope | Snapshot/field projection và current authority mỗi request/Range |
| Duyệt kích hoạt/quyền đại diện | Admin độc lập | Checklist, policy, snapshot, trùng key; nhạy cảm có người thứ hai |
| Sửa/công bố profile | Đại diện được phép của org | Current actor account/membership/mandate/org; ảnh, preview exact audience và CAS draft/publication/release. Actor mất mandate bị chặn, publication không tự rút |
| Xem danh bạ đầy đủ | Workspace org đủ điều kiện | Current viewer authority; target publication/org/content policy độc lập target mandate, scope trước count |
| Khám phá giới hạn — delta v1.1 | ACTIVE+proof đúng email, không cần application | Audience release/allowlist/current org/content policy và sharedquota; current mandate kiểm quản lý/nhận mới riêng |
| Gửi đề nghị | Đại diện/capability được mandate cho phép | Sender từ current grants, loại counterpart, hai publication/status/quota/cặp và current receiver; discovery SELF không cấp quyền |
| Quyết định đề nghị | Người có capability của receiver | Không phải sender, current authority, state, expiry/version |
| Xác minh T5 | Doanh nghiệp owner; reviewer trường đúng delegation | Giữ permission nền, cặp school–enterprise và submitted snapshot |
| Đọc sinh viên/sản phẩm nhiệm vụ | Actor được policy nền cho phép | Eligibility, consent/share/fields và assignment/Case/Placement thích hợp |
| Xử lý phản ánh/quản trị | Người được giao authority đúng mục đích | Conflict of interest, scope và projection; không global business access |
| Tạm khóa khẩn cấp | Admin có emergency authority riêng và không có xung đột lợi ích | Căn cứ khẩn cấp, phạm vi tối thiểu, version/audit, hạn rà 24 giờ; không cấp/khôi phục quyền hoặc thay đại diện |
| Rà tạm khóa/khôi phục | Người rà độc lập; khôi phục theo hai người ở quy trình thường | Khác người khóa, current authority, snapshot/version và điều kiện hiện hành; không tự mở khóa khi quá hạn |

Các capability mới của profile/danh bạ/kết nối phải được đăng ký vào catalog/contract, chưa được coi là permission code đã tồn tại. UI selector hoặc route không cấp quyền. Root school mandate không phải quyền đọc hồ sơ sinh viên; privilege kỹ thuật không thay mục đích xử lý dữ liệu.

## 11 Màn hình và thao tác

| Màn hình | Nội dung và hành động chính | Trạng thái cần có |
| --- | --- | --- |
| Đăng ký tổ chức | Chọn loại, gửi email, hướng dẫn mở liên kết/đăng nhập | Đang gửi, đã tiếp nhận chung, rate limited, liên kết hết hiệu lực |
| Hồ sơ của tôi | Danh sách application và việc cần làm | Rỗng, nháp, chờ, cần bổ sung, kết quả, mất quyền |
| Soạn application | Thông tin, quyền đề nghị, tệp, checklist cho applicant, preview và gửi | Chưa lưu, đang upload/scan, lỗi từng tệp, conflict version |
| Admin review | Snapshot, check source, nội dung tệp, missing fields và quyết định | Chờ job, nguồn lỗi, conflict, nhạy cảm chờ người thứ hai; tạm khóa khẩn cấp có phạm vi, căn cứ, hạn rà và cảnh báo quá hạn |
| Thiết lập trường | Kỳ, danh mục, thành viên, delegation và lối import sinh viên | Chưa có kỳ, thiếu danh mục/quyền, hoàn tất readiness |
| Hồ sơ đối tác của tôi | Draft, logo/cover, thông tin tự khai, preview, publish/unpublish | Chưa công bố, có bản công bố, draft mới, file lỗi, mất mandate |
| Khám phá đối tác | Tìm/lọc, thẻ profile, phân trang và CTA | Đang tải, không có kết quả, nguồn lỗi, org chưa đủ điều kiện |
| Khám phá trước xác minh — delta v1.1 | Cùng bố cục/projection giới hạn, không cần application | Chưa proof, chưa có hồ sơ opt-in, hoàn tất/theo dõi xác minh, không được gửi kết nối |
| Hồ sơ đối tác | Hero/logo, giới thiệu, nhu cầu/điều kiện, xác minh, quan hệ và CTA | Đang nhận, tạm ngừng nhận, đã gửi đề nghị, cần T5, đã có hợp tác |
| Hộp đề nghị | Đến/đi, nội dung, lịch sử, phản hồi, hạn và người đang xử lý | PENDING, NEEDS_INFORMATION, ACCEPTED và các trạng thái terminal |
| Theo dõi quan hệ | Tách trao đổi, school verification và từng Cooperation/Placement | Ai xử lý, còn thiếu điều kiện, lối vào đúng bản ghi |
| Phản ánh và xem xét lại | Gửi căn cứ, theo dõi và trả lời trong scope | Chờ, cần bổ sung, đang xét, đã giải quyết/từ chối |
| Nộp sản phẩm nhiệm vụ | Chọn URL hoặc tệp, upload/scan, gửi, mở lịch sử/review | Một tệp lỗi, cả bộ chưa đủ, gửi không chắc kết quả, revision, mất quyền |

Các route onboarding/setup đã có trong [UI_ROUTES v1.0](../../contracts/extensions/organization-lifecycle-v1/UI_ROUTES.md) tiếp tục dùng. Các tên route đề xuất cho phần mới là `/partners`, `/partners/{organizationId}`, `/partners/me`, `/connections`, `/connections/{connectionId}` và `/review-cases`; contract frontend cần chốt trước code. Không dùng `/partners/{id}` để mở application private hoặc suy quyền từ ID.

Trang danh bạ có hình thức giới thiệu trực quan: search/filter ở đầu, thẻ đối tác, trang chi tiết có logo/ảnh bìa và hành động rõ. Thông tin xác minh có nhãn phạm vi/ngày; không dùng một dấu tích chung cho danh tính, quyền đại diện, chấp thuận của trường và lịch sử hợp tác. Logo/ảnh đẹp không làm tăng mức xác minh.

## 12 Thông báo và lỗi người dùng

| Sự kiện | Người nhận | Nội dung được hiển thị |
| --- | --- | --- |
| Application đã gửi/bổ sung | Owner và reviewer trong scope | Mã hồ sơ, trạng thái, mục cần làm; không đính bí mật hoặc note nội bộ |
| Yêu cầu bổ sung/ra quyết định | Owner, nominee nếu phù hợp | Lý do được phép công bố, missing fields, hành động và liên kết có kiểm quyền |
| Đề nghị đến hoặc phản hồi | Đại diện đủ quyền của bên liên quan | Đối tác, mục đích ngắn, hạn và nơi xử lý |
| Nhắc đề nghị/hết hạn | Bên liên quan theo policy | Một sự kiện/mốc; không phát thư lặp do retry worker |
| Mandate sắp hết hạn/thu hồi | Beneficiary và người quản trị đúng scope | Phạm vi bị ảnh hưởng, ngày và quy trình gia hạn/thay thế |
| Hồ sơ giới thiệu bị gỡ do xử lý | Đại diện tổ chức và người xử lý | Căn cứ được phép, phạm vi ảnh hưởng, lối đề nghị xem xét |
| Phản ánh có cập nhật | Người liên quan đủ scope | Trạng thái và việc cần làm; không lộ người phản ánh/PII người khác |
| Tạm khóa khẩn cấp/rà quá hạn | Người xử lý độc lập và vận hành đúng authority; bên bị ảnh hưởng nhận projection riêng | Phạm vi, hạn rà và việc cần làm; cảnh báo quá hạn chống trùng, không lộ bằng chứng private hoặc người phản ánh |

Lỗi schema/validation nêu trường cần sửa; conflict version có tải lại và giữ dữ liệu chưa gửi; mất quyền xóa dữ liệu riêng khỏi UI; provider không sẵn sàng nêu chưa đối chiếu được và bước tiếp theo; scan chưa CLEAN chặn hành động liên quan. Không trả stack trace, credential, raw provider body hoặc nội dung hồ sơ khác.

Thông báo có tên tổ chức và kỳ khi được phép; nếu không lấy được tên thì dùng nhãn trung tính và kiểm quyền, không yêu cầu người dùng dò UUID. Thư gửi thành công không phải bằng chứng người nhận đã đọc. Business decision và trạng thái gửi mail được theo dõi riêng.

## 13 Yêu cầu an toàn hiệu năng và kiểm chứng

- Tất cả dữ liệu riêng phục vụ qua API có kiểm quyền; HTTPS ngoài loopback theo nền; session, CSRF và headers bảo mật tiếp tục được giữ. Nội dung profile là plain text/structured fields; rich HTML không được nhận trong phiên bản này. URL tổ chức chỉ là liên kết HTTPS, không được server tự fetch để xác minh.
- Không lưu secret trong tài liệu, source hay ví dụ. Credential dùng cho demo không được phát tán sang review package hoặc fixture; khóa mới được cung cấp qua cấu hình private đúng môi trường.
- Các list mới dùng cùng mục tiêu thiết kế của onboarding: với 10.000 bản ghi tổng, page 25, concurrency 10, 20 lượt warmup và 100 lượt đo, p95 phần list API dưới 800 ms trên môi trường được ghi cấu hình. Đây là mục tiêu thiết kế đã chốt, chưa được đo; không thay R31 hoặc số đo đã đạt. Provider I/O không nằm trong giao dịch approve; thời gian nguồn ngoài báo riêng.
- Chỉ lượng kết quả trong scope được đếm. Không xuất danh bạ hoặc báo cáo mới để vượt privacy guard hoặc làm lộ số lượng sinh viên nhóm nhỏ.
- Kiểm keyboard, focus, lỗi và reduced motion ở cả màn dài, modal và upload. Mốc thời gian được kiểm sát nửa đêm/chuyển tuần theo Asia/Ho_Chi_Minh, không lấy timezone máy làm timezone nghiệp vụ.
- Các job giữ tài nguyên hữu hạn, deadline/lease và cảnh báo vận hành đã lọc. Không ghi PASS chỉ từ cờ enabled hoặc env có giá trị; cần quan sát nguồn thực tế và outcome đúng context.

## 14 Tương thích dữ liệu và đường triển khai

1. Giữ nguyên hai tài liệu nền đã duyệt; baseline application v1.0 được nhập nguyên trạng với nguồn/hash riêng. Các sửa thiết kế của bản này phải đi vào amendment/contract mới, không sửa âm thầm checklist/policy v1.0 đã gắn với snapshot.
2. Giữ dữ liệu local/VPS và quyền lịch sử; không reset seed, thay mật khẩu hoặc bulk VERIFIED để demo luồng. Mỗi organization cũ có trạng thái profile chưa công bố, không tự tạo mandate hoặc email proof.
3. Giữ API T5 và DTO hiện hành; thêm result context cho onboarding bằng adapter rõ, không tái sử dụng arbitrary fileId hoặc controller yêu cầu role ENTERPRISE cho roleless identity.
4. Tách published profile từ dữ liệu pháp lý/private. Các schema mới có version và migration additive; không chạy DDL contract trực tiếp lên DB đang dùng.
5. Kế thừa V45 và cập nhật từ nhánh dev qua tích hợp có review. Chọn số migration mới sau khi kiểm các nhánh liên quan; không sửa checksum SQL đã chạy.
6. Worker/route mới có cấu hình triển khai riêng, schema readiness và scope guard. Bật thử chỉ sau rehearsal và điều kiện môi trường; việc duyệt SRS không tự cho phép restart/deploy hoặc gọi provider bằng credential bất kỳ.

Các amendment cần chốt tại G1:

| Mã | Nền hiện tại | Thay đổi cần đặc tả trước code |
| --- | --- | --- |
| AMD-01 | Policy vòng đời v1.0 đặt automaticLegalLookup=false và có checklist bất biến | Tạo policy version mới cho phép kiểm nguồn được cấp quyền trong application; không sửa ORG-DEMO-1/ORG-OPERATIONAL-1 hoặc snapshot cũ |
| AMD-02 | T5 tax lookup yêu cầu role/quyền doanh nghiệp; job FK tới enterprise_verifications | Thêm cổng kiểm cho application owner/reviewer và data context riêng; không nới endpoint T5 hoặc FK tùy ý |
| AMD-03 | Cấu hình LIVE thiếu credential có thể chọn MockTaxAuthorityAdapter | LIVE thiếu cấu hình phải báo chưa sẵn sàng; MOCK chỉ khi được chọn rõ và có projection/nhãn mô phỏng |
| AMD-04 | Recheck T5 có thể đặt lại result_json của job hiện tại | Lưu append lịch sử attempt/assessment đã dùng xét duyệt; chọn current result bằng version, giữ API compatibility |
| AMD-05 | Review application và suspend/restore v1.0 chưa có protocol hai người và khẩn cấp cho phạm vi mới | Chốt authority riêng, maker/checker, snapshot/version, trạng thái quyết định, atomic audit/outbox, reviewDueAt 24 giờ, chuyển cấp quá hạn và lệnh khôi phục riêng theo DEC-11/NET-GOV-02/08; không mở rộng Admin business rights |
| AMD-06 | Chưa có partner profile, directory, connection và ReviewCase contract | Chốt capabilities, projection, schema, state/transition, quota/retention, audit/error và resource-specific file access |
| AMD-07 | FR-15/CP-WS2 đã yêu cầu nộp tệp nhưng runtime chỉ có URL | Thực hiện đúng contract hiện hữu; bổ sung port/persistence/guards/UI và test tương thích, không tuyên bố FileDropzone là đã hoàn tất |

G1 phải ghi mapping từng mã yêu cầu sang DTO/operation/owner port và ca. Mọi permission/resource/route mới vẫn là thiết kế cho đến khi registry được duyệt; không dùng tên trong sơ đồ để tự cấp quyền trên runtime.

## 15 Cổng chất lượng và liên hệ bốn lượt

Các cổng G0..G6 không phải bảy lượt triển khai. §19 phân bổ vào đúng bốn lượt. G0/G1 baseline là checkpoint đã có; chỉ G1 delta mới cần bổ sung trước chức năng mới. Trạng thái runtime theo receipts hiện tại, không suy từ bảng cổng thiết kế dưới đây.

| Cổng | Công việc | Điều kiện kết thúc |
| --- | --- | --- |
| G0 | Duyệt SRS v1.0 và DEC-01..11 | ĐÃ HOÀN TẤT THIẾT KẾ: Codex chốt theo quyền người dùng giao ngày 29/11/2026; phiên bản/hash và giới hạn trong DESIGN_APPROVAL. Không yêu cầu người dùng chốt lại 11 lựa chọn |
| G1 | Contract bổ sung | Chốt DTO/OpenAPI, capability, owner ports, bảng/state, policy, audit/error, retention và migration; cập nhật traceability/acceptance |
| G2 | Onboarding và quyền đại diện | ORG-01..36 + ONB, VER, GOV liên quan; trường/doanh nghiệp từ roleless qua UI không seed đường tắt |
| G3 | Minh chứng và nộp tệp cốt lõi | Reviewer mở được evidence đúng quyền; NET-SUB-01..NET-SUB-05 có backend/frontend và lịch sử thật |
| G4 | Hồ sơ và danh bạ | PRF, DIR và UX liên quan; profile không công bố không lộ nội dung hoặc tài sản |
| G5 | Kết nối và điểm nối T5 | CON, thông báo và ma trận quyền; bypass ConnectionRequest hợp lệ vẫn đi T5 theo guard |
| G6 | Hồi quy và bàn giao | Test âm/race/upgrade, E2E và kiểm provider riêng; QA/Lead/nhà trường quyết định nghiệm thu theo vai trò |

G1 tiếp tục từ thiết kế đã chốt, không hỏi lại 11 quyết định. Chỉ thay đổi hành vi/phạm vi ngoài căn cứ đã chốt mới cần quyết định bổ sung có lý do. G2–G5 có thể lập công việc riêng sau G1, nhưng không đánh dấu toàn bộ phạm vi xong khi một cổng chưa đạt. Phần nộp tệp là yêu cầu nền còn thiếu, không bị che bởi việc portal/danh bạ đã đẹp. Không thay Plan của người dùng hoặc trạng thái nghiệm thu từ tài liệu này.

## 16 Điều kiện nghiệm thu tổng thể

Bổ sung E2E delta: identity ACTIVE+proof, không application/membership → discovery chỉ opt-in → không gửi request → tự bắt đầu application → approve/mandate → publication → kết nối/T5 và file submission theo luồng nền. Ca thu hồi release, email đổi, primary mất/hồi, count/media/race và hoạt động thiếu nguồn theo64 ca delta; chưa chạy hệ thống cho các ca mới.

1. Toàn bộ yêu cầu của bản này có ca thuận và nghịch trong ACCEPTANCE; ORG-01..36 còn phải thỏa bộ ca nền của [vòng đời tổ chức](../../contracts/extensions/organization-lifecycle-v1/acceptance.json). Mọi ca giữ NOT_RUN đến khi có runId, commit, actors/scopes, môi trường, dữ liệu đầu vào và evidence thực tế.
2. Luồng hoàn chỉnh: hai tổ chức từ identity chưa có role → email proof → hồ sơ có scan → Admin approve → trường thiết lập kỳ/phân công và doanh nghiệp có representative → profile publish → tìm/đề nghị/đồng ý → T5 school verification → Cooperation → lời mời/consent/share → doanh nghiệp tiếp nhận → Placement ACTIVE → nhiệm vụ/nộp tệp/review.
3. Luồng đối tác đã quen biết không tạo ConnectionRequest vẫn vào được T5 nếu đủ guard. Luồng Trường A approve không mở quyền cho Trường B; Admin nền tảng không duyệt thay trường hoặc đọc PII ngầm.
4. Backend/MySQL/scanner/mail sink/browser thật được dùng cho E2E tích hợp; không seed tổ chức VERIFIED, term hoặc root delegation để vượt điểm nối. Không dùng production để tạo bằng chứng thử nghiệm mặc định.
5. Provider test dùng mock/local server kiểm contract và lỗi; kiểm chứng LIVE tách riêng với nguồn, quyền khai thác, cấu hình, số request, ngày và outcome đã lọc. Không đổi nhãn dữ liệu mô phỏng thành xác minh thật khi một test UI đạt.
6. Hồi quy invitation/reset/roster/Mentor/delegation/consent/share/Placement/File Service và nhánh URL cũ; thử hai phiên đồng thời, mất quyền giữa request, scan chậm/rejected, mail lỗi, provider timeout/quota và restart worker.
7. Đủ evidence DEV không tự thay QA_ACCEPTED, nghiệm thu trường, R31, acceptance AI hoặc bằng chứng VPS. Người chịu trách nhiệm từng cổng ghi quyết định riêng.

## 17 Hồ sơ bàn giao đặc tả

- [Yêu cầu và ca nghiệm thu](organization-network-v1.0/ACCEPTANCE.md) ghi các kết quả mong đợi theo Given/When/Then.
- [Ma trận truy vết](organization-network-v1.0/TRACEABILITY.json) nối mã yêu cầu, chủ trì, căn cứ và ca thiết kế; trạng thái APPROVED_FOR_CONTRACT_DESIGN_BY_DELEGATION; implementation chưa được xác minh theo SRS này.
- [Nguồn và ranh giới kế thừa](organization-network-v1.0/README.md) ghi phần giữ lại từ nhánh MST và phần phải amendment.
- `VALIDATION.json` và `MANIFEST.json` trong cùng thư mục chỉ ghi kiểm tra tài liệu và hash của bộ thiết kế, không phải kết quả chạy ứng dụng.

Biên nhận v1.0 chỉ chứng minh thiết kế v1.0. Bản v1.1 này là đặc tả tích hợp mới theo yêu cầu người dùng, chưa mượn nhãn phê duyệt hoặc kết quả QA của phiên bản trước. Truy vết mới theo [ma trận bốn lượt](partner-directory-design-v0.2/FOUR_BATCH_TRACEABILITY.json), [64 ca delta](partner-directory-design-v0.2/TRACEABILITY_AND_ACCEPTANCE.md) và các phần dưới.



## 18 Delta review02 về audience nội dung và publication

Trạng thái **REVIEW_03_PRODUCT_DECIDED_CONTRACT_PENDING**. Cập nhật sáu yêu cầu review của người dùng sau SRS tích hợp v1.1. Không sửa DEC v1.0 đã niêm phong. Các điều khoản DPR dưới đây thay bản dự thảo review01 khi review delta; không tự trở thành contract/API/runtime hiệu lực.

### 18.1 Đối tượng sản phẩm và câu chữ quyết định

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

### 18.2 Identity và quyền khám phá

**DPR-01 — Audience rõ ràng.** Mỗi read cần account ACTIVE, phiên hợp lệ, email proof gắn đúng user+email hiện hành và không account restriction áp dụng. Không application, role, membership hoặc khai tên tổ chức trước khi xem. Tài khoản sinh viên, nhân sự, Admin hay người tìm hiểu đáp ứng điều kiện cũng có thể xem đúng projection này; không gọi họ là “đối tác đã xác minh”. Chọn quan tâm Nhà trường/Doanh nghiệp/Tất cả chỉ cá nhân hóa tìm kiếm, có thể bỏ qua/đổi mà không tăng quyền.

**DPR-02 — SELF và workspace tách biệt.** Discovery giới hạn dùng SELF; full reader dùng workspace hiện hành. Đổi email vô hiệu điều kiện proof cũ. Application bị từ chối/rút không tự khóa SELF; account bị hạn chế thì chặn theo phạm vi. Workspace mất quyền không tự chuyển âm thầm sang discovery và giữ lại full data. Người có nhiều tổ chức chọn workspace rõ ràng; target filters không chứng minh affiliation.

### 18.3 Ba quy tắc độc lập về tổ chức đích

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

### 18.4 Đồng ý công bố và nội dung hữu ích

**DPR-04 — Đồng ý đúng audience.** Checkbox mặc định bỏ chọn trên dữ liệu cũ. Trước xác nhận phải xem nội dung thực tế và copy sau:

> Tôi đồng ý chia sẻ phần hồ sơ đã xem trước với mọi tài khoản cá nhân ACTIVE đã xác thực email trên UT.Bridora, kể cả người chưa nộp hồ sơ tổ chức, sinh viên hoặc người đang tìm hiểu. Hệ thống chưa xác minh họ thuộc hay đại diện Nhà trường/Doanh nghiệp. Phần này không mở cho khách chưa đăng nhập và không cấp quyền gửi đề nghị trao đổi.

Publisher được giải thích rằng người đọc có thể lưu/chụp nội dung; ngừng chia sẻ chỉ chặn lần phục vụ tiếp theo. Không dùng câu “chỉ trường và doanh nghiệp xem” hoặc gộp đồng ý vào nút xác thực/kích hoạt tổ chức. Lưu actor có authority lúc cấp release, audience/policy/version, publication/projection hash, các nhóm field đã chọn và thời điểm thu hồi. Lịch sử hoạt động/đối tác/sinh viên có quyền công bố độc lập, không suy từ checkbox hồ sơ.

**DPR-05 — Snapshot và thay đổi.** Draft không sửa published. Công bố bản mới và các release được chọn commit nguyên tử; mỗi bản xác nhận đúng nội dung/nhóm sẽ hiển thị, không tự mang thêm field hoặc giá trị từ opt-in cũ. Publisher tắt sớm không gỡ bản nội bộ. Không tạo hai phiên bản hồ sơ khác nhau âm thầm cho hai audience. Request lặp/CAS/audit/outbox giữ nền; lỗi không đổi current publication.

**DPR-06 — Bản giới hạn đủ để đánh giá, không phải teaser.** Hồ sơ sớm có thể hiển thị đầy đủ description, lĩnh vực/chương trình/công việc, địa điểm, lịch, điều kiện, khả năng hướng dẫn, ảnh và source labels đã được chọn công bố. Không khóa nội dung giới thiệu hữu ích chỉ vì chưa application. Website chính thức HTTPS và số chỗ dự kiến là các nhóm lựa chọn riêng; có nhãn tự khai, không biến thành capacity/Cooperation đã duyệt.

Hoạt động/timeline được thiết kế cho cả hai audience, nhưng chỉ có số/item khi từng nguồn/definition/privacy/release của chính audience đó đủ. Chưa có adapter thì không phát hành số; không bắt buộc tổ chức mới có lịch sử để publish. Không cung cấp contacts EMAIL/PHONE trong discovery hiện tại; website tổ chức là ngoại lệ được lựa chọn riêng, không thu thập tự động. Không PII/giấy tờ/reviewer notes/student data hoặc quan hệ riêng với workspace người xem. Bảng field chi tiết và ví dụ có trong governance/UX.

### 18.5 Tìm kiếm, CTA và contract delta

**DPR-07 — Tìm kiếm.** Giữ filter tên/loại/ngành mapping/địa phương/thời gian/tiếp nhận; count/facets chỉ trong scope. Sort tên chuẩn hóa+ID, page25/max100; không ưu tiên lâu năm/số lịch sử/điểm AI. Policy ban đầu đề xuất60 reads/identity/60s bằng shared store,429/Retry-After, không export bulk. Đây là lựa chọn cần kiểm tải, không cam kết chống mọi scraping.

**DPR-08 — Hành động.** Discovery cho phép đọc/tìm hiểu nhưng không tạo request hoặc thông báo tới đối tác. CTA hoàn tất/theo dõi xác minh đúng application hoặc danh sách để chọn; chưa application thì bắt đầu có chủ đích. Full reader vẫn cần hai org/profiles/current grants/quota và current receiver trước lệnh gửi. Chưa bàn giao kết nối ở lượt4 thì nói chưa khả dụng, không báo gửi thành công giả. Known partners đi T5 trực tiếp theo guard nền vẫn hợp lệ.

**DPR-09 — Thu hồi đúng phạm vi.** Mỗi request kiểm viewer identity/proof, org/content policy, publication/release và file/signal validity. Current mandate kiểm khi quản lý/nhận kết nối, không thêm thành điều kiện phục vụ snapshot. Xóa cache/revoke object URL khi mất scope/đổi audience; private/no-store, Range cùng guard. Không hứa thu hồi bytes người xem đã lưu.

**DPR-10 — Tương thích.** Không auto-opt-in, không tự tạo proof/mandate/bulk VERIFIED, không reset DB hoặc sửa checksum cũ. Bổ sung versioned eligibility ports tách `canManageProfile`, `canReceiveNewConnections`, `canViewPublication(audience)`. Candidate discovery routes, release groups/schema, privacy, errors/permission/audit, publisher invitation outbox và retention phải vào G1 delta version mới; chưa sửa bundle v1 niêm phong. Rollback tắt reader mới, giữ history và dữ liệu nền.

**DPR-11 — Hoạt động và backlog.** Một layout mới/lâu năm; dữ liệu có source/definition/asOf/release hoặc state rõ. Không điểm uy tín, không tự duyệt. Bookmark/lưu quan tâm và AI hỗ trợ soạn/tags là backlog **OUT_OF_CURRENT_DELTA**, không API/schema/UI thao tác thật hoặc dependency trong lượt3/4 khi chưa chốt contract riêng. Các guard AI mô tả cho tương lai không biến thành Must implementation hiện tại; không đổi matching/model/lab.

### 18.6 Danh bạ có nội dung khi ra mắt

**DPR-12 — Mời công bố tự nguyện.** Bổ sung onboarding publisher vào lượt3:

1. Người vận hành có purpose phù hợp lập danh sách ứng viên từ organization hiện có, VERIFIED và authority nguồn đủ. Chỉ xem metadata vận hành được phép. Không dùng dữ liệu partner directory chưa công bố để làm marketing công khai.
2. Xác định người hiện có quyền quản lý profile. Không có người đủ quyền thì đưa việc recovery trong luồng nền; không seed role/mandate hoặc gửi quyền cho nhân sự cũ. Gửi thông báo mời qua kênh nền khi chính sách thông báo cho phép; đây là lời mời xem và quyết định, không phải opt-in.
3. Người nhận đăng nhập → recheck current authority → xem lợi ích và audience thật → soạn hồ sơ nếu chưa có, hoặc xem projection từ bản đã published → preview hai audience → chọn nhóm chia sẻ → xác nhận. Không tự scrape website, tải logo công khai, hoặc lấy giấy tờ/PII để điền profile.
4. Đồng ý hợp lệ mới tạo release theo version/CAS. Từ chối/bỏ qua/hết hạn không thay publication hoặc audience. Trạng thái invitation gồm cần mời/đã mời/đã đọc/đồng ý/từ chối/hết hạn; invite status không thay release authority. Cùng campaign+org+audience không gửi trùng; dùng outbox/quota/retry nền, hủy pending nếu mất authority. Có từ chối lời mời/không nhắc lại chiến dịch, tách thông báo bảo mật bắt buộc.
5. Dashboard ra mắt chỉ đếm nguồn thật: hồ sơ hợp lệ đã opt-in theo loại/ngành/địa phương, lời mời chưa xử lý và lỗi gửi. Đây là metadata quản trị, không public số organization ẩn. Chưa đặt ngưỡng số đối tác tối thiểu hoặc KPI chuyển đổi khi chưa có căn cứ sản phẩm.

Danh bạ trống phân biệt: không có hồ sơ phát hành cho audience, filter không khớp, đang tải và nguồn lỗi. Trống thật có hướng dẫn xác minh/giới thiệu tổ chức, giữ đường quay lại; không ép application chỉ để xem số giả. Hướng dẫn nền tảng hoặc trang mô phỏng có thể mở riêng, luôn có nhãn DEMO và không vào kết quả/count/sort của đối tác thật. Không thêm card tổ chức cũ chưa opt-in, số thành tích hoặc logo đối tác để làm đầy màn.


## 19 Bàn giao trong đúng bốn lượt

Thiết kế tích hợp review02 ngày29/11/2026. Giữ đúng bốn lượt; bổ sung luồng mời công bố trong lượt3 và sửa predicate hiển thị/nhận kết nối, không làm lại lượt1/2 hoặc tạo lượt5. Trạng thái code/QA giữ theo biên nhận riêng; review này không sửa ứng dụng.

### 19.1 Bốn lượt và ranh giới

| Lượt | Phạm vi hợp nhất | Hiện trạng | Cách xử lý yêu cầu mới |
| --- | --- | --- | --- |
| 1 — Đăng ký và gửi hồ sơ | Identity ACTIVE, email proof, application, minh chứng, MST, snapshot, lịch sử | Đã triển khai/kiểm tự động trong phạm vi biên nhận BATCH_01_RESULT | Giữ nền email proof. CTA sau proof vào khám phá là phần tích hợp thêm của lượt3; chưa có nghĩa lượt1 đã có discovery |
| 2 — Duyệt và vận hành tổ chức | Admin review, cấp quyền/mandate/membership nguyên tử, kỳ/catalog/cán bộ, thay đại diện/identity, suspend/restore, maker-checker, emergency | Đã triển khai/kiểm tự động trong phạm vi BATCH_02_RESULT | Kế thừa legal/current authority; nối ba predicate độc lập ở lượt3, không biến primary mất quyền thành publication bị ẩn hoặc ghi lại receipt lượt2 |
| 3 — Tệp nhiệm vụ và danh bạ | T5 evidence reader; URL hoặc bộ tệp và revisions; profile/media; preview, publish/unpublish; danh bạ đầy đủ và khám phá sớm email-proof | Chưa bắt đầu implementation | Thực hiện UX/guard/release và mọi trạng thái hoạt động ngay ở lượt này. Không yêu cầu application để khám phá; kết nối thật còn ở lượt4 |
| 4 — Kết nối và kiểm tổng thể | Request hai chiều, thông tin bổ sung, hạn/quota/nhắc việc, relation/T5; ReviewCase; projection/thông báo; nguồn hoạt động và hồi quy/upgrade/load/E2E | Chưa bắt đầu implementation | Nối lịch sử theo nguồn được chứng minh; chỉ bật metric đủ contract/privacy. Hoàn tất hành trình từ khám phá sớm tới hợp tác/nộp sản phẩm |

Lượt3 không quay lại sửa toàn bộ lượt1/2. Chỉ thêm port/guard/CTA cần thiết cho tính năng mới và chạy hồi quy phù hợp. Nếu phát hiện lỗi nền, sửa trong work package đang làm, ghi rõ regression; không dùng delta để reset DB, cấp quyền hoặc dựng proof.

### 19.2 Phần bổ sung nền ở đầu lượt3

| Work package | Đặc tả cần thực hiện | Owner | Bằng chứng đầu ra |
| --- | --- | --- | --- |
| B3-00 | Chốt delta DEC-01/02/NET-DIR và G1 schema/API/policy/ports/errors/retention; thêm release additive, reader allowlist và current visibility | T1/T5 | Contract delta version mới; manifest/diff; không sửa niêm phong v1 |
| B3-01 | Read-only discovery eligibility từ account/proof/restriction, không application; CTA từ xác thực/onboarding, chọn đối tác trước khi xin quyền | T1/FE | ACTIVE+proof/noapplication thành công; chưaproof và session cũ deny; không membership được cấp |
| B3-02 | Tách current profile management, receiver readiness và publication visibility; legal/source labels; SELF tách workspace | T1/T5 | Mất mandate chặn actor, thiếu receiver tạm ngừng nhận; snapshot/release hợp lệ không tự ẩn |

Đây là công việc nằm trong lượt3, không phải lượt triển khai thứ5. Các endpoint/port delta chưa có thì tính năng chưa bật; không dùng frontend giả quyền để đi trước.

### 19.3 Chi tiết lượt3

| Work package | Hành vi bàn giao | Ràng buộc hoàn thành |
| --- | --- | --- |
| B3-03 — Minh chứng T5 | Người trường đúng scope mở metadata/content/Range của đúng snapshot và CLEAN | Không dùng globalAdmin hoặc quyền application đọc hồ sơ T5; thiếu adapter503/deny có căn cứ |
| B3-04 — Nộp sản phẩm | Sinh viên chọn URL HTTPS hoặc1–20 PDF/ZIP20MiB đã CLEAN đúng assignment; submit/revision nguyên tử, giữ bộ/version cũ | Giữ guard Placement/Case/task/version và URL hiện hữu; một tệp lỗi từ chối cả bộ; history/reviewer tải đúng phiên bản |
| B3-05 — Hồ sơ và ảnh | Một profile/org, nội dung tự khai, legal read-only, ảnh PNG/JPEG2MiB sanitize/scan, placeholder, dirtyguard | Không tự VERIFIED/publish, không lấy PII làm contacts; no-logo vẫn xuất bản được khi đủ nội dung |
| B3-06 — Preview/publication | Preview theo hai audience, snapshot nguyên tử, audience release opt-in/versioned, tắt sớm khác gỡ toàn bộ | Nháp không lộ; dữ liệu cũ defaultfalse; cập nhật có xác nhận nội dung sớm; file/caches theo currentvisibility |
| B3-07 — Khám phá | ACTIVE+proof không application; mục đích tìm hiểu tự chọn, intro đầy đủ; website/số dự kiến/hoạt động theo nhóm release; full workspace giữ nền | Scope trước count/facets; audience copy thật, no EMAIL/PHONE/student/private data; nguồn hoạt động chưa đủ thì state |
| B3-08 — UX lịch sử | Cùng layout mới/lâu năm, cả bảy trạng thái nguồn, phần giải thích source/asOf; owner không sửa số | Chưa có adapter không trả số0 hoặc fixture; không sao/score/tuổi đời ưu tiên |
| B3-09 — Hồi quy lượt3 | Kiểm deny/deeplink/media/Range/withdrawrelease, session/mandate, publishrace, dirtyforms, mobile/keyboard và file submissions | Runtime thực có báo cáo; prototype không thay securitytest; cuối lượt ghi phạm vi đạt/chưa đạt rồi dừng |
| B3-10 — Nội dung ra mắt | Mời current manager tổ chức hiện có; preview/chọn nhóm/tự opt-in; từ chối/để sau, dedup/quota; empty-launch riêng filter-empty/lỗi | Không gửi thư trong công việc thiết kế; invitation không cấp quyền hoặc tự publish; không profile/card/số mẫu trong danh bạ thật |

**Đầu ra người dùng nhìn thấy cuối lượt3:** đăng ký và proof xong có thể khám phá; tổ chức đã duyệt có thể soạn/công bố hồ sơ; profile mới/lâu năm cùng hình thức; sản phẩm nhiệm vụ có URL hoặc tệp thật. Nút kết nối tại thời điểm chưa bàn giao lượt4 phải nói “Chức năng đề nghị trao đổi chưa khả dụng”, không tạo request hoặc thông báo thành công giả. Bản UX tổng thể đã thiết kế hành động cuối cùng, còn runtime theo gate.

### 19.4 Chi tiết lượt4

| Work package | Hành vi bàn giao | Ràng buộc hoàn thành |
| --- | --- | --- |
| B4-01 — ConnectionRequest | Hai chiều trường↔DN; inputkhôngPII/fileprivate; unique openpair, expectedVersion/idempotency, REQUEST_INFO/supplement/ACCEPT/DECLINE/withdraw/close | Giữ30ngày/7ngày/10requests24h/reminder7/21 theo policy gốc; không auto ACCEPT hoặc kéo dài hạn |
| B4-02 — Relation và T5 | CTA theo cặp được phép, phân biệt connection/schoolverification/Cooperation/Placement; request cũ và đối tác quen đi T5 trực tiếp | Không biến accepted thành hợp tác được duyệt, không chặn T5 hợp lệ vì thiếu connection |
| B4-03 — Hoạt động nguồn | Review từng metric trong dictionary; viết adapter/readmodel chỉ cho source/state/coverage/consent đủ; hiển thị giá trị/asOf/định nghĩa được phép | MembershipSince không lấy createdAt giả; approvedPartners không gọi đã hoàn thành; completion metric thiếu source thì chưa bật và ghi lý do bàn giao |
| B4-04 — ReviewCase và governance | Case/entries/evidence đúng purpose, independentreview, phản hồi/phân xử, notification; nối căn cứ vào governance đã có | Không lộ cáo buộc/PII; quyết định thay quyền vẫn hai người; không sửa authority qua một statuscase |
| B4-05 — Hoàn thiện UX liên module | Current names/projections, deep links/việc cần làm/readiness, nguyện vọng/báo cáo, timezone, no rawUUID; nguồn pháp lý/hoạt động tách | Không giả màn/menu/số liệu; lỗi nguồn giữ input và ranh giới quyền |
| B4-06 — Kiểm tổng thể | Clone/clean/mixedlineage upgrade, concurrent/deny/replay/worker/cache, scan/mail/DB/browser, list/importload và E2E | Thông số/coverage/log thực; LIVE tách kiểm được phép; không lấy fixture/ảnh thay QA/R31 |

**Gate metric trong lượt4:** mỗi metric nhận một kết luận READY_TO_IMPLEMENT hoặc WITHHELD_WITH_REASON cùng sourceowner/definition/privacy. Chỉ kết luận READY và testpass mới phát hành số. Metric chưa đủ căn cứ được giữ trạng thái UI thiết kế sẵn và ghi limitation; không tự thêm nguồn/định nghĩa để đủ bảng, không gọi tất cả metric là xong. Quyết định này không tạo lượt5 bắt buộc.

### 19.5 Tiêu chí đóng từng lượt với delta mới

- **Lượt1/2:** biên nhận cũ giữ nguyên; lỗi mới do tích hợp có regressionreceipt riêng. Chưa đủ căn cứ gọi tất cả ORG/NET đã QAaccepted chỉ vì có unit/integration.
- **Lượt3:** các package B3-00..10 có source/contract/tests đúng phạm vi; discovery đủ hữu ích và audience copy rõ; từ chối lời mời không thành release; opt-in/media không rò, profile/revisions/scan giữ dữ liệu cũ. Hoạt động UI không đòi số chưa có nguồn. G3/G4 theo evidence, không gộp hoàn tất G5/G6.
- **Lượt4:** hoàn tất connection và điểm nối theoNET-CON, ReviewCase, sourcegate hoạt động, regression/upgrade/load và handoff. Thiếu dữ liệu vận hành/metric/LIVE hoặc QA phải ghi rõ, không tự tuyên bố đạt.
- Dừng và báo sau mỗi lượt theo kế hoạch người dùng đã yêu cầu; không tự chuyển lượt hoặc deploy.

### 19.6 Hành trình E2E cuối bốn lượt

1. Chưa account → đăng ký/xác thực → ACTIVE khôngrole, khôngapplication → khám phá được chỉ hồ sơ opt-in; không gửi request được.
2. Bắt đầu application có chủ đích → upload/scan/MST → Adminđộc lậpduyệt → đăng nhập lại → mandate/membership đúng phạm vi.
3. Trường thiết lập kỳ/catalog/cán bộ; hai bên soạn/preview/publication, chọn audience rõ. Bên chưa publish vẫn có thể đọc fullscope, chưa gửirequest.
4. Hai bên đủ guard → request → bổ sung/phản hồi/accepted → schoolverification và Cooperation theoT5 → nomination/invitation/consent/share → PlacementACTIVE.
5. Sinh viên nhiệm vụ → nộp bộ tệp → review/revision → giữ bộ cũ; người reviewer đọc file đúngcurrentrights.
6. Nguồn hoạt động đủ định nghĩa ghi event/readmodel → số/timeline theo release đúng audience. Rút release/unpublish/hạn chế tổ chức hoặc nội dung chặn theo scope; một người mất mandate không tự ẩn snapshot/release hợp lệ. Không current receiver thì tạm ngừng nhận, không tự hủy hợp tác/Placement.
7. Mời tổ chức cũ → người có quyền xem và tự đồng ý → có hồ sơ thật trong discovery. Từ chối/không phản hồi thì không hiện; empty-launch không trộn dữ liệu mẫu. Bookmark và AI vẫn ngoài delta, không là điều kiện đóng lượt.

Đường đối tác quen đi T5 không connection vẫn được kiểm riêng. Một application bị reject không tự cấm SELF discovery; account restricted thì deny dù đang mở tab. Các tình huống có trong64 ca delta và ca kế thừa; tất cả ca mới NOT_RUN.

### 19.7 Cách đọc ma trận phân bổ

`FOUR_BATCH_TRACEABILITY.json` map65 NET,36 ORG và12 DPR delta;64 ca mới vẫn NOT_RUN, ca AI chỉ áp dụng nếu contract tương lai được chốt và không là ca bắt buộc hiện tại. Đây là phân công phạm vi, không runtime signoff. Yêu cầu cắt ngang kiểm lại ở nơi dùng và lượt4; backlog bookmark/AI không được lồng vào work package hiện tại.


## 20 Đối chiếu sáu yêu cầu review

Review02 ngày29/11/2026. Bản này trả lời sáu điểm của người dùng, không phê duyệt delta hay sửa quyết định v1.0.

| Yêu cầu review | Vấn đề ở review01 | Cách sửa trong review02 | Nơi đọc |
| --- | --- | --- | --- |
| 1 Audience | ACTIVE+proof rộng hơn đối tượng trường/DN nhưng consent chưa đủ rõ | Giữ điều kiện khám phá không application; mục đích trường/DN tự chọn không là affiliation. Copy nói mọi cá nhân ACTIVE+proof, gồm sinh viên/người tìm hiểu | DPR-01/04, bảng so sánh phương án |
| 2 Nội dung hữu ích | Bản đầu bỏ description/website/số dự kiến/activity khiến dễ thành teaser | Giới thiệu đầy đủ và nhu cầu/điều kiện/hướng dẫn; website/số dự kiến/hoạt động là nhóm chọn riêng, cùng source/privacy. Full thêm quan hệ/kênh/hành động riêng | DPR-06, governance allowlist, UX mục3 |
| 3 Mất đại diện | Không primary thì tự ẩn publication, buộc đại diện mới republish | Rút quy tắc đó. Ba predicate quản lý/nhận/hiển thị độc lập; mất mandate không tự rút bản hợp lệ, thiếu receiver chỉ tạm ngừng nhận | DPR-03/09, ma trận sự kiện, DP-AC-26/28/52..55 |
| 4 Nội dung ra mắt | Defaultfalse nhưng chưa có luồng mời rõ | DPR-12/B3-10: mời đúng current manager, preview/chọn/tự đồng ý; từ chối/noresponse không effect; launch-empty và DEMO tách kết quả | DPR-12, UX mục10, DP-AC-56..63 |
| 5 Mockup | Mẫu chính có DN, còn ít trường hợp trường mới/lâu năm và empty/invitation | Bổ sung trường/DN mới/lâu năm, quản lý/release groups, invitation, mất receiver và empty-launch; desktop/mobile cùng style | UX mục11 và thư mục mockup review02 |
| 6 Backlog | Có thể bị hiểu AI/bookmark là “sau luồng chính” nhưng vẫn trong bốn lượt | OUT_OF_CURRENT_DELTA, không API/nút thật hoặc gate bắt buộc; ca AI chỉ tương lai có contract riêng | DPR-11, UX mục12, DP-AC-64 |

### Giữ nguyên

65 NET/36 ORG kế thừa không bị xóa khỏi phân bổ bốn lượt. Những dòng NET cần delta được diễn đạt lại chỉ ở bản review mới; v1.0/contract niêm phong và biên nhận lượt1/2 nguyên trạng. Không thay T5 consent/share/Placement, không điểm uy tín hoặc tự approve. Hoạt động còn thiếu nguồn chỉ có state, không số giả.

### Cần chốt ở delta trước implementation

Audience disclosure và field groups; source/retention của release và invitation; ba predicate/owner ports, đặc biệt current receiver check; oneOf/projection/schema/error/audit; policy notification/reminder theo nền; source/privacy từng metric từng audience. Đây là một delta thống nhất để review, không yêu cầu mở lại11 quyết định v1.0.

Các ca mới NOT_RUN; mockup chỉ để review. Không ứng dụng/DB/provider/email thật/deploy thay đổi trong công việc này.


## 21 Quyết định sản phẩm và Contract delta RC1

QD-01..07 của người dùng chốt định hướng discovery, công bố tự nguyện, nội dung, ba predicate, hồ sơ công bằng, metric có nguồn và bốn lượt. Không sửa DEC v1.0 đã niêm phong: thay đổi áp dụng qua delta mới được chỉ rõ. Các câu “đề xuất/chờ chốt” của §18–20 là lịch sử review; trong phạm vi QD-01..07 đọc theo [quyết định và errata RC1](../../contracts/extensions/partner-directory-v1.1-delta-rc1/PRODUCT_DECISIONS_AND_ERRATA.md). Contract RC1 và mockup vẫn chờ review, không là quyền triển khai.

Dùng [Contract delta](../../contracts/extensions/partner-directory-v1.1-delta-rc1/README.md) cho API/DTO/predicate/projection/migration/metric và acceptance mới. Lượt3 vẫn giữ T5 evidence và task files/revisions theo kế hoạch trước, thêm phạm vi directory QD-07. Lượt4 giữ connections/ReviewCase/tích hợp và nguồn hoạt động đủ gate. Không bắt đầu lượt3/4 trong công việc thiết kế này.
