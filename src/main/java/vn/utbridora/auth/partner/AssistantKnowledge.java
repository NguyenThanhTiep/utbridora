package vn.utbridora.auth.partner;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.partner.AssistantController.*;

@Component
public class AssistantKnowledge {
    record Topic(String intent, String keywords, String question, String instructions, List<Action> actions) {}
    record Guidance(String reply, List<Action> actions, List<String> suggestions) {}
    record Article(String id, String category, String title, String summary) {}
    record Reviews(long count, double average) {}
    record Context(boolean publicPage, String role, String subRole, Topic screen, List<Topic> topics, List<Article> articles, Reviews reviews) {
        boolean isMentor() { return "MENTOR".equals(subRole); }
        boolean isHr() { return "ENTERPRISE".equals(role) && "HR".equals(subRole); }
    }

    private static final String MENTOR_WORKFLOW_QUESTION = "Tạo tài khoản và luồng hoạt động của Mentor thế nào?";
    private static final String MENTOR_WORKFLOW = "1. Mở email kích hoạt và thiết lập tài khoản nếu chưa có.\n"
        + "2. Vào Lời mời hướng dẫn và bấm Chấp thuận nếu lời mời còn chờ nhận nhóm.\n"
        + "3. Mở Nhóm được giao để dùng Bảng công việc, AI chia việc và @chatbot trong Trao đổi nhóm.\n"
        + "4. Nhận xét bài nộp, báo cáo tuần và chấm Đánh giá thực tập.";

    private static final Topic INTRO = topic("PUBLIC_INTRO", "giới thiệu|lợi ích|nền tảng|giúp ích|dùng làm gì|tham gia được gì|phục vụ ai",
        "UTBridora hỗ trợ những ai?", "UTBridora kết nối nhà trường, doanh nghiệp và sinh viên trong đào tạo và thực tập. Nhà trường tìm đối tác và điều phối thực tập, doanh nghiệp tìm ứng viên, còn sinh viên tìm cơ hội và theo dõi tiến độ.",
        action("Xem lợi ích", "scroll", "#loi-ich"), action("Xem quy trình 4 bước", "scroll", "#quy-trinh"));

    private static final Topic REGISTRATION = topic("PUBLIC_REGISTRATION", "đăng ký|tạo tài khoản|đại diện|xác thực email|48 giờ|onboarding",
        "Tổ chức đăng ký như thế nào?",
        "Nhập email tại Đăng ký tổ chức. Mở liên kết xác thực dùng một lần trong 48 giờ và đặt mật khẩu. Sau khi đăng nhập, nộp hồ sơ tổ chức cùng minh chứng quyền đại diện. Quản trị viên duyệt hồ sơ trước khi cấp quyền kết nối.",
        action("Đăng ký tổ chức", "link", "/dang-ky-to-chuc"), action("Đăng nhập", "link", "/dang-nhap"));
    private static final Topic STUDENT_PUBLIC = topic("PUBLIC_STUDENT_ACTIVATION", "sinh viên|kích hoạt|lời mời|nguyện vọng|báo cáo tuần|cơ hội",
        "Sinh viên bắt đầu từ đâu?",
        "Sinh viên kích hoạt tài khoản qua email mời của nhà trường, không dùng biểu mẫu đăng ký tổ chức. Hãy mở đúng liên kết trong email để đặt mật khẩu. Sau khi đăng nhập, bạn có thể hoàn thiện hồ sơ năng lực, xem cơ hội, gửi nguyện vọng, phản hồi lời mời, nộp báo cáo tuần và xem đánh giá theo quyền được cấp.",
        action("Đăng nhập", "link", "/dang-nhap"), action("Xem câu hỏi thường gặp", "scroll", "#faq"));
    private static final Topic PROCESS = topic("PUBLIC_PROCESS", "quy trình|hợp tác|kết nối|bước|nhà trường|doanh nghiệp",
        "Quy trình kết nối gồm những bước nào?",
        "Quy trình gồm 4 bước: đăng ký và xác thực email, hoàn thiện hồ sơ tổ chức, xác minh bởi trường và nền tảng, rồi kết nối hợp tác theo quyền được cấp.",
        action("Xem quy trình 4 bước", "scroll", "#quy-trinh"), action("Xem lợi ích", "scroll", "#loi-ich"));
    private static final Topic PRIVACY = topic("PUBLIC_PRIVACY", "bảo mật|riêng tư|danh bạ|quyền riêng tư|faq|câu hỏi thường gặp|liên hệ",
        "Ai có thể xem hồ sơ đối tác?",
        "Khách chỉ xem thông tin được công bố trên trang Mạng lưới đối tác. Danh bạ và hồ sơ chi tiết chỉ được mở theo quyền sau khi đăng nhập. Hệ thống kiểm tra quyền đại diện và phạm vi tổ chức trước khi cho thực hiện kết nối.",
        action("Xem câu hỏi thường gặp", "scroll", "#faq"), action("Đăng nhập", "link", "/dang-nhap"));
    private static final Topic ARTICLES = topic("PUBLIC_ARTICLE", "bài viết|tin tức|góc kết nối|đọc bài",
        "Có bài viết nào mới?", "Bạn có thể xem các bài viết đã xuất bản ở Góc kết nối.", action("Xem bài viết", "scroll", "#bai-viet"));
    private static final Topic REVIEWS = topic("PUBLIC_REVIEW", "đánh giá|nhận xét|điểm trung bình|số sao|mấy sao|xếp hạng|phản hồi cộng đồng",
        "Xem đánh giá cộng đồng ở đâu?",
        "Đăng nhập để gửi đánh giá với tư cách của bạn. Đánh giá hợp lệ sẽ hiển thị ngay sau khi gửi. Quản trị viên có thể ẩn đánh giá khi cần.",
        action("Gửi đánh giá", "review", "open"), action("Xem đánh giá", "scroll", "#danh-gia"),
        action("Lọc 5 sao", "review", "star:5"), action("Lọc 4 sao", "review", "star:4"),
        action("Lọc 3 sao", "review", "star:3"), action("Lọc 2 sao", "review", "star:2"), action("Lọc 1 sao", "review", "star:1"));

    private static final Map<String,List<Topic>> PORTALS = Map.of(
        "SCHOOL_STAFF", List.of(
            route("SCHOOL_STAFF_SETUP", "kỳ thực tập|danh mục ngành|tạo kỳ|thiết lập", "Thiết lập kỳ ở đâu?", "Vào Vận hành tổ chức, tạo kỳ thực tập và chuẩn bị danh mục ngành trước khi kích hoạt kỳ.", "Vận hành tổ chức", "/school/setup"),
            route("SCHOOL_STAFF_SETUP", "phân công|cấp quyền|cán bộ|xác nhận coordinator|coordinator doanh nghiệp", "Phân công cán bộ và xác nhận Coordinator thế nào?", "Chọn trường và kỳ tại Phân công quyền cán bộ để cấp quyền cho cán bộ trường hoặc xác nhận Coordinator phía doanh nghiệp (giúp Coordinator cấp phân công HR quản lý đợt thực tập).", "Phân công quyền cán bộ", "/workspace/delegations"),
            route("SCHOOL_STAFF_STUDENT_IMPORT", "danh sách sinh viên|nhập sinh viên|kích hoạt|nhập danh sách|csv", "Mời sinh viên kích hoạt ở đâu?", "Mở Danh sách và kích hoạt, kiểm tra quyền nhập danh sách theo kỳ, chọn kỳ và tải file CSV (xem trước dòng hợp lệ) rồi xác nhận nhập để gửi thư mời kích hoạt tài khoản cho sinh viên.", "Danh sách và kích hoạt", "/school/students"),
            route("SCHOOL_STAFF_REVIEW", "xác minh|hồ sơ doanh nghiệp|mst|tra cứu mst", "Duyệt xác minh doanh nghiệp ở đâu?", "Mở Xác minh doanh nghiệp, kiểm tra thông tin đăng ký, minh chứng và kết quả tra cứu MST hỗ trợ, rồi chọn phê duyệt, yêu cầu bổ sung hoặc từ chối kèm căn cứ.", "Xác minh doanh nghiệp", "/school/verifications"),
            route("SCHOOL_STAFF_REVIEW", "hợp tác|duyệt nhu cầu|đề nghị", "Duyệt đề nghị hợp tác ở đâu?", "Mở Duyệt hợp tác, xem nhu cầu thực tập và tiêu chí kỹ năng. Chọn phê duyệt (APPROVED), yêu cầu bổ sung hoặc từ chối và ghi rõ căn cứ.", "Duyệt hợp tác", "/school/cooperations"),
            route("SCHOOL_STAFF_MATCHING", "đối chiếu|matching|đề cử", "Đối chiếu hồ sơ thế nào?", "Chọn nhu cầu đã duyệt tại Đối chiếu hồ sơ, chạy đối chiếu tự động theo ngành và kỹ năng, xem nhóm sinh viên đáp ứng rồi chọn đề cử.", "Đối chiếu hồ sơ", "/school/matching"),
            route("SCHOOL_STAFF_MATCHING", "đề xuất|mời sinh viên|chia sẻ|consent", "Theo dõi đề xuất sinh viên ở đâu?", "Mở Đề xuất sinh viên để theo dõi lời mời, sự đồng ý (consent) của sinh viên và cấp chia sẻ hồ sơ đúng phạm vi trước khi doanh nghiệp xem và phản hồi.", "Đề xuất sinh viên", "/school/proposals"),
            route("SCHOOL_STAFF_MATCHING", "nguyện vọng|rà soát", "Rà soát nguyện vọng ở đâu?", "Chọn kỳ và trạng thái tại Rà soát nguyện vọng, mở từng nguyện vọng sinh viên gửi để xem nội dung và ghi nhận kết quả rà soát.", "Rà soát nguyện vọng", "/school/preferences"),
            route("SCHOOL_STAFF_FOLLOWUP", "theo dõi|hồ sơ thực tập|đóng hồ sơ|kết thúc thực tập|nhận xét chất lượng", "Theo dõi và đóng hồ sơ thực tập ở đâu?", "Mở Theo dõi hồ sơ thực tập, chọn đúng phạm vi trường và kỳ để xem tiến độ, báo cáo tuần, ghi nhận chất lượng nội bộ và đóng hồ sơ (Hoàn thành bình thường khi đủ ngày, nhiệm vụ hoàn tất, báo cáo đã nhận xét và đánh giá đã công bố).", "Theo dõi hồ sơ thực tập", "/school/internship-cases"),
            route("SCHOOL_STAFF_FOLLOWUP", "đánh giá|công bố|xem điểm|rubric|chính sách xem điểm", "Công bố đánh giá và thiết lập rubric ở đâu?", "Tại Đánh giá thực tập, chọn trường và kỳ để tạo/áp dụng rubric chấm điểm, xem đánh giá Mentor đã gửi (SUBMITTED), kiểm tra chính sách cho sinh viên xem điểm, nhập căn cứ và công bố (PUBLISHED) nếu có quyền.", "Đánh giá thực tập", "/workspace/evaluations"),
            route("SCHOOL_STAFF_MATCHING", "báo cáo|thống kê", "Xem thống kê đối chiếu ở đâu?", "Chọn kỳ cần xem để theo dõi các lượt đối chiếu và kết quả gần nhất của từng nhu cầu.", "Thống kê đối chiếu", "/school/reports"),
            route("SCHOOL_STAFF_FOLLOWUP", "tổng quan", "Tổng quan nhà trường có gì?", "Trang Tổng quan giúp bạn xem số liệu thực tập, thông báo gần đây và hồ sơ cần xử lý. Chọn kỳ thực tập để xem đúng phạm vi.", "Tổng quan", "/school/overview"),
            route("SCHOOL_STAFF_FOLLOWUP", "tiếp nhận|kích hoạt tiếp nhận|sinh case|placement", "Duyệt và kích hoạt tiếp nhận thực tập ở đâu?", "Mở Tiếp nhận thực tập để xem các hồ sơ doanh nghiệp đã quyết định tiếp nhận, phê duyệt và kích hoạt thành ACTIVE (tự động sinh Case thực tập IN_PROGRESS để HR đưa vào đợt và chia nhóm).", "Tiếp nhận thực tập", "/school/placements"),
            route("SCHOOL_STAFF_FOLLOWUP", "thông báo", "Mở thông báo ở đâu?", "Trang Thông báo tập hợp các cập nhật về hồ sơ xác minh, đề nghị hợp tác và tiếp nhận. Chọn một thông báo để mở hồ sơ liên quan.", "Thông báo", "/school/notifications"),
            route("SCHOOL_STAFF_MATCHING", "tuyển chọn|phỏng vấn|sàng lọc", "Theo dõi tuyển chọn và phỏng vấn ở đâu?", "Mở mục Tuyển chọn để theo dõi kế hoạch sàng lọc (phỏng vấn hoặc bài test), lịch phỏng vấn và kết quả tuyển chọn của sinh viên thuộc trường.", "Tuyển chọn", "/tuyen-chon"),
            route("SCHOOL_STAFF_FOLLOWUP", "freelance|dự án ngắn hạn|offer freelance|duyệt dự án freelance", "Duyệt và theo dõi dự án Freelance ở đâu?", "Mở mục Freelance để xét duyệt dự án ngắn hạn doanh nghiệp gửi lên trước khi công bố, đồng thời theo dõi ứng tuyển và thỏa thuận liên quan trong phạm vi nhà trường.", "Freelance", "/freelance"),
            route("SCHOOL_STAFF_REVIEW", "hồ sơ công bố|hồ sơ tổ chức của tôi|đăng ký tổ chức", "Quản lý hồ sơ công bố của nhà trường ở đâu?", "Mở Hồ sơ tổ chức của tôi để cập nhật giới thiệu trường, ngành đào tạo, phạm vi công bố trên Mạng lưới đối tác; theo dõi hồ sơ đăng ký và quyền đại diện tại Hồ sơ đăng ký tổ chức.", "Hồ sơ tổ chức của tôi", "/partners/manage"),
            route("SCHOOL_STAFF_REVIEW", "kết nối đối tác|mạng lưới đối tác|hồ sơ công bố|rà soát sự cố", "Quản lý kết nối mạng lưới đối tác ở đâu?", "Mở Kết nối đối tác để duyệt hoặc gửi lời mời kết nối với doanh nghiệp, cập nhật hồ sơ công bố tại Hồ sơ đối tác và gửi phản ánh tại Hồ sơ rà soát khi có sự cố.", "Kết nối đối tác", "/partners/connections"),
            route("SCHOOL_STAFF_SETUP", "quản lý quyền|phân quyền chi tiết|mời thành viên|thành viên trường", "Quản lý phân quyền và mời thành viên tổ chức ở đâu?", "Mở Quản lý quyền để xem và điều chỉnh quyền theo từng khu vực nghiệp vụ, hoặc vào Lời mời thành viên tổ chức để mời cán bộ mới tham gia quản lý trường.", "Quản lý quyền", "/workspace/permissions"),
            route("SCHOOL_STAFF_SETUP", "danh mục kỹ năng|kỹ năng chuẩn", "Xem danh mục kỹ năng ở đâu?", "Mở Danh mục kỹ năng để tra cứu bộ kỹ năng chuẩn dùng cho hồ sơ sinh viên và đối chiếu nhu cầu doanh nghiệp.", "Danh mục kỹ năng", "/danh-muc/ky-nang"),
            route("SCHOOL_STAFF_SETUP", "đổi mật khẩu|tài khoản của tôi|bảo mật tài khoản", "Đổi mật khẩu và xem tài khoản ở đâu?", "Mở Tài khoản của tôi (hoặc bấm vào tên tài khoản ở góc trên phải) để đổi mật khẩu và kiểm tra vai trò, phạm vi tổ chức đang hoạt động.", "Tài khoản của tôi", "/tai-khoan")),
        "ENTERPRISE", List.of(
            route("ENTERPRISE_DEMAND", "nhu cầu|tạo nhu cầu|gửi hợp tác|bản nháp|tiếp theo", "Tạo nhu cầu xong làm gì?", "Tại Nhu cầu thực tập, chọn trường đã duyệt xác minh cho doanh nghiệp và kỳ phù hợp. Lưu bản nháp, rồi bấm Gửi hợp tác để trường xét duyệt. Theo dõi phản hồi trong Thông báo.", "Nhu cầu thực tập", "/enterprise/demands"),
            route("ENTERPRISE_VERIFICATION", "xác minh|chưa duyệt xác minh|không gửi được", "Xác minh theo trường thế nào?", "Tạo hồ sơ xác minh cho đúng trường, bổ sung minh chứng rồi gửi. Khi trường duyệt, bạn có thể chọn trường đó và gửi đề nghị hợp tác.", "Xác minh theo trường", "/enterprise/verifications"),
            route("ENTERPRISE_VERIFICATION", "hồ sơ đối tác|danh bạ|tìm trường|khám phá", "Tìm hồ sơ đối tác ở đâu?", "Dùng danh bạ để tìm trường hoặc doanh nghiệp và mở hồ sơ trong phạm vi được phép xem.", "Danh bạ đối tác", "/partners/directory"),
            route("ENTERPRISE_CANDIDATES", "ứng viên|đề xuất sinh viên|duyệt sinh viên", "Xem ứng viên được đề xuất ở đâu?", "Mở ứng viên và xem hồ sơ đã được chia sẻ, sau đó phản hồi đề xuất nếu có quyền.", "Ứng viên đề xuất", "/enterprise/proposals"),
            route("ENTERPRISE_INTERNSHIP", "mời mentor|mời người hướng dẫn|lời mời mentor", "Theo dõi lời mời người hướng dẫn ở đâu?", "Trong không gian thực tập, chọn đợt và nhóm để mời người hướng dẫn. Theo dõi trạng thái các lời mời trong danh sách đã gửi.", "Lời mời Mentor đã gửi", "/enterprise/mentor-invitations"),
            route("ENTERPRISE_INTERNSHIP", "tạo tài khoản mentor|luồng hoạt động mentor|luồng mentor|quy trình mentor|kích hoạt mentor|chấp thuận hướng dẫn", MENTOR_WORKFLOW_QUESTION, MENTOR_WORKFLOW, "Lời mời hướng dẫn", "/workspace/mentor-invitations"),
            route("ENTERPRISE_INTERNSHIP", "chatbot|@chatbot|ai chia việc|tự giao task|chia việc tự động|phân công tự động|chia task", "Dùng @chatbot và AI chia việc cho sinh viên thế nào?", "Trong nhóm thực tập, Mentor có 2 cách chia việc nhanh bằng AI: (1) Vào Bảng công việc chọn AI chia việc, dán danh sách công việc thô để AI phân tích, cân bằng tải, chỉnh sửa (+ Thêm nhiệm vụ, Chia lại đều, Xóa) rồi xác nhận giao; (2) Trong Trao đổi nhóm gõ @chatbot chia việc: <nội dung>. Dữ liệu sinh viên luôn được ẩn danh thành SV_1..SV_N trước khi AI xử lý.", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_INTERNSHIP", "@chatbot tiến độ|@chatbot nhắc hạn|@chatbot chờ duyệt|nhắc hạn|chờ duyệt|chờ nhận xét|xem tiến độ nhóm|việc quá hạn|lệnh chatbot|lệnh @chatbot", "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?", "Trong Trao đổi nhóm, Mentor và HR có 4 lệnh @chatbot nhanh:\n1. @chatbot chia việc: <danh sách việc> — AI tách nhiệm vụ, cân bằng tải (ẩn danh SV_1..SV_N) để xem trước và giao vào Bảng công việc.\n2. @chatbot tiến độ — Tổng hợp số việc theo từng sinh viên (0 token).\n3. @chatbot nhắc hạn — Lọc việc quá hạn hoặc sắp hạn 48 giờ, kèm nút tạo tin nhắn nhắc 1 chạm (0 token).\n4. @chatbot chờ duyệt — Xem ngay danh sách bài nộp đang chờ Mentor nhận xét (0 token).", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_INTERNSHIP", "ẩn tên|thành viên 1|không hiện tên|chưa có tên|chia sẻ họ tên", "Vì sao sinh viên chưa hiện họ tên trong nhóm?", "Họ tên sinh viên mặc định bị ẩn thành Thành viên N hoặc mã hồ sơ để bảo vệ quyền riêng tư. Khi sinh viên tự bật Cho phép xem họ tên tại mục Thực tập của tôi (và nhà trường cho phép), tên thật sẽ hiển thị đồng nhất trong Trao đổi nhóm, Lịch họp và Bảng công việc.", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_INTERNSHIP", "đợt|nhóm|ca thực tập|bảng công việc|kanban", "Quản lý nhóm thực tập ở đâu?", "Chọn phân công và đợt thực tập. Mở nhóm để xem hồ sơ, người hướng dẫn và bảng công việc theo quyền.", "Không gian thực tập", "/workspace/internship/overview"),
            route("ENTERPRISE_EVALUATION", "đánh giá|chấm điểm|nộp điểm", "Đánh giá sinh viên ở đâu?", "Mở đánh giá đúng hồ sơ. Người hướng dẫn chấm theo tiêu chí và nộp đánh giá trong phạm vi được phân công.", "Đánh giá thực tập", "/workspace/evaluations"),
            route("ENTERPRISE_DEMAND", "tổng quan", "Tổng quan doanh nghiệp có gì?", "Trang Tổng quan giúp bạn xem tình hình tuyển thực tập, tiến độ hợp tác và thông báo gần đây. Chọn trường hoặc kỳ thực tập để xem đúng phạm vi.", "Tổng quan", "/enterprise/overview"),
            route("ENTERPRISE_DEMAND", "hợp tác|đề nghị đã gửi", "Theo dõi đề nghị hợp tác ở đâu?", "Trang Hợp tác giúp bạn tra cứu đề nghị đã gửi, xem trạng thái xét duyệt và đọc phản hồi của nhà trường.", "Hợp tác", "/enterprise/cooperations"),
            route("ENTERPRISE_INTERNSHIP", "tiếp nhận", "Xem tiến độ tiếp nhận ở đâu?", "Trang Tiếp nhận thực tập giúp bạn theo dõi chỉ tiêu và xem chi tiết các hồ sơ tiếp nhận theo nhu cầu tuyển.", "Tiếp nhận thực tập", "/enterprise/placements"),
            route("ENTERPRISE_INTERNSHIP", "trao đổi nhóm|nhắn tin nhóm|gửi tệp|gửi ảnh|kéo thả|dán ảnh|ctrl v|ghim tin|thu hồi tin", "Dùng Trao đổi nhóm và gửi tệp thế nào?", "Trong Nhóm thực tập, mở tab Trao đổi nhóm để nhắn tin, trích dẫn phản hồi, ghim hoặc thu hồi tin nhắn, gõ @ để nhắc thành viên hoặc gọi @chatbot. Bạn có thể gửi ảnh và tài liệu bằng cách chọn tệp, kéo thả trực tiếp vào khung chat hoặc dán ảnh bằng Ctrl + V.", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_INTERNSHIP", "lịch họp|tạo lịch họp|họp trực tuyến|video call|phòng họp|gọi video|mời họp", "Tạo lịch họp và vào phòng họp trực tuyến ở đâu?", "Trong Nhóm thực tập, mở tab Lịch họp để tạo lịch họp mới (hệ thống tự gửi thông báo mời họp vào Trung tâm thông báo của thành viên) và bấm Vào phòng họp để họp trực tuyến có bật/tắt mic, camera và chia sẻ màn hình.", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_INTERNSHIP", "báo cáo tuần|nhận xét báo cáo|duyệt báo cáo tuần", "Xem và nhận xét báo cáo tuần của sinh viên ở đâu?", "Trong Nhóm thực tập hoặc chi tiết hồ sơ thực tập, mở phần Báo cáo tuần để xem bản nộp mới nhất kèm tệp minh chứng và gửi nhận xét cho sinh viên.", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_VERIFICATION", "đăng ký tổ chức|xác thực tổ chức|hồ sơ đăng ký tổ chức|quyền đại diện|mandate|chữ ký số", "Đăng ký và xác thực hồ sơ tổ chức ở đâu?", "Mở Hồ sơ đăng ký tổ chức, chọn Doanh nghiệp, điền thông tin, đính kèm giấy tờ minh chứng đúng nhóm (chờ quét sạch), xác nhận quyền đại diện rồi gửi Quản trị viên phê duyệt. Nếu được yêu cầu bổ sung, sửa trực tiếp trên hồ sơ và gửi lại.", "Hồ sơ đăng ký tổ chức", "/onboarding"),
            route("ENTERPRISE_VERIFICATION", "hồ sơ công bố|hồ sơ tổ chức của tôi|logo|ảnh bìa|phạm vi công bố|khám phá sớm", "Quản lý hồ sơ công bố doanh nghiệp ở đâu?", "Mở Hồ sơ tổ chức của tôi, nhập giới thiệu, lĩnh vực, lịch và điều kiện hợp tác, tải logo/ảnh bìa rồi lưu nháp. Chọn đúng phạm vi công bố (đối tác đã xác minh hoặc khám phá sớm), xem trước rồi xác nhận phát hành.", "Hồ sơ tổ chức của tôi", "/partners/manage"),
            route("ENTERPRISE_INTERNSHIP", "cấu hình nhắc hạn|nhắc hạn tự động|thông báo nhắc hạn|gom thông báo|digest", "Cấu hình nhắc hạn nhiệm vụ và xem thông báo ở đâu?", "Bấm biểu tượng chuông Thông báo ở thanh trên cùng để xem cập nhật chưa đọc (lời mời họp, bài nộp, báo cáo, duyệt hồ sơ) và mở thẳng hồ sơ liên quan; tin nhắn trao đổi nhóm được gom thông báo định kỳ mỗi 15 phút. Trong Nhóm thực tập, Mentor đủ quyền có thể cấu hình Nhắc hạn nhiệm vụ tự động (số phút trước hạn và sau quá hạn) hoặc gõ @chatbot nhắc hạn trong Trao đổi nhóm.", "Nhóm thực tập", "/workspace/internship/groups"),
            route("ENTERPRISE_INTERNSHIP", "coordinator|phân công hr|cấp phân công hr|phân công thực tập", "Coordinator phân công HR quản lý đợt thực tập ở đâu?", "Mở mục Phân công sau khi nhà trường xác nhận Coordinator. Chọn đúng phạm vi doanh nghiệp–trường–kỳ, kiểm tra phân công sẵn có để tránh cấp trùng, chọn HR kèm thời hạn hiệu lực và căn cứ rồi bấm Cấp phân công HR. Lưu ý: phân công thực tập (T3) tách riêng với quyền tuyển chọn.", "Phân công", "/workspace/assignments"),
            route("ENTERPRISE_INTERNSHIP", "tạo đợt|đợt thực tập|chia nhóm|tiếp nhận vào đợt", "Tạo đợt thực tập và chia nhóm sinh viên thế nào?", "Mở Đợt thực tập, tạo đợt mới rồi chọn các sinh viên đã được nhà trường duyệt và kích hoạt để tiếp nhận vào đợt. Sau đó mở phiên bản đợt mới, chọn số sinh viên mỗi nhóm, xem trước và xác nhận chia nhóm; cuối cùng mở Nhóm thực tập để mời Mentor.", "Đợt thực tập", "/workspace/internship/cohorts"),
            route("ENTERPRISE_INTERNSHIP", "quản lý thực tập|theo dõi thực tập|vấn đề phát sinh|ý định tuyển dụng|xử lý vấn đề", "Theo dõi vấn đề thực tập và ghi nhận ý định tuyển dụng ở đâu?", "Mở Quản lý thực tập (hoặc tab Theo dõi của hồ sơ thực tập) để tạo vấn đề phát sinh, chỉ định người xử lý và cập nhật trạng thái từ Mở sang Đang xử lý và Đã giải quyết. HR có thể ghi nhận ý định tuyển dụng và ghi chú nội bộ theo phạm vi được cấp (lưu ý đây không phải cam kết tuyển dụng chính thức).", "Quản lý thực tập", "/workspace/operations"),
            route("ENTERPRISE_INTERNSHIP", "kết thúc thực tập|đóng hồ sơ|đóng case|hoàn thành bình thường|normal_completion|kết thúc sớm", "Điều kiện kết thúc và đóng hồ sơ thực tập là gì?", "Để đóng hồ sơ theo Hoàn thành bình thường (NORMAL_COMPLETION), hồ sơ cần đang thực hiện, tiếp nhận đã kích hoạt, đã tới ngày kết thúc thực tập, toàn bộ nhiệm vụ đã hoàn thành, mọi báo cáo tuần đã được nhận xét và đánh giá đã công bố. Nhập lý do, căn cứ rồi xác nhận đóng; kết thúc sớm không được tính là hoàn thành và mọi lịch sử bài nộp, báo cáo, đánh giá vẫn được giữ nguyên.", "Theo dõi Case", "/workspace/internship/cases"),
            route("ENTERPRISE_CANDIDATES", "freelance|dự án ngắn hạn|đăng dự án|offer freelance|thỏa thuận freelance", "Quản lý dự án Freelance ở đâu?", "Mở mục Freelance để tạo dự án ngắn hạn gắn với hợp tác đã duyệt, gửi nhà trường xét duyệt rồi công bố bản đã duyệt. Xem ứng viên có đồng ý chia sẻ hồ sơ Freelance, gửi Offer để sinh viên tự xác nhận tạo thỏa thuận, nghiệm thu sản phẩm (yêu cầu sửa v1 hoặc chấp nhận v2) và đóng thỏa thuận. Lưu ý: Freelance độc lập với thực tập và không có giao dịch thanh toán thật.", "Freelance", "/freelance"),
            route("ENTERPRISE_CANDIDATES", "tuyển chọn|phỏng vấn|sàng lọc|lịch phỏng vấn|bài test|kế hoạch tuyển chọn|công bố kết quả|rsvp", "Quản lý tuyển chọn và phỏng vấn ứng viên ở đâu?", "Mở mục Tuyển chọn để tạo và phát hành kế hoạch tuyển chọn gắn với hợp tác đã duyệt theo nhánh Phỏng vấn hoặc Bài test (tạo và phát hành đề trước khi lập kế hoạch), rồi cấp quyền tuyển chọn (INTERVIEW/ASSESS) cho HR. HR đặt lịch phỏng vấn (ứng viên lưu RSVP trước khi mở phòng) hoặc chấm bài test/yêu cầu bổ sung, lưu nháp rồi công bố kết quả. Lưu ý: công bố kết quả tuyển chọn chưa tự động quyết định tiếp nhận thực tập.", "Tuyển chọn", "/tuyen-chon"),
            route("ENTERPRISE_VERIFICATION", "kết nối đối tác|mạng lưới đối tác|hồ sơ công bố|rà soát sự cố", "Quản lý kết nối và hồ sơ đối tác ở đâu?", "Mở Kết nối đối tác để gửi hoặc phản hồi lời mời kết nối với nhà trường, cập nhật thông tin công bố doanh nghiệp tại Quản lý hồ sơ đối tác, và theo dõi phản ánh tại Hồ sơ rà soát.", "Kết nối đối tác", "/partners/connections"),
            route("ENTERPRISE_DEMAND", "phân quyền|quản lý quyền|phân công phạm vi|mời thành viên tổ chức", "Quản lý phân quyền và thành viên doanh nghiệp ở đâu?", "Mở Quản lý quyền để xem và cấp quyền theo từng khu vực (thực tập, tuyển chọn, freelance), Phân công phạm vi để gán đợt phụ trách, hoặc Lời mời thành viên để mời nhân sự mới vào tổ chức.", "Quản lý quyền", "/workspace/permissions"),
            route("ENTERPRISE_DEMAND", "danh mục kỹ năng|kỹ năng chuẩn", "Xem danh mục kỹ năng ở đâu?", "Mở Danh mục kỹ năng để tra cứu các kỹ năng chuẩn khi tạo nhu cầu thực tập hoặc dự án Freelance.", "Danh mục kỹ năng", "/danh-muc/ky-nang"),
            route("ENTERPRISE_INTERNSHIP", "đổi mật khẩu|tài khoản của tôi|bảo mật tài khoản", "Đổi mật khẩu và xem tài khoản ở đâu?", "Mở Tài khoản của tôi (hoặc bấm vào tên tài khoản ở góc trên phải) để đổi mật khẩu và kiểm tra vai trò HR/Mentor đang hoạt động.", "Tài khoản của tôi", "/tai-khoan"),
            route("ENTERPRISE_CANDIDATES", "thông báo", "Mở thông báo ở đâu?", "Trang Thông báo giúp bạn theo dõi kết quả xác minh, xét duyệt hợp tác, lời mời họp và cập nhật về ứng viên. Chọn một thông báo để mở hồ sơ liên quan.", "Thông báo", "/enterprise/notifications")),
        "STUDENT", List.of(
            route("STUDENT_ACTIVATION", "tổng quan|bắt đầu|kích hoạt", "Nên bắt đầu từ đâu?", "Mở Tổng quan để xem tiến độ và những việc cần làm trong kỳ thực tập.", "Tổng quan", "/tong-quan"),
            route("STUDENT_PROFILE", "hồ sơ|thông tin cá nhân|kỹ năng", "Cập nhật hồ sơ ở đâu?", "Mở Hồ sơ để kiểm tra thông tin cá nhân, học vấn và kỹ năng.", "Hồ sơ", "/ho-so"),
            route("STUDENT_PROFILE", "năng lực|dự án|chứng chỉ|cv|minh chứng", "Thêm dự án và CV ở đâu?", "Mở Hồ sơ năng lực, chọn dự án, chứng chỉ, CV hoặc minh chứng rồi cập nhật thông tin tương ứng.", "Hồ sơ năng lực", "/ho-so/nang-luc"),
            route("STUDENT_OPPORTUNITIES", "cơ hội|tìm thực tập|vị trí", "Tìm cơ hội thực tập ở đâu?", "Mở Cơ hội thực tập, xem tiêu chí và thời hạn của cơ hội đang công bố trước khi gửi nguyện vọng.", "Cơ hội thực tập", "/co-hoi"),
            route("STUDENT_PREFERENCES", "nguyện vọng|ứng tuyển", "Xem nguyện vọng đã gửi ở đâu?", "Sau khi gửi nguyện vọng từ một cơ hội, bạn có thể xem trạng thái tại Nguyện vọng.", "Nguyện vọng", "/nguyen-vong"),
            route("STUDENT_PREFERENCES", "lời mời|chia sẻ hồ sơ|đồng ý", "Phản hồi lời mời thế nào?", "Mở lời mời, xem thông tin và phạm vi chia sẻ hồ sơ, rồi chọn phản hồi phù hợp.", "Lời mời", "/loi-moi"),
            route("STUDENT_INTERNSHIP", "nhiệm vụ|báo cáo tuần|bài nộp|nộp bài|bản sửa|v2", "Nộp bài tập và báo cáo tuần ở đâu?", "Mở Nhiệm vụ thực tập để xem bài được Mentor giao, nộp bài v1 (đợi tệp quét sạch) và bấm Bắt đầu bản sửa để nộp v2 nếu được yêu cầu sửa (lịch sử v1 vẫn giữ nguyên). Bạn cũng nộp báo cáo tuần theo tuần thực tập và đọc nhận xét của Mentor ngay tại đây.", "Nhiệm vụ thực tập", "/thuc-tap/nhiem-vu"),
            route("STUDENT_INTERNSHIP", "hiện tên|ẩn tên|chia sẻ họ tên|chia sẻ tên|thành viên 1|thực tập của tôi|thời gian thực tập", "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?", "Mở Thực tập của tôi để xem vị trí đã chốt, thời gian thực tập và khung Chia sẻ họ tên trong kỳ thực tập. Bấm Cho phép xem họ tên (có thể thu hồi bất kỳ lúc nào) để HR, Mentor và các bạn cùng nhóm thấy tên thật của bạn trong Trao đổi nhóm, Lịch họp và Bảng công việc.", "Thực tập của tôi", "/thuc-tap/cua-toi"),
            route("STUDENT_INTERNSHIP", "kết quả|điểm|đánh giá|chính sách xem điểm", "Xem điểm thực tập ở đâu?", "Mở Báo cáo và đánh giá. Điểm nháp của Mentor chưa hiển thị; bạn sẽ thấy điểm và nhận xét khi Nhà trường đã công bố (PUBLISHED) và chính sách của kỳ/hồ sơ cho phép.", "Báo cáo và đánh giá", "/thuc-tap/bao-cao-danh-gia"),
            route("STUDENT_INTERNSHIP", "trao đổi nhóm|lịch họp|họp trực tuyến|video call|gửi ảnh|kéo thả|ctrl v|nhắn tin nhóm|rsvp", "Trao đổi nhóm và vào lịch họp trực tuyến ở đâu?", "Mở Nhiệm vụ và sản phẩm rồi chuyển sang tab Trao đổi nhóm (nhắn tin, @nhắc tên, kéo thả tệp và dán ảnh bằng Ctrl + V) hoặc tab Lịch họp để gửi phản hồi tham dự (RSVP) và bấm Vào phòng họp trực tuyến.", "Nhiệm vụ thực tập", "/thuc-tap/nhiem-vu"),
            route("STUDENT_OPPORTUNITIES", "freelance|dự án ngắn hạn|offer freelance|xác nhận offer|ứng tuyển freelance", "Tìm và làm dự án Freelance ở đâu?", "Mở mục Freelance để tìm dự án ngắn hạn đã công bố, chọn nhóm thông tin đồng ý chia sẻ (consent) để nộp đơn, tự xác nhận Offer trước hạn để tạo thỏa thuận ACTIVE, sau đó trao đổi và nộp sản phẩm bàn giao (v1/v2). Lưu ý hệ thống không thực hiện thanh toán thật.", "Freelance", "/freelance"),
            route("STUDENT_PREFERENCES", "tuyển chọn|phỏng vấn|sàng lọc|lịch phỏng vấn|bài test|nộp bài bổ sung", "Làm bài test và xem lịch phỏng vấn tuyển chọn ở đâu?", "Mở mục Tuyển chọn để xác nhận tham gia kế hoạch tuyển chọn, lưu phản hồi tham dự (RSVP) trước khi mở phòng phỏng vấn hoặc làm bài test tự luận/nộp bản bổ sung theo hạn HR yêu cầu. Kết quả chỉ hiển thị sau khi doanh nghiệp công bố.", "Tuyển chọn", "/tuyen-chon"),
            route("STUDENT_OPPORTUNITIES", "đối tác|doanh nghiệp đối tác|mạng lưới đối tác|danh bạ", "Xem thông tin doanh nghiệp đối tác ở đâu?", "Mở Khám phá đối tác để xem hồ sơ công bố của các doanh nghiệp và nhà trường trong Mạng lưới đối tác UTBridora.", "Khám phá đối tác", "/partners/discovery"),
            route("STUDENT_PROFILE", "đổi mật khẩu|tài khoản của tôi|bảo mật tài khoản", "Đổi mật khẩu và xem tài khoản ở đâu?", "Mở Tài khoản của tôi (hoặc bấm vào tên ở góc trên phải) để đổi mật khẩu và kiểm tra thông tin tài khoản sinh viên.", "Tài khoản của tôi", "/tai-khoan")),
        "ADMIN", List.of(
            route("ADMIN_DIRECTORY", "tổng quan|dashboard", "Xem tổng quan quản trị ở đâu?", "Mở Tổng quan quản trị để xem hoạt động và truy cập các khu vực quản lý.", "Tổng quan quản trị", "/admin/overview"),
            route("ADMIN_DIRECTORY", "người dùng|tài khoản", "Quản lý tài khoản ở đâu?", "Mở danh sách người dùng để tra cứu tài khoản và trạng thái theo quyền.", "Người dùng", "/admin/users"),
            route("ADMIN_DIRECTORY", "danh sách tổ chức|tổ chức đã xác minh", "Xem danh sách tổ chức ở đâu?", "Mở Tổ chức để tìm trường hoặc doanh nghiệp và xem trạng thái.", "Tổ chức", "/admin/organizations"),
            route("ADMIN_APPLICATIONS", "hồ sơ đăng ký|duyệt tổ chức|minh chứng|xác minh", "Duyệt hồ sơ đăng ký ở đâu?", "Mở hồ sơ đăng ký tổ chức, kiểm tra thông tin và minh chứng quyền đại diện rồi xử lý theo thẩm quyền.", "Xét duyệt tổ chức", "/admin/organization-applications"),
            route("ADMIN_PUBLIC_CONTENT", "bài viết|tin tức|xuất bản", "Đăng bài viết ở đâu?", "Mở Tin tức và hoạt động để soạn bài, tải ảnh bìa và xuất bản.", "Tin tức và hoạt động", "/admin/articles"),
            route("ADMIN_PUBLIC_CONTENT", "đánh giá|nhận xét|cộng đồng", "Quản lý đánh giá cộng đồng ở đâu?", "Mở Đánh giá cộng đồng để xem các đánh giá đang hiển thị hoặc đã ẩn. Bạn có thể ẩn hoặc hiển thị lại đánh giá theo quyền được cấp.", "Đánh giá cộng đồng", "/admin/community-reviews"),
            route("ADMIN_AUDIT", "nhật ký|audit|kiểm toán", "Xem nhật ký kiểm toán ở đâu?", "Dùng bộ lọc trong nhật ký kiểm toán để tra cứu sự kiện quản trị trong phạm vi được phép.", "Nhật ký kiểm toán", "/admin/audit"),
            route("ADMIN_APPLICATIONS", "quyết định nhạy cảm|chuyển người đại diện|tạm ngưng tổ chức|khôi phục tổ chức", "Xử lý quyết định nhạy cảm ở đâu?", "Mở Quyết định nhạy cảm để xem xét và phê duyệt các thay đổi trọng yếu như chuyển người đại diện, tạm ngưng hoặc khôi phục tổ chức.", "Quyết định nhạy cảm", "/admin/sensitive-decisions"),
            route("ADMIN_APPLICATIONS", "hồ sơ rà soát|khiếu nại đối tác|sự cố mạng lưới", "Xử lý hồ sơ rà soát mạng lưới ở đâu?", "Mở Hồ sơ rà soát mạng lưới để tiếp nhận và xử lý các phản ánh hoặc sự cố giữa các tổ chức đối tác.", "Hồ sơ rà soát mạng lưới", "/admin/review-cases"),
            route("ADMIN_PUBLIC_CONTENT", "chiến dịch công bố|công bố đối tác", "Quản lý chiến dịch công bố đối tác ở đâu?", "Mở Chiến dịch công bố đối tác để điều phối các đợt rà soát và công bố hồ sơ tổ chức lên Mạng lưới đối tác.", "Chiến dịch công bố", "/admin/partner-publication-campaigns"),
            route("ADMIN_DIRECTORY", "thống kê đối chiếu|tỷ lệ khớp|báo cáo đối chiếu", "Xem thống kê đối chiếu toàn hệ thống ở đâu?", "Mở Thống kê đối chiếu để theo dõi số lượt đối chiếu và kết quả khớp hồ sơ trên toàn nền tảng.", "Thống kê đối chiếu", "/admin/matching-statistics"),
            route("ADMIN_DIRECTORY", "danh mục kỹ năng|kỹ năng chuẩn", "Quản lý danh mục kỹ năng ở đâu?", "Mở Danh mục kỹ năng để xem và quản trị bộ kỹ năng chuẩn dùng chung toàn hệ thống.", "Danh mục kỹ năng", "/danh-muc/ky-nang"),
            route("ADMIN_DIRECTORY", "đổi mật khẩu|tài khoản của tôi|bảo mật tài khoản", "Đổi mật khẩu tài khoản quản trị ở đâu?", "Mở Tài khoản của tôi để đổi mật khẩu và kiểm tra thông tin bảo mật phiên đăng nhập.", "Tài khoản của tôi", "/tai-khoan")));

    private static final Set<String> HR_ONLY_TARGETS = Set.of(
        "/enterprise/demands", "/enterprise/verifications", "/partners/directory",
        "/enterprise/cooperations", "/enterprise/proposals", "/enterprise/placements", "/enterprise/overview",
        "/freelance", "/tuyen-chon", "/partners/connections", "/partners/manage", "/partners/review-cases",
        "/workspace/permissions", "/workspace/assignments", "/onboarding", "/onboarding/member-invitations",
        "/workspace/internship/cohorts", "/workspace/internship/cases", "/workspace/operations", "/enterprise/mentor-invitations"
    );

    private static final Map<String, List<String>> FOLLOW_UPS = Map.ofEntries(
        // Enterprise — Mentor & Internship execution
        Map.entry("Dùng @chatbot và AI chia việc cho sinh viên thế nào?", List.of(
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?",
            "Vì sao sinh viên chưa hiện họ tên trong nhóm?",
            "Đánh giá sinh viên ở đâu?")),
        Map.entry("Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?", List.of(
            "Dùng @chatbot và AI chia việc cho sinh viên thế nào?",
            "Đánh giá sinh viên ở đâu?",
            "Vì sao sinh viên chưa hiện họ tên trong nhóm?")),
        Map.entry("Vì sao sinh viên chưa hiện họ tên trong nhóm?", List.of(
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?",
            "Đánh giá sinh viên ở đâu?",
            "Quản lý nhóm thực tập ở đâu?")),
        Map.entry("Tạo tài khoản và luồng hoạt động của Mentor thế nào?", List.of(
            "Dùng @chatbot và AI chia việc cho sinh viên thế nào?",
            "Theo dõi lời mời người hướng dẫn ở đâu?",
            "Đánh giá sinh viên ở đâu?")),
        Map.entry("Theo dõi lời mời người hướng dẫn ở đâu?", List.of(
            "Tạo tài khoản và luồng hoạt động của Mentor thế nào?",
            "Quản lý nhóm thực tập ở đâu?",
            "Dùng @chatbot và AI chia việc cho sinh viên thế nào?")),
        Map.entry("Quản lý nhóm thực tập ở đâu?", List.of(
            "Dùng @chatbot và AI chia việc cho sinh viên thế nào?",
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?",
            "Đánh giá sinh viên ở đâu?")),
        Map.entry("Đánh giá sinh viên ở đâu?", List.of(
            "Xem và nhận xét báo cáo tuần của sinh viên ở đâu?",
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?",
            "Quản lý nhóm thực tập ở đâu?")),
        Map.entry("Dùng Trao đổi nhóm và gửi tệp thế nào?", List.of(
            "Tạo lịch họp và vào phòng họp trực tuyến ở đâu?",
            "Dùng @chatbot và AI chia việc cho sinh viên thế nào?",
            "Vì sao sinh viên chưa hiện họ tên trong nhóm?")),
        Map.entry("Tạo lịch họp và vào phòng họp trực tuyến ở đâu?", List.of(
            "Dùng Trao đổi nhóm và gửi tệp thế nào?",
            "Vì sao sinh viên chưa hiện họ tên trong nhóm?",
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?")),
        Map.entry("Xem và nhận xét báo cáo tuần của sinh viên ở đâu?", List.of(
            "Đánh giá sinh viên ở đâu?",
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?")),
        Map.entry("Quản lý dự án Freelance ở đâu?", List.of(
            "Quản lý tuyển chọn và phỏng vấn ứng viên ở đâu?",
            "Xem danh mục kỹ năng ở đâu?",
            "Quản lý phân quyền và thành viên doanh nghiệp ở đâu?")),
        Map.entry("Quản lý tuyển chọn và phỏng vấn ứng viên ở đâu?", List.of(
            "Xem ứng viên được đề xuất ở đâu?",
            "Xem tiến độ tiếp nhận ở đâu?",
            "Quản lý dự án Freelance ở đâu?")),
        Map.entry("Quản lý kết nối và hồ sơ đối tác ở đâu?", List.of(
            "Quản lý hồ sơ công bố doanh nghiệp ở đâu?",
            "Xác minh theo trường thế nào?",
            "Tạo nhu cầu xong làm gì?")),
        Map.entry("Đăng ký và xác thực hồ sơ tổ chức ở đâu?", List.of(
            "Quản lý hồ sơ công bố doanh nghiệp ở đâu?",
            "Xác minh theo trường thế nào?")),
        Map.entry("Quản lý hồ sơ công bố doanh nghiệp ở đâu?", List.of(
            "Quản lý kết nối và hồ sơ đối tác ở đâu?",
            "Xác minh theo trường thế nào?")),
        Map.entry("Cấu hình nhắc hạn nhiệm vụ và xem thông báo ở đâu?", List.of(
            "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?",
            "Tạo lịch họp và vào phòng họp trực tuyến ở đâu?")),
        Map.entry("Coordinator phân công HR quản lý đợt thực tập ở đâu?", List.of(
            "Tạo đợt thực tập và chia nhóm sinh viên thế nào?",
            "Theo dõi vấn đề thực tập và ghi nhận ý định tuyển dụng ở đâu?")),
        Map.entry("Tạo đợt thực tập và chia nhóm sinh viên thế nào?", List.of(
            "Theo dõi lời mời người hướng dẫn ở đâu?",
            "Tạo tài khoản và luồng hoạt động của Mentor thế nào?")),
        Map.entry("Theo dõi vấn đề thực tập và ghi nhận ý định tuyển dụng ở đâu?", List.of(
            "Điều kiện kết thúc và đóng hồ sơ thực tập là gì?",
            "Đánh giá sinh viên ở đâu?")),
        Map.entry("Điều kiện kết thúc và đóng hồ sơ thực tập là gì?", List.of(
            "Đánh giá sinh viên ở đâu?",
            "Theo dõi vấn đề thực tập và ghi nhận ý định tuyển dụng ở đâu?")),
        Map.entry("Quản lý phân quyền và thành viên doanh nghiệp ở đâu?", List.of(
            "Tạo tài khoản và luồng hoạt động của Mentor thế nào?",
            "Quản lý nhóm thực tập ở đâu?")),
        Map.entry("Trao đổi nhóm và vào lịch họp trực tuyến ở đâu?", List.of(
            "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?",
            "Nộp bài tập và báo cáo tuần ở đâu?",
            "Xem điểm thực tập ở đâu?")),
        Map.entry("Tìm và làm dự án Freelance ở đâu?", List.of(
            "Thêm dự án và CV ở đâu?",
            "Làm bài test và xem lịch phỏng vấn tuyển chọn ở đâu?")),
        Map.entry("Làm bài test và xem lịch phỏng vấn tuyển chọn ở đâu?", List.of(
            "Phản hồi lời mời thế nào?",
            "Tìm cơ hội thực tập ở đâu?")),
        Map.entry("Xem thông tin doanh nghiệp đối tác ở đâu?", List.of(
            "Tìm cơ hội thực tập ở đâu?",
            "Tìm và làm dự án Freelance ở đâu?")),
        Map.entry("Theo dõi tuyển chọn và phỏng vấn ở đâu?", List.of(
            "Duyệt và kích hoạt tiếp nhận thực tập ở đâu?",
            "Theo dõi và đóng hồ sơ thực tập ở đâu?")),
        Map.entry("Duyệt và theo dõi dự án Freelance ở đâu?", List.of(
            "Theo dõi và đóng hồ sơ thực tập ở đâu?",
            "Quản lý kết nối mạng lưới đối tác ở đâu?")),
        Map.entry("Quản lý hồ sơ công bố của nhà trường ở đâu?", List.of(
            "Quản lý kết nối mạng lưới đối tác ở đâu?",
            "Duyệt xác minh doanh nghiệp ở đâu?")),
        Map.entry("Quản lý kết nối mạng lưới đối tác ở đâu?", List.of(
            "Duyệt xác minh doanh nghiệp ở đâu?",
            "Duyệt đề nghị hợp tác ở đâu?")),
        Map.entry("Quản lý phân quyền và mời thành viên tổ chức ở đâu?", List.of(
            "Phân công cán bộ và xác nhận Coordinator thế nào?",
            "Thiết lập kỳ ở đâu?")),
        Map.entry("Xử lý quyết định nhạy cảm ở đâu?", List.of(
            "Duyệt hồ sơ đăng ký ở đâu?",
            "Xem nhật ký kiểm toán ở đâu?")),
        Map.entry("Xử lý hồ sơ rà soát mạng lưới ở đâu?", List.of(
            "Xem danh sách tổ chức ở đâu?",
            "Quản lý chiến dịch công bố đối tác ở đâu?")),
        Map.entry("Quản lý chiến dịch công bố đối tác ở đâu?", List.of(
            "Xem danh sách tổ chức ở đâu?",
            "Đăng bài viết ở đâu?")),
        Map.entry("Xem thống kê đối chiếu toàn hệ thống ở đâu?", List.of(
            "Xem tổng quan quản trị ở đâu?",
            "Quản lý danh mục kỹ năng ở đâu?")),
        // Enterprise — HR Demand & Onboarding flow
        Map.entry("Tạo nhu cầu xong làm gì?", List.of(
            "Xác minh theo trường thế nào?",
            "Theo dõi đề nghị hợp tác ở đâu?",
            "Xem ứng viên được đề xuất ở đâu?")),
        Map.entry("Xác minh theo trường thế nào?", List.of(
            "Tạo nhu cầu xong làm gì?",
            "Tìm hồ sơ đối tác ở đâu?",
            "Theo dõi đề nghị hợp tác ở đâu?")),
        Map.entry("Tìm hồ sơ đối tác ở đâu?", List.of(
            "Xác minh theo trường thế nào?",
            "Tạo nhu cầu xong làm gì?")),
        Map.entry("Theo dõi đề nghị hợp tác ở đâu?", List.of(
            "Xem ứng viên được đề xuất ở đâu?",
            "Xem tiến độ tiếp nhận ở đâu?",
            "Mở thông báo ở đâu?")),
        Map.entry("Xem ứng viên được đề xuất ở đâu?", List.of(
            "Xem tiến độ tiếp nhận ở đâu?",
            "Quản lý nhóm thực tập ở đâu?",
            "Tạo tài khoản và luồng hoạt động của Mentor thế nào?")),
        Map.entry("Xem tiến độ tiếp nhận ở đâu?", List.of(
            "Quản lý nhóm thực tập ở đâu?",
            "Theo dõi lời mời người hướng dẫn ở đâu?",
            "Tạo tài khoản và luồng hoạt động của Mentor thế nào?")),
        Map.entry("Tổng quan doanh nghiệp có gì?", List.of(
            "Tạo nhu cầu xong làm gì?",
            "Xem ứng viên được đề xuất ở đâu?",
            "Quản lý nhóm thực tập ở đâu?")),
        // Student flow
        Map.entry("Nên bắt đầu từ đâu?", List.of(
            "Cập nhật hồ sơ ở đâu?",
            "Tìm cơ hội thực tập ở đâu?",
            "Nộp bài tập và báo cáo tuần ở đâu?")),
        Map.entry("Cập nhật hồ sơ ở đâu?", List.of(
            "Thêm dự án và CV ở đâu?",
            "Tìm cơ hội thực tập ở đâu?")),
        Map.entry("Thêm dự án và CV ở đâu?", List.of(
            "Tìm cơ hội thực tập ở đâu?",
            "Xem nguyện vọng đã gửi ở đâu?")),
        Map.entry("Tìm cơ hội thực tập ở đâu?", List.of(
            "Xem nguyện vọng đã gửi ở đâu?",
            "Phản hồi lời mời thế nào?")),
        Map.entry("Xem nguyện vọng đã gửi ở đâu?", List.of(
            "Phản hồi lời mời thế nào?",
            "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?")),
        Map.entry("Phản hồi lời mời thế nào?", List.of(
            "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?",
            "Nộp bài tập và báo cáo tuần ở đâu?")),
        Map.entry("Nộp bài tập và báo cáo tuần ở đâu?", List.of(
            "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?",
            "Xem điểm thực tập ở đâu?")),
        Map.entry("Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?", List.of(
            "Nộp bài tập và báo cáo tuần ở đâu?",
            "Xem điểm thực tập ở đâu?")),
        Map.entry("Xem điểm thực tập ở đâu?", List.of(
            "Nộp bài tập và báo cáo tuần ở đâu?",
            "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?")),
        // School staff flow
        Map.entry("Thiết lập kỳ ở đâu?", List.of(
            "Phân công cán bộ và xác nhận Coordinator thế nào?",
            "Mời sinh viên kích hoạt ở đâu?")),
        Map.entry("Phân công cán bộ và xác nhận Coordinator thế nào?", List.of(
            "Mời sinh viên kích hoạt ở đâu?",
            "Duyệt xác minh doanh nghiệp ở đâu?")),
        Map.entry("Mời sinh viên kích hoạt ở đâu?", List.of(
            "Duyệt xác minh doanh nghiệp ở đâu?",
            "Duyệt đề nghị hợp tác ở đâu?")),
        Map.entry("Duyệt xác minh doanh nghiệp ở đâu?", List.of(
            "Duyệt đề nghị hợp tác ở đâu?",
            "Đối chiếu hồ sơ thế nào?")),
        Map.entry("Duyệt đề nghị hợp tác ở đâu?", List.of(
            "Đối chiếu hồ sơ thế nào?",
            "Theo dõi đề xuất sinh viên ở đâu?")),
        Map.entry("Đối chiếu hồ sơ thế nào?", List.of(
            "Theo dõi đề xuất sinh viên ở đâu?",
            "Rà soát nguyện vọng ở đâu?")),
        Map.entry("Theo dõi đề xuất sinh viên ở đâu?", List.of(
            "Duyệt và kích hoạt tiếp nhận thực tập ở đâu?",
            "Theo dõi và đóng hồ sơ thực tập ở đâu?")),
        Map.entry("Rà soát nguyện vọng ở đâu?", List.of(
            "Đối chiếu hồ sơ thế nào?",
            "Duyệt và kích hoạt tiếp nhận thực tập ở đâu?")),
        Map.entry("Duyệt và kích hoạt tiếp nhận thực tập ở đâu?", List.of(
            "Theo dõi và đóng hồ sơ thực tập ở đâu?",
            "Công bố đánh giá và thiết lập rubric ở đâu?")),
        Map.entry("Theo dõi và đóng hồ sơ thực tập ở đâu?", List.of(
            "Công bố đánh giá và thiết lập rubric ở đâu?",
            "Xem thống kê đối chiếu ở đâu?")),
        Map.entry("Công bố đánh giá và thiết lập rubric ở đâu?", List.of(
            "Theo dõi và đóng hồ sơ thực tập ở đâu?",
            "Xem thống kê đối chiếu ở đâu?")),
        // Admin flow
        Map.entry("Duyệt hồ sơ đăng ký ở đâu?", List.of(
            "Xem danh sách tổ chức ở đâu?",
            "Quản lý tài khoản ở đâu?")),
        Map.entry("Quản lý tài khoản ở đâu?", List.of(
            "Xem danh sách tổ chức ở đâu?",
            "Xem nhật ký kiểm toán ở đâu?")),
        Map.entry("Đăng bài viết ở đâu?", List.of(
            "Quản lý đánh giá cộng đồng ở đâu?",
            "Xem tổng quan quản trị ở đâu?")),
        // Public flow
        Map.entry("UTBridora hỗ trợ những ai?", List.of(
            "Quy trình kết nối gồm những bước nào?",
            "Tổ chức đăng ký như thế nào?",
            "Sinh viên bắt đầu từ đâu?")),
        Map.entry("Tổ chức đăng ký như thế nào?", List.of(
            "Quy trình kết nối gồm những bước nào?",
            "Ai có thể xem hồ sơ đối tác?")),
        Map.entry("Sinh viên bắt đầu từ đâu?", List.of(
            "Quy trình kết nối gồm những bước nào?",
            "Xem đánh giá cộng đồng ở đâu?"))
    );

    private static final Pattern STAR = Pattern.compile("\\b([1-5]) sao\\b");
    private static final Map<String,Set<String>> QA_ROUTES = Map.of(
        "SCHOOL_STAFF", Set.of("/school/placements"),
        "ENTERPRISE", Set.of("/partners/manage", "/enterprise/notifications", "/workspace/internship/cohorts", "/workspace/internship/groups", "/workspace/internship/cases"),
        "ADMIN", Set.of("/admin/sensitive-decisions"));
    // Phrases people use for the same task before they know the menu labels.
    private static final Map<String,List<String>> ALIASES = Map.ofEntries(
        Map.entry("/dang-ky-to-chuc", List.of("lap nick", "mo tai khoan", "thu xac nhan", "link qua han", "mail het han", "thu kich hoat qua han")),
        Map.entry("#quy-trinh", List.of("bat tay voi truong", "bat tay voi doanh nghiep", "lam viec chung voi truong", "ket hop voi truong")),
        Map.entry("#bai-viet", List.of("tin moi", "co tin gi moi", "doc tin")),
        Map.entry("open", List.of("cham sao cho web", "cho sao", "viet cam nhan", "gui cam nhan")),
        Map.entry("/enterprise/demands", List.of("dang tin tuyen", "dang bai tuyen", "mo vi tri tuyen", "can tuyen sinh vien", "can nguoi thuc tap", "tuyen thuc tap sinh")),
        Map.entry("/enterprise/verifications", List.of("truong chua cong nhan", "gui giay to cho truong", "khong chon duoc truong")),
        Map.entry("/enterprise/proposals", List.of("nhan ung vien truong gui", "truong gui danh sach ung vien", "dong y nhan ban nay")),
        Map.entry("/enterprise/mentor-invitations", List.of("ru nguoi huong dan", "moi nguoi kem sinh vien", "tao tai khoan mentor")),
        Map.entry("/workspace/mentor-invitations", List.of("luong hoat dong mentor", "quy trinh mentor", "chap thuan huong dan", "mentor moi bat dau")),
        Map.entry("/workspace/internship/groups", List.of("ai chia viec", "chatbot giao viec", "tu giao task", "chia task tu dong")),
        Map.entry("/school/setup", List.of("mo dot thuc tap moi", "them hoc ky moi")),
        Map.entry("/school/students", List.of("tai file danh sach lop", "nhap excel danh sach lop", "them danh sach lop")),
        Map.entry("/school/matching", List.of("ghep sinh vien voi cho thuc tap", "tim sinh vien hop vi tri")),
        Map.entry("/ho-so/nang-luc", List.of("up cv", "tai cv len", "bo sung bang cap", "them portfolio")),
        Map.entry("/co-hoi", List.of("kiem cho di thuc tap", "tim cho di thuc tap", "cho nao nhan thuc tap sinh")),
        Map.entry("/nguyen-vong", List.of("don em gui", "kiem tra don ung tuyen", "xem don da gui")),
        Map.entry("/thuc-tap/nhiem-vu", List.of("gui bai lam", "gui bai tuan", "up bai tap", "gui bao cao hang tuan")),
        Map.entry("/thuc-tap/bao-cao-danh-gia", List.of("duoc may diem", "diem cua em", "ket qua cham bai")),
        Map.entry("/admin/articles", List.of("dang tin len trang chu", "viet tin cho mang luoi")),
        Map.entry("/admin/audit", List.of("ai da sua", "lich su he thong", "dau vet thao tac")));
    private static final Set<String> ARTICLE_STOP = Set.of("cho", "toi", "minh", "ban", "mot", "cac", "bai", "viet", "doc", "xem", "moi", "nao", "gi", "ve", "cua", "tren", "hay", "nhung", "the", "co", "khong", "roi", "duoc", "tim", "kiem", "nhat", "dang", "cong", "bo");
    private final JdbcTemplate jdbc;

    public AssistantKnowledge(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    Context publicContext(String audience) {
        List<Topic> topics = switch (audience == null ? "GUEST" : audience) {
            case "STUDENT" -> List.of(STUDENT_PUBLIC, INTRO, PROCESS, ARTICLES, REVIEWS, PRIVACY, REGISTRATION);
            case "ENTERPRISE", "SCHOOL" -> List.of(REGISTRATION, PROCESS, INTRO, PRIVACY, ARTICLES, REVIEWS, STUDENT_PUBLIC);
            default -> List.of(INTRO, PROCESS, REGISTRATION, STUDENT_PUBLIC, ARTICLES, REVIEWS, PRIVACY);
        };
        List<Article> articles = List.of();
        Reviews reviews = null;
        try {
            articles = jdbc.query("""
                SELECT id,category,title,summary FROM public_articles WHERE status='PUBLISHED'
                ORDER BY published_at DESC,id DESC LIMIT 10
                """, (row, i) -> new Article(row.getString(1), row.getString(2), row.getString(3), row.getString(4)));
        } catch (DataAccessException unavailable) { /* Static guidance remains available. */ }
        try {
            reviews = jdbc.queryForObject("""
                SELECT COUNT(*),AVG(rating) FROM partner_community_reviews WHERE review_status='PUBLISHED'
                """, (row, i) -> new Reviews(row.getLong(1), row.getDouble(2)));
        } catch (DataAccessException unavailable) { /* Omit unavailable aggregates. */ }
        return new Context(true, audience == null ? "GUEST" : audience, null, null, topics, articles, reviews);
    }

    Context portalContext(Set<String> roles, String path, String screen) {
        return portalContext(roles, path, screen, null);
    }

    Context portalContext(Set<String> roles, String path, String screen, String subRole) {
        String requested = roleForPath(path, screen);
        String role = roles.contains(requested) ? requested : List.of("ADMIN", "SCHOOL_STAFF", "ENTERPRISE", "STUDENT")
            .stream().filter(roles::contains).findFirst().orElse("GUEST");
        String effectiveSubRole = "ENTERPRISE".equals(role)
            ? (subRole != null ? subRole : inferSubRole(path, screen))
            : null;
        List<Topic> topics = PORTALS.getOrDefault(role, List.of());
        if ("HR".equals(effectiveSubRole)) {
            topics = topics.stream().map(topic -> MENTOR_WORKFLOW_QUESTION.equals(topic.question())
                ? route(topic.intent(), topic.keywords(), topic.question(),
                    "Trong Trao đổi nhóm, HR có quyền mời gõ @chatbot mời mentor <email>, kiểm tra nhóm và nhập căn cứ phân công rồi bấm Gửi lời mời kích hoạt Mentor. Theo dõi trong Lời mời Mentor đã gửi.\n\n"
                        + MENTOR_WORKFLOW, "Lời mời Mentor đã gửi", "/enterprise/mentor-invitations")
                : topic).toList();
        }
        Topic current = topics.stream().filter(topic -> topic.actions().stream().anyMatch(action ->
            path != null && (path.equals(action.target()) || path.startsWith(action.target() + "/")
                || (action.target().equals("/workspace/internship/overview") && path.startsWith("/workspace/internship/")))))
            .max(Comparator.comparingInt(topic -> topic.actions().getFirst().target().length())).orElse(null);
        return new Context(false, role, effectiveSubRole, current, topics, List.of(), null);
    }

    private static String inferSubRole(String path, String screen) {
        if ("/workspace/mentor-invitations".equals(path) || "mentor-invitations".equals(screen)) return "MENTOR";
        return null;
    }

    Topic pageTopic(Context context) { return context.publicPage() ? INTRO : context.screen(); }

    private String roleForPath(String path, String screen) {
        String page = path == null ? "" : path;
        String view = screen == null ? "" : screen;
        if (page.startsWith("/admin/") || view.startsWith("admin-")) return "ADMIN";
        if (page.startsWith("/school/") || page.equals("/workspace/delegations") || view.equals("school") || view.startsWith("school:")) return "SCHOOL_STAFF";
        if (page.startsWith("/enterprise/") || page.startsWith("/workspace/internship/") || view.equals("demands") || view.startsWith("enterprise:")) return "ENTERPRISE";
        if (page.equals("/tong-quan") || page.startsWith("/ho-so") || page.startsWith("/co-hoi") || page.startsWith("/loi-moi")
            || page.startsWith("/nguyen-vong") || page.startsWith("/thuc-tap/") || view.startsWith("student-")) return "STUDENT";
        return "GUEST";
    }

    Guidance guidance(Context context, Topic topic, Article article, String query) {
        var suggestions = suggestions(context, topic);
        if (article != null) {
            return new Guidance(article.title() + "\n" + article.summary(),
                List.of(articleAction(article), ARTICLES.actions().getFirst()), suggestions);
        }
        if (topic == ARTICLES) {
            if (context.articles().isEmpty()) return new Guidance(ARTICLES.instructions(), ARTICLES.actions(), suggestions);
            var latest = context.articles().stream().limit(3).toList();
            return new Guidance("Các bài viết mới nhất:\n" + String.join("\n", latest.stream().map(item -> "• " + item.title()).toList()),
                latest.stream().map(AssistantKnowledge::articleAction).toList(), suggestions);
        }
        if (topic == REVIEWS) {
            var star = STAR.matcher(query);
            if (star.find()) {
                String rating = star.group(1);
                return new Guidance("Mở Đánh giá cộng đồng và chọn bộ lọc " + rating + " sao để xem các đánh giá đang hiển thị ở mức này.",
                    List.of(REVIEWS.actions().get(7 - Integer.parseInt(rating)), REVIEWS.actions().get(1)), suggestions);
            }
            var stats = context.reviews();
            String reply = !asksReviewStats(query) || stats == null ? REVIEWS.instructions() : stats.count() == 0 ? "Chưa có đánh giá cộng đồng đang hiển thị."
                : "Có %d đánh giá đã công bố, điểm trung bình %s/5.".formatted(stats.count(), String.format(Locale.forLanguageTag("vi"), "%.1f", stats.average()));
            return new Guidance(reply, REVIEWS.actions().subList(0, 2), suggestions);
        }
        return new Guidance(topic.instructions(), topic.actions(), suggestions);
    }

    List<Action> qaActions(Context context, List<Action> proposed, String query) {
        var known = new HashSet<String>();
        context.topics().stream().flatMap(topic -> topic.actions().stream()).forEach(action -> known.add(action.type() + ':' + action.target()));
        if (context.publicPage()) known.add("link:/quen-mat-khau");
        else QA_ROUTES.getOrDefault(context.role(), Set.of()).forEach(route -> known.add("route:" + route));
        var star = STAR.matcher(query);
        String requestedStar = star.find() ? star.group(1) : null;
        return proposed.stream().filter(action -> known.contains(action.type() + ':' + action.target())).map(action -> {
            if (requestedStar == null || !action.type().equals("review") || !action.target().startsWith("star:")) return action;
            return action("Lọc " + requestedStar + " sao", "review", "star:" + requestedStar);
        }).limit(4).toList();
    }

    boolean asksReviewStats(String query) {
        return contains(query, "diem trung binh") || contains(query, "bao nhieu danh gia") || contains(query, "tong so review")
            || contains(query, "bao nhieu review") || contains(query, "thong ke sao trung binh");
    }

    Guidance statusGuidance(Context context, String query) {
        boolean registration = mentions(query, "ho so dang ky to chuc", "dang ky to chuc");
        if (registration && !context.role().equals("STUDENT") && !context.role().equals("ADMIN") && !context.isMentor()) {
            return new Guidance("Mở Hồ sơ của tôi và chọn hồ sơ đăng ký tổ chức để xem trạng thái và phản hồi xét duyệt.",
                List.of(action("Hồ sơ của tôi", "route", "/onboarding")), List.of());
        }

        String target = switch (context.role()) {
            case "SCHOOL_STAFF" -> cooperationStatusTarget(context.role(), query);
            case "ENTERPRISE" -> {
                if (context.isMentor()) {
                    // Mentor chỉ có quyền xem internship workspace, không được route HR-only targets
                    if (mentions(query, "nhiem vu", "bai nop", "bao cao tuan")) yield "/workspace/internship/groups";
                    if (mentions(query, "danh gia", "diem")) yield "/workspace/evaluations";
                    yield "";
                }
                yield cooperationStatusTarget(context.role(), query);
            }
            case "STUDENT" -> {
                if (mentions(query, "nguyen vong", "ung tuyen")) yield "/nguyen-vong";
                if (mentions(query, "loi moi", "chia se ho so")) yield "/loi-moi";
                if (mentions(query, "diem", "danh gia")) yield "/thuc-tap/bao-cao-danh-gia";
                if (mentions(query, "nhiem vu", "bai nop", "bao cao tuan")) yield "/thuc-tap/nhiem-vu";
                if (mentions(query, "thuc tap")) yield "/tong-quan";
                yield "";
            }
            case "ADMIN" -> {
                if (registration || mentions(query, "ho so to chuc", "ho so dang ky")) yield "/admin/organization-applications";
                if (mentions(query, "danh gia cong dong", "review")) yield "/admin/community-reviews";
                if (mentions(query, "bai viet", "tin tuc")) yield "/admin/articles";
                yield "";
            }
            default -> "";
        };

        Topic topic = context.topics().stream()
            .filter(item -> item.actions().getFirst().target().equals(target)).findFirst().orElse(null);
        if (topic != null) {
            Action destination = topic.actions().getFirst();
            boolean cooperationPortal = target.startsWith("/school/") || target.startsWith("/enterprise/");
            String scope = cooperationPortal ? " Chọn tổ chức, trường hoặc kỳ thực tập nếu màn hình có bộ lọc tương ứng." : "";
            return new Guidance("Mở " + destination.label() + " để xem trạng thái mới nhất." + scope
                + " Chọn hồ sơ liên quan nếu muốn xem chi tiết.", List.of(destination), suggestions(context, topic));
        }
        if (!mentions(query, "ho so", "trang thai", "tinh trang", "dang o buoc nao")) return null;
        return new Guidance("Bạn muốn kiểm tra trạng thái của loại hồ sơ nào? Cho mình biết tên hồ sơ hoặc tên màn hình nhé.",
            List.of(), suggestions(context, context.screen()));
    }

    private static String cooperationStatusTarget(String role, String query) {
        boolean school = role.equals("SCHOOL_STAFF");
        String prefix = school ? "/school/" : "/enterprise/";
        if (mentions(query, "tiep nhan", "placement")) return prefix + "placements";
        if (mentions(query, "ung vien", "de xuat sinh vien", "de cu sinh vien")) return prefix + "proposals";
        if (mentions(query, "hop tac", "bm 02", "bm02")) return prefix + "cooperations";
        if (mentions(query, "xac minh", "bm 03", "bm03", "ma so thue", "mst")) return prefix + "verifications";
        if (school && mentions(query, "nguyen vong")) return prefix + "preferences";
        if (school && mentions(query, "ho so thuc tap", "bao cao tuan", "bai nop")) return prefix + "internship-cases";
        if (!school && mentions(query, "mentor", "loi moi nguoi huong dan")) return prefix + "mentor-invitations";
        if (!school && mentions(query, "nhu cau", "ban nhap"))
            return prefix + (mentions(query, "duyet", "phan hoi", "da gui") ? "cooperations" : "demands");
        if (mentions(query, "thong bao")) return prefix + "notifications";
        return "";
    }

    private static boolean mentions(String query, String... phrases) {
        return Arrays.stream(phrases).anyMatch(phrase -> contains(query, phrase));
    }

    Guidance suggestionsOnly(Context context, Topic closest, boolean greeting) {
        if (context.topics().isEmpty()) return new Guidance("Tài khoản chưa có vai trò portal đang hoạt động. Bạn có thể kiểm tra quyền tại Tài khoản của tôi.",
            List.of(action("Tài khoản của tôi", "route", "/tai-khoan")), List.of());
        var actions = new ArrayList<Action>();
        if (closest != null && isTopicRelevantForSubRole(context, closest)) actions.add(closest.actions().getFirst());
        if (actions.isEmpty() && context.screen() != null && isTopicRelevantForSubRole(context, context.screen())) {
            actions.add(context.screen().actions().getFirst());
        }
        context.topics().stream()
            .filter(topic -> isTopicRelevantForSubRole(context, topic))
            .map(topic -> topic.actions().getFirst())
            .filter(action -> !actions.contains(action))
            .findFirst().ifPresent(actions::add);
        String message = greeting ? "Chào bạn! Mình có thể giúp bạn tìm chức năng hoặc hướng dẫn thao tác trên UTBridora."
            : "Mình chưa xác định được mục bạn cần. Bạn có thể chọn một câu hỏi gợi ý hoặc nói rõ hơn việc đang làm trên UTBridora.";
        return new Guidance(message, List.copyOf(actions), suggestionsForPrompt(context, closest));
    }

    Topic matchDirectFeature(String query, Context context) {
        if (context == null || context.publicPage() || query == null || query.isBlank()) return null;
        String role = context.role();
        if (mentions(query, "doi mat khau", "thay mat khau", "mat khau moi", "tai khoan cua toi")) {
            return findTopicByTarget(context, "/tai-khoan");
        }
        if (mentions(query, "danh muc ky nang", "bo ky nang", "ky nang chuan")) {
            return findTopicByTarget(context, "/danh-muc/ky-nang");
        }
        if ("ENTERPRISE".equals(role)) {
            boolean hasChatbot = contains(query, "chatbot");
            if (mentions(query, "tao tai khoan mentor", "luong mentor", "luong hoat dong mentor", "quy trinh mentor", "kich hoat mentor", "chap thuan huong dan", "luong hoat dong cua mentor")
                || hasChatbot && mentions(query, "moi mentor", "tao mentor")) {
                return findTopicByQuestion(context, MENTOR_WORKFLOW_QUESTION);
            }
            boolean asksCommands = mentions(query, "lenh", "nhac han", "sap het han", "qua han", "cho duyet", "cho nhan xet", "tien do nhom", "xem tien do", "bai nop cho");
            boolean asksTaskSplit = mentions(query, "ai chia viec", "chia viec tu dong", "chia task", "tu giao task", "tro ly chia viec", "chia viec bang ai", "chia viec cho sinh vien");
            if (hasChatbot) {
                if (asksCommands || !mentions(query, "chia viec", "giao viec", "phan cong", "tao task", "chia task")) {
                    return findTopicByQuestion(context, "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?");
                }
                return findTopicByQuestion(context, "Dùng @chatbot và AI chia việc cho sinh viên thế nào?");
            }
            if (asksTaskSplit) return findTopicByQuestion(context, "Dùng @chatbot và AI chia việc cho sinh viên thế nào?");
            if (asksCommands) return findTopicByQuestion(context, "Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?");
            if (mentions(query, "an ten", "thanh vien 1", "khong hien ten", "chua hien ten", "chua hien ho ten", "chua co ten", "chia se ho ten", "hien ho ten")) {
                return findTopicByQuestion(context, "Vì sao sinh viên chưa hiện họ tên trong nhóm?");
            }
            if (mentions(query, "lich hop", "tao lich hop", "hop truc tuyen", "video call", "phong hop", "goi video", "moi hop")) {
                return findTopicByQuestion(context, "Tạo lịch họp và vào phòng họp trực tuyến ở đâu?");
            }
            if (mentions(query, "trao doi nhom", "nhan tin nhom", "gui tep", "gui anh", "keo tha", "dan anh", "ctrl v", "ghim tin", "thu hoi tin")) {
                return findTopicByQuestion(context, "Dùng Trao đổi nhóm và gửi tệp thế nào?");
            }
            if (mentions(query, "cau hinh nhac han", "nhac han tu dong", "gom thong bao", "digest")) {
                return findTopicByQuestion(context, "Cấu hình nhắc hạn nhiệm vụ và xem thông báo ở đâu?");
            }
            if (mentions(query, "ket thuc thuc tap", "dong ho so", "dong case", "hoan thanh binh thuong", "normal completion", "ket thuc som")) {
                return findTopicByQuestion(context, "Điều kiện kết thúc và đóng hồ sơ thực tập là gì?");
            }
            if (mentions(query, "bao cao tuan", "nhan xet bao cao", "duyet bao cao")) {
                return findTopicByQuestion(context, "Xem và nhận xét báo cáo tuần của sinh viên ở đâu?");
            }
            if (!context.isMentor()) {
                if (mentions(query, "dang ky to chuc", "xac thuc to chuc", "ho so dang ky to chuc", "quyen dai dien", "mandate", "chu ky so")) {
                    return findTopicByTarget(context, "/onboarding");
                }
                if (mentions(query, "ho so cong bo", "ho so to chuc cua toi", "pham vi cong bo", "kham pha som")) {
                    return findTopicByTarget(context, "/partners/manage");
                }
                if (mentions(query, "coordinator", "phan cong hr", "cap phan cong hr")) {
                    return findTopicByTarget(context, "/workspace/assignments");
                }
                if (mentions(query, "tao dot", "dot thuc tap", "chia nhom", "tiep nhan vao dot")) {
                    return findTopicByTarget(context, "/workspace/internship/cohorts");
                }
                if (mentions(query, "van de phat sinh", "y dinh tuyen dung", "xu ly van de", "quan ly thuc tap")) {
                    return findTopicByTarget(context, "/workspace/operations");
                }
                if (mentions(query, "freelance", "du an ngan han", "offer freelance", "dang du an")) {
                    return findTopicByTarget(context, "/freelance");
                }
                if (mentions(query, "tuyen chon", "phong van", "sang loc", "lich phong van", "bai test", "ke hoach tuyen chon", "rsvp")) {
                    return findTopicByTarget(context, "/tuyen-chon");
                }
                if (mentions(query, "ket noi doi tac", "mang luoi doi tac", "ra soat su co")) {
                    return findTopicByTarget(context, "/partners/connections");
                }
                if (mentions(query, "phan quyen", "quan ly quyen", "phan cong pham vi", "moi thanh vien to chuc")) {
                    return findTopicByTarget(context, "/workspace/permissions");
                }
            }
        } else if ("STUDENT".equals(role)) {
            if (mentions(query, "an ten", "hien ten", "thanh vien 1", "chia se ho ten", "chia se ten", "cho phep xem ho ten", "hien thi ten", "thuc tap cua toi")) {
                return findTopicByQuestion(context, "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?");
            }
            if (mentions(query, "lich hop", "hop truc tuyen", "video call", "phong hop", "trao doi nhom", "nhan tin nhom", "gui anh", "keo tha", "ctrl v")) {
                return findTopicByQuestion(context, "Trao đổi nhóm và vào lịch họp trực tuyến ở đâu?");
            }
            if (mentions(query, "freelance", "du an ngan han", "offer freelance", "xac nhan offer")) {
                return findTopicByTarget(context, "/freelance");
            }
            if (mentions(query, "tuyen chon", "phong van", "sang loc", "lich phong van", "bai test", "rsvp", "nop bai bo sung")) {
                return findTopicByTarget(context, "/tuyen-chon");
            }
            if (mentions(query, "kham pha doi tac", "mang luoi doi tac", "doanh nghiep doi tac")) {
                return findTopicByTarget(context, "/partners/discovery");
            }
        } else if ("SCHOOL_STAFF".equals(role)) {
            if (mentions(query, "xac nhan coordinator", "coordinator doanh nghiep")) {
                return findTopicByTarget(context, "/workspace/delegations");
            }
            if (mentions(query, "kich hoat tiep nhan", "sinh case", "duyet tiep nhan")) {
                return findTopicByTarget(context, "/school/placements");
            }
            if (mentions(query, "rubric", "chinh sach xem diem", "cong bo danh gia")) {
                return findTopicByTarget(context, "/workspace/evaluations");
            }
            if (mentions(query, "ho so cong bo", "ho so to chuc cua toi")) {
                return findTopicByTarget(context, "/partners/manage");
            }
            if (mentions(query, "tuyen chon", "phong van", "sang loc")) {
                return findTopicByTarget(context, "/tuyen-chon");
            }
            if (mentions(query, "freelance", "du an ngan han", "duyet du an freelance")) {
                return findTopicByTarget(context, "/freelance");
            }
            if (mentions(query, "ket noi doi tac", "mang luoi doi tac", "ra soat su co")) {
                return findTopicByTarget(context, "/partners/connections");
            }
            if (mentions(query, "quan ly quyen", "phan quyen chi tiet", "moi thanh vien")) {
                return findTopicByTarget(context, "/workspace/permissions");
            }
        } else if ("ADMIN".equals(role)) {
            if (mentions(query, "quyet dinh nhay cam", "chuyen nguoi dai dien", "tam ngung to chuc", "khoi phuc to chuc")) {
                return findTopicByTarget(context, "/admin/sensitive-decisions");
            }
            if (mentions(query, "ho so ra soat", "khieu nai doi tac", "su co mang luoi")) {
                return findTopicByTarget(context, "/admin/review-cases");
            }
            if (mentions(query, "chien dich cong bo", "cong bo doi tac")) {
                return findTopicByTarget(context, "/admin/partner-publication-campaigns");
            }
            if (mentions(query, "thong ke doi chieu", "ty le khop")) {
                return findTopicByTarget(context, "/admin/matching-statistics");
            }
        }
        return null;
    }

    private static Topic findTopicByQuestion(Context context, String question) {
        return context.topics().stream().filter(t -> t.question().equals(question)).findFirst().orElse(null);
    }

    private static Topic findTopicByTarget(Context context, String target) {
        return context.topics().stream()
            .filter(t -> !t.actions().isEmpty() && target.equals(t.actions().getFirst().target()))
            .findFirst().orElse(null);
    }

    static List<String> allowedQuestionsForContext(Context context, Set<String> excludeFolded) {
        var out = new LinkedHashSet<String>();
        for (Topic t : context.topics()) {
            if (!isTopicRelevantForSubRole(context, t)) continue;
            if (isQuestionAllowed(context, t.question(), "", excludeFolded)) {
                out.add(t.question());
            }
        }
        return List.copyOf(out);
    }

    private List<String> suggestionsForPrompt(Context context, Topic closest) {
        var questions = new LinkedHashSet<String>();
        if (closest != null && isTopicRelevantForSubRole(context, closest)) {
            questions.add(closest.question());
        }
        if (context.screen() != null && isTopicRelevantForSubRole(context, context.screen())) {
            questions.add(context.screen().question());
        }
        for (Topic t : context.topics()) {
            if (isTopicRelevantForSubRole(context, t)) questions.add(t.question());
            if (questions.size() >= 3) break;
        }
        return questions.stream().limit(3).toList();
    }

    private List<String> suggestions(Context context, Topic related) {
        return followUpSuggestions(context, related == null ? null : related.intent(),
            related == null ? null : related.question(), Set.of());
    }

    static List<String> followUpSuggestions(Context context, String answeredIntent, String answeredQuestion, Set<String> excludeFolded) {
        var questions = new LinkedHashSet<String>();
        String answeredFolded = answeredQuestion == null ? "" : TrainedIntentModel.fold(answeredQuestion);
        if (answeredQuestion != null) {
            for (String next : FOLLOW_UPS.getOrDefault(answeredQuestion, List.of())) {
                if (isQuestionAllowed(context, next, answeredFolded, excludeFolded)) {
                    questions.add(next);
                }
            }
        }
        if (questions.size() < 3 && context.screen() != null && isTopicRelevantForSubRole(context, context.screen())) {
            String screenQ = context.screen().question();
            if (isQuestionAllowed(context, screenQ, answeredFolded, excludeFolded)) {
                questions.add(screenQ);
            }
            for (String next : FOLLOW_UPS.getOrDefault(screenQ, List.of())) {
                if (isQuestionAllowed(context, next, answeredFolded, excludeFolded)) {
                    questions.add(next);
                }
            }
        }
        if (questions.size() < 3) {
            for (Topic t : context.topics()) {
                if (!isTopicRelevantForSubRole(context, t)) continue;
                if (answeredIntent != null && answeredIntent.equals(t.intent()) && t.question().equals(answeredQuestion)) continue;
                if (isQuestionAllowed(context, t.question(), answeredFolded, excludeFolded)) {
                    questions.add(t.question());
                    if (questions.size() >= 3) break;
                }
            }
        }
        return questions.stream().limit(3).toList();
    }

    static boolean isQuestionRelevantForSubRole(Context context, String question) {
        if (!context.isMentor() || question == null) return true;
        String folded = TrainedIntentModel.fold(question);
        if (contains(folded, "nhu cau") || contains(folded, "xac minh") || contains(folded, "hop tac")
                || contains(folded, "ung vien") || contains(folded, "danh ba doi tac") || contains(folded, "tiep nhan")
                || contains(folded, "freelance") || contains(folded, "tuyen chon") || contains(folded, "phong van")
                || contains(folded, "ket noi") || contains(folded, "phan quyen") || contains(folded, "coordinator")
                || contains(folded, "ho so cong bo") || contains(folded, "dang ky va xac thuc ho so to chuc")
                || contains(folded, "tao dot") || contains(folded, "y dinh tuyen dung")) {
            return false;
        }
        for (Topic t : context.topics()) {
            if (t.question().equals(question)) return isTopicRelevantForSubRole(context, t);
        }
        return true;
    }

    static boolean isTopicRelevantForSubRole(Context context, Topic topic) {
        if (!context.isMentor() || topic == null || topic.actions().isEmpty()) return true;
        return !HR_ONLY_TARGETS.contains(topic.actions().getFirst().target());
    }

    private static boolean isQuestionAllowed(Context context, String candidate, String answeredFolded, Set<String> excludeFolded) {
        if (candidate == null || candidate.isBlank()) return false;
        if (!isQuestionRelevantForSubRole(context, candidate)) return false;
        String folded = TrainedIntentModel.fold(candidate);
        if (!answeredFolded.isEmpty() && (folded.equals(answeredFolded) || sameTopicOverlap(folded, answeredFolded))) return false;
        for (String ex : excludeFolded) {
            if (folded.equals(ex) || sameTopicOverlap(folded, ex)) return false;
        }
        return true;
    }

    static boolean sameTopicOverlap(String a, String b) {
        if (a == null || b == null || a.isBlank() || b.isBlank()) return false;
        Set<String> wa = contentWords(a);
        Set<String> wb = contentWords(b);
        if (wa.isEmpty() || wb.isEmpty()) return false;
        long shared = wa.stream().filter(wb::contains).count();
        int smaller = Math.min(wa.size(), wb.size());
        return shared >= 2 && (double) shared / smaller >= 0.60;
    }

    private static final Set<String> QUESTION_STOP = Set.of(
        "o", "dau", "the", "nao", "lam", "sao", "gi", "cua", "cho", "va", "co", "duoc", "khong", "k",
        "cach", "dung", "de", "xem", "mo", "toi", "minh", "em", "ban", "nhu", "khi", "trong", "hay", "la", "bi", "chua", "da", "xong", "roi"
    );

    private static Set<String> contentWords(String folded) {
        Set<String> out = new HashSet<>();
        for (String w : folded.split("\\s+")) {
            if (w.length() >= 2 && !QUESTION_STOP.contains(w)) out.add(w);
        }
        return out;
    }

    Topic closest(String query, List<Topic> topics) {
        Topic best = null;
        int bestScore = 0;
        for (Topic topic : topics) {
            int score = Arrays.stream(topic.keywords().split("\\|")).map(TrainedIntentModel::fold).filter(word -> contains(query, word))
                .mapToInt(String::length).sum();
            if (score > bestScore) { best = topic; bestScore = score; }
        }
        return best;
    }

    Topic matchAlias(String query, List<Topic> topics) {
        String[] words = query.split(" ");
        Topic best = null;
        int highest = 0;
        boolean ambiguous = false;
        for (Topic topic : topics) {
            for (String alias : ALIASES.getOrDefault(topic.actions().getFirst().target(), List.of())) {
                int score = contains(query, alias) ? 1000 + alias.length() : matchesWithTypo(words, alias.split(" ")) ? alias.length() : 0;
                if (score > highest) { best = topic; highest = score; ambiguous = false; }
                else if (score > 0 && score == highest && !topic.equals(best)) ambiguous = true;
            }
        }
        return ambiguous ? null : best;
    }

    private static boolean matchesWithTypo(String[] words, String[] phrase) {
        for (int start = 0; start + phrase.length <= words.length; start++) {
            int edits = 0;
            int offset = 0;
            for (; offset < phrase.length; offset++) {
                String actual = words[start + offset], expected = phrase[offset];
                if (actual.equals(expected)) continue;
                if (++edits > 1 || expected.length() < 4 || !oneEditApart(actual, expected)) break;
            }
            if (offset == phrase.length && edits == 1) return true;
        }
        return false;
    }

    private static boolean oneEditApart(String actual, String expected) {
        if (Math.abs(actual.length() - expected.length()) > 1) return false;
        if (actual.length() != expected.length()) {
            String shorter = actual.length() < expected.length() ? actual : expected;
            String longer = actual.length() < expected.length() ? expected : actual;
            int mismatch = 0;
            while (mismatch < shorter.length() && shorter.charAt(mismatch) == longer.charAt(mismatch)) mismatch++;
            return longer.substring(mismatch + 1).equals(shorter.substring(mismatch));
        }
        int first = -1, second = -1;
        for (int i = 0; i < actual.length(); i++) {
            if (actual.charAt(i) == expected.charAt(i)) continue;
            if (first < 0) first = i;
            else if (second < 0) second = i;
            else return false;
        }
        return first >= 0 && (second < 0 || second == first + 1 && actual.charAt(first) == expected.charAt(second)
            && actual.charAt(second) == expected.charAt(first));
    }

    Article relevantArticle(String query, List<Article> articles) {
        if (articles.isEmpty()) return null;
        var terms = articleTerms(query);
        if (terms.isEmpty()) return null;
        var documents = articles.stream().map(article -> articleTerms(article.title() + " " + article.summary())).toList();
        Map<String, Integer> documentFrequency = new HashMap<>();
        documents.forEach(document -> document.keySet().forEach(word -> documentFrequency.merge(word, 1, Integer::sum)));
        var queryWeights = tfIdf(terms, documentFrequency, documents.size());
        double queryNorm = norm(queryWeights);
        Article best = null;
        double highest = 0.24;
        for (int i = 0; i < articles.size(); i++) {
            var article = articles.get(i);
            String title = TrainedIntentModel.fold(article.title());
            if (!title.isBlank() && contains(query, title)) return article;
            var weights = tfIdf(documents.get(i), documentFrequency, documents.size());
            var titleWeights = tfIdf(articleTerms(title), documentFrequency, documents.size());
            double cosine = .7 * cosine(weights, queryWeights, queryNorm) + .3 * cosine(titleWeights, queryWeights, queryNorm);
            if (cosine > highest) { highest = cosine; best = article; }
        }
        return best;
    }

    private Map<String,Integer> articleTerms(String text) {
        Map<String,Integer> terms = new HashMap<>();
        for (String word : TrainedIntentModel.fold(text).split(" ")) {
            if (word.length() > 2 && !ARTICLE_STOP.contains(word)) terms.merge(word, 1, Integer::sum);
        }
        return terms;
    }

    private Map<String,Double> tfIdf(Map<String,Integer> terms, Map<String,Integer> frequency, int size) {
        Map<String,Double> weights = new HashMap<>();
        terms.forEach((word, count) -> weights.put(word, (1 + Math.log(count))
            * (1 + Math.log((1.0 + size) / (1 + frequency.getOrDefault(word, 0))))));
        return weights;
    }

    private double norm(Map<String,Double> weights) {
        return Math.sqrt(weights.values().stream().mapToDouble(value -> value * value).sum());
    }

    private double cosine(Map<String,Double> document, Map<String,Double> query, double queryNorm) {
        double documentNorm = norm(document);
        if (documentNorm == 0) return 0;
        return document.entrySet().stream().mapToDouble(entry -> entry.getValue() * query.getOrDefault(entry.getKey(), 0.0))
            .sum() / (documentNorm * queryNorm);
    }

    static boolean contains(String text, String word) { return (" " + text + " ").contains(" " + word + " "); }
    private static Topic topic(String intent, String keywords, String question, String instructions, Action... actions) {
        return new Topic(intent, keywords, question, instructions, List.of(actions));
    }
    private static Topic route(String intent, String keywords, String question, String instructions, String label, String target) {
        return topic(intent, keywords, question, instructions, action(label, "route", target));
    }
    private static Action action(String label, String type, String target) { return new Action(label, type, target); }
    private static Action articleAction(Article article) { return action("Đọc: " + article.title(), "article", article.id()); }
}
