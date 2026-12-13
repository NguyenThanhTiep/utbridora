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
    record Context(boolean publicPage, String role, Topic screen, List<Topic> topics, List<Article> articles, Reviews reviews) {}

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
            route("SCHOOL_STAFF_SETUP", "phân công|cấp quyền|cán bộ", "Phân công cán bộ thế nào?", "Chọn trường và kỳ, rồi cấp quyền cho thành viên phù hợp trong phạm vi được giao.", "Phân công quyền cán bộ", "/workspace/delegations"),
            route("SCHOOL_STAFF_STUDENT_IMPORT", "danh sách sinh viên|nhập sinh viên|kích hoạt|nhập danh sách", "Mời sinh viên kích hoạt ở đâu?", "Mở Danh sách và kích hoạt, chọn kỳ rồi nhập danh sách sinh viên và gửi lời mời kích hoạt.", "Danh sách và kích hoạt", "/school/students"),
            route("SCHOOL_STAFF_REVIEW", "xác minh|hồ sơ doanh nghiệp", "Duyệt xác minh doanh nghiệp ở đâu?", "Mở hồ sơ xác minh, kiểm tra thông tin và minh chứng, rồi chọn kết quả xét duyệt theo quyền được giao.", "Xác minh doanh nghiệp", "/school/verifications"),
            route("SCHOOL_STAFF_REVIEW", "hợp tác|duyệt nhu cầu|đề nghị", "Duyệt đề nghị hợp tác ở đâu?", "Mở đề nghị đã gửi, xem nhu cầu và tiêu chí. Chọn phê duyệt, yêu cầu bổ sung hoặc từ chối và ghi căn cứ.", "Duyệt hợp tác", "/school/cooperations"),
            route("SCHOOL_STAFF_MATCHING", "đối chiếu|matching|đề cử", "Đối chiếu hồ sơ thế nào?", "Chọn nhu cầu đã duyệt, chạy đối chiếu, xem nhóm đáp ứng rồi chọn sinh viên để đề cử.", "Đối chiếu hồ sơ", "/school/matching"),
            route("SCHOOL_STAFF_MATCHING", "đề xuất|mời sinh viên|chia sẻ", "Theo dõi đề xuất sinh viên ở đâu?", "Theo dõi lời mời, sự đồng ý của sinh viên và chia sẻ hồ sơ theo quyền trước khi doanh nghiệp phản hồi.", "Đề xuất sinh viên", "/school/proposals"),
            route("SCHOOL_STAFF_MATCHING", "nguyện vọng|rà soát", "Rà soát nguyện vọng ở đâu?", "Chọn kỳ và trạng thái, mở từng nguyện vọng để xem nội dung sinh viên gửi và ghi nhận rà soát.", "Rà soát nguyện vọng", "/school/preferences"),
            route("SCHOOL_STAFF_FOLLOWUP", "theo dõi|hồ sơ thực tập", "Theo dõi hồ sơ thực tập ở đâu?", "Chọn đúng phạm vi trường và kỳ, mở hồ sơ thực tập để theo dõi tiến độ.", "Theo dõi hồ sơ thực tập", "/school/internship-cases"),
            route("SCHOOL_STAFF_FOLLOWUP", "đánh giá|công bố|xem điểm", "Công bố đánh giá ở đâu?", "Tại Đánh giá thực tập, chọn kỳ và mở đánh giá đã nộp. Kiểm tra chính sách xem điểm, nhập căn cứ và công bố nếu có quyền.", "Đánh giá thực tập", "/workspace/evaluations"),
            route("SCHOOL_STAFF_MATCHING", "báo cáo|thống kê", "Xem thống kê đối chiếu ở đâu?", "Chọn kỳ cần xem để theo dõi các lượt đối chiếu và kết quả gần nhất của từng nhu cầu.", "Thống kê đối chiếu", "/school/reports"),
            route("SCHOOL_STAFF_FOLLOWUP", "tổng quan", "Tổng quan nhà trường có gì?", "Trang Tổng quan giúp bạn xem số liệu thực tập, thông báo gần đây và hồ sơ cần xử lý. Chọn kỳ thực tập để xem đúng phạm vi.", "Tổng quan", "/school/overview"),
            route("SCHOOL_STAFF_FOLLOWUP", "tiếp nhận", "Theo dõi tiếp nhận ở đâu?", "Trang Tiếp nhận thực tập giúp bạn xem tiến độ chỉ tiêu và xử lý hồ sơ tiếp nhận theo quyền được giao.", "Tiếp nhận thực tập", "/school/placements"),
            route("SCHOOL_STAFF_FOLLOWUP", "thông báo", "Mở thông báo ở đâu?", "Trang Thông báo tập hợp các cập nhật về hồ sơ xác minh, đề nghị hợp tác và tiếp nhận. Chọn một thông báo để mở hồ sơ liên quan.", "Thông báo", "/school/notifications")),
        "ENTERPRISE", List.of(
            route("ENTERPRISE_DEMAND", "nhu cầu|tạo nhu cầu|gửi hợp tác|bản nháp|tiếp theo", "Tạo nhu cầu xong làm gì?", "Tại Nhu cầu thực tập, chọn trường đã duyệt xác minh cho doanh nghiệp và kỳ phù hợp. Lưu bản nháp, rồi bấm Gửi hợp tác để trường xét duyệt. Theo dõi phản hồi trong Thông báo.", "Nhu cầu thực tập", "/enterprise/demands"),
            route("ENTERPRISE_VERIFICATION", "xác minh|chưa duyệt xác minh|không gửi được", "Xác minh theo trường thế nào?", "Tạo hồ sơ xác minh cho đúng trường, bổ sung minh chứng rồi gửi. Khi trường duyệt, bạn có thể chọn trường đó và gửi đề nghị hợp tác.", "Xác minh theo trường", "/enterprise/verifications"),
            route("ENTERPRISE_VERIFICATION", "hồ sơ đối tác|danh bạ|tìm trường|khám phá", "Tìm hồ sơ đối tác ở đâu?", "Dùng danh bạ để tìm trường hoặc doanh nghiệp và mở hồ sơ trong phạm vi được phép xem.", "Danh bạ đối tác", "/partners/directory"),
            route("ENTERPRISE_CANDIDATES", "ứng viên|đề xuất sinh viên|duyệt sinh viên", "Xem ứng viên được đề xuất ở đâu?", "Mở ứng viên và xem hồ sơ đã được chia sẻ, sau đó phản hồi đề xuất nếu có quyền.", "Ứng viên đề xuất", "/enterprise/proposals"),
            route("ENTERPRISE_INTERNSHIP", "mời mentor|mời người hướng dẫn|lời mời mentor", "Theo dõi lời mời người hướng dẫn ở đâu?", "Trong không gian thực tập, chọn đợt và nhóm để mời người hướng dẫn. Theo dõi trạng thái các lời mời trong danh sách đã gửi.", "Lời mời Mentor đã gửi", "/enterprise/mentor-invitations"),
            route("ENTERPRISE_INTERNSHIP", "đợt|nhóm|ca thực tập|bảng công việc|kanban", "Quản lý nhóm thực tập ở đâu?", "Chọn phân công và đợt thực tập. Mở nhóm để xem hồ sơ, người hướng dẫn và bảng công việc theo quyền.", "Không gian thực tập", "/workspace/internship/overview"),
            route("ENTERPRISE_EVALUATION", "đánh giá|chấm điểm|nộp điểm", "Đánh giá sinh viên ở đâu?", "Mở đánh giá đúng hồ sơ. Người hướng dẫn chấm theo tiêu chí và nộp đánh giá trong phạm vi được phân công.", "Đánh giá thực tập", "/workspace/evaluations"),
            route("ENTERPRISE_DEMAND", "tổng quan", "Tổng quan doanh nghiệp có gì?", "Trang Tổng quan giúp bạn xem tình hình tuyển thực tập, tiến độ hợp tác và thông báo gần đây. Chọn trường hoặc kỳ thực tập để xem đúng phạm vi.", "Tổng quan", "/enterprise/overview"),
            route("ENTERPRISE_DEMAND", "hợp tác|đề nghị đã gửi", "Theo dõi đề nghị hợp tác ở đâu?", "Trang Hợp tác giúp bạn tra cứu đề nghị đã gửi, xem trạng thái xét duyệt và đọc phản hồi của nhà trường.", "Hợp tác", "/enterprise/cooperations"),
            route("ENTERPRISE_INTERNSHIP", "tiếp nhận", "Xem tiến độ tiếp nhận ở đâu?", "Trang Tiếp nhận thực tập giúp bạn theo dõi chỉ tiêu và xem chi tiết các hồ sơ tiếp nhận theo nhu cầu tuyển.", "Tiếp nhận thực tập", "/enterprise/placements"),
            route("ENTERPRISE_CANDIDATES", "thông báo", "Mở thông báo ở đâu?", "Trang Thông báo giúp bạn theo dõi kết quả xác minh, xét duyệt hợp tác và cập nhật về ứng viên. Chọn một thông báo để mở hồ sơ liên quan.", "Thông báo", "/enterprise/notifications")),
        "STUDENT", List.of(
            route("STUDENT_ACTIVATION", "tổng quan|bắt đầu|kích hoạt", "Nên bắt đầu từ đâu?", "Mở Tổng quan để xem tiến độ và những việc cần làm trong kỳ thực tập.", "Tổng quan", "/tong-quan"),
            route("STUDENT_PROFILE", "hồ sơ|thông tin cá nhân|kỹ năng", "Cập nhật hồ sơ ở đâu?", "Mở Hồ sơ để kiểm tra thông tin cá nhân, học vấn và kỹ năng.", "Hồ sơ", "/ho-so"),
            route("STUDENT_PROFILE", "năng lực|dự án|chứng chỉ|cv|minh chứng", "Thêm dự án và CV ở đâu?", "Mở Hồ sơ năng lực, chọn dự án, chứng chỉ, CV hoặc minh chứng rồi cập nhật thông tin tương ứng.", "Hồ sơ năng lực", "/ho-so/nang-luc"),
            route("STUDENT_OPPORTUNITIES", "cơ hội|tìm thực tập|vị trí", "Tìm cơ hội thực tập ở đâu?", "Mở Cơ hội thực tập, xem tiêu chí và thời hạn của cơ hội đang công bố trước khi gửi nguyện vọng.", "Cơ hội thực tập", "/co-hoi"),
            route("STUDENT_PREFERENCES", "nguyện vọng|ứng tuyển", "Xem nguyện vọng đã gửi ở đâu?", "Sau khi gửi nguyện vọng từ một cơ hội, bạn có thể xem trạng thái tại Nguyện vọng.", "Nguyện vọng", "/nguyen-vong"),
            route("STUDENT_PREFERENCES", "lời mời|chia sẻ hồ sơ|đồng ý", "Phản hồi lời mời thế nào?", "Mở lời mời, xem thông tin và phạm vi chia sẻ hồ sơ, rồi chọn phản hồi phù hợp.", "Lời mời", "/loi-moi"),
            route("STUDENT_INTERNSHIP", "nhiệm vụ|báo cáo tuần|bài nộp", "Nộp báo cáo tuần ở đâu?", "Mở trang Nhiệm vụ, chọn hồ sơ thực tập rồi mở Báo cáo tuần hoặc nhiệm vụ cần nộp.", "Nhiệm vụ thực tập", "/thuc-tap/nhiem-vu"),
            route("STUDENT_INTERNSHIP", "kết quả|điểm|đánh giá", "Xem điểm thực tập ở đâu?", "Mở Báo cáo và đánh giá. Điểm hiển thị khi nhà trường đã công bố và chính sách của kỳ cho phép.", "Báo cáo và đánh giá", "/thuc-tap/bao-cao-danh-gia")),
        "ADMIN", List.of(
            route("ADMIN_DIRECTORY", "tổng quan|dashboard", "Xem tổng quan quản trị ở đâu?", "Mở Tổng quan quản trị để xem hoạt động và truy cập các khu vực quản lý.", "Tổng quan quản trị", "/admin/overview"),
            route("ADMIN_DIRECTORY", "người dùng|tài khoản", "Quản lý tài khoản ở đâu?", "Mở danh sách người dùng để tra cứu tài khoản và trạng thái theo quyền.", "Người dùng", "/admin/users"),
            route("ADMIN_DIRECTORY", "danh sách tổ chức|tổ chức đã xác minh", "Xem danh sách tổ chức ở đâu?", "Mở Tổ chức để tìm trường hoặc doanh nghiệp và xem trạng thái.", "Tổ chức", "/admin/organizations"),
            route("ADMIN_APPLICATIONS", "hồ sơ đăng ký|duyệt tổ chức|minh chứng|xác minh", "Duyệt hồ sơ đăng ký ở đâu?", "Mở hồ sơ đăng ký tổ chức, kiểm tra thông tin và minh chứng quyền đại diện rồi xử lý theo thẩm quyền.", "Xét duyệt tổ chức", "/admin/organization-applications"),
            route("ADMIN_PUBLIC_CONTENT", "bài viết|tin tức|xuất bản", "Đăng bài viết ở đâu?", "Mở Tin tức & hoạt động để soạn bài, tải ảnh bìa và xuất bản.", "Tin tức & hoạt động", "/admin/articles"),
            route("ADMIN_PUBLIC_CONTENT", "đánh giá|nhận xét|cộng đồng", "Quản lý đánh giá cộng đồng ở đâu?", "Mở Đánh giá cộng đồng để xem các đánh giá đang hiển thị hoặc đã ẩn. Bạn có thể ẩn hoặc hiển thị lại đánh giá theo quyền được cấp.", "Đánh giá cộng đồng", "/admin/community-reviews"),
            route("ADMIN_AUDIT", "nhật ký|audit|kiểm toán", "Xem nhật ký kiểm toán ở đâu?", "Dùng bộ lọc trong nhật ký kiểm toán để tra cứu sự kiện quản trị trong phạm vi được phép.", "Nhật ký kiểm toán", "/admin/audit")));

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
        Map.entry("/enterprise/mentor-invitations", List.of("ru nguoi huong dan", "moi nguoi kem sinh vien")),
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
        return new Context(true, audience == null ? "GUEST" : audience, null, topics, articles, reviews);
    }

    Context portalContext(Set<String> roles, String path, String screen) {
        String requested = roleForPath(path, screen);
        String role = roles.contains(requested) ? requested : List.of("ADMIN", "SCHOOL_STAFF", "ENTERPRISE", "STUDENT")
            .stream().filter(roles::contains).findFirst().orElse("GUEST");
        List<Topic> topics = PORTALS.getOrDefault(role, List.of());
        Topic current = topics.stream().filter(topic -> topic.actions().stream().anyMatch(action ->
            path != null && (path.equals(action.target()) || path.startsWith(action.target() + "/")
                || (action.target().equals("/workspace/internship/overview") && path.startsWith("/workspace/internship/")))))
            .max(Comparator.comparingInt(topic -> topic.actions().getFirst().target().length())).orElse(null);
        return new Context(false, role, current, topics, List.of(), null);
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
        if (registration && !context.role().equals("STUDENT") && !context.role().equals("ADMIN")) {
            return new Guidance("Mở Hồ sơ của tôi và chọn hồ sơ đăng ký tổ chức để xem trạng thái và phản hồi xét duyệt.",
                List.of(action("Hồ sơ của tôi", "route", "/onboarding")), List.of());
        }

        String target = switch (context.role()) {
            case "SCHOOL_STAFF", "ENTERPRISE" -> cooperationStatusTarget(context.role(), query);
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
        if (closest != null) actions.add(closest.actions().getFirst());
        context.topics().stream().map(topic -> topic.actions().getFirst()).filter(action -> !actions.contains(action))
            .findFirst().ifPresent(actions::add);
        String message = greeting ? "Chào bạn! Mình có thể giúp bạn tìm chức năng hoặc hướng dẫn thao tác trên UTBridora."
            : "Mình chưa xác định được mục bạn cần. Bạn có thể chọn một câu hỏi gợi ý hoặc nói rõ hơn việc đang làm trên UTBridora.";
        return new Guidance(message, List.copyOf(actions), suggestions(context, closest));
    }

    private List<String> suggestions(Context context, Topic related) {
        var questions = new LinkedHashSet<String>();
        if (related != null) questions.add(related.question());
        context.topics().stream().map(Topic::question).forEach(questions::add);
        return questions.stream().limit(3).toList();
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
