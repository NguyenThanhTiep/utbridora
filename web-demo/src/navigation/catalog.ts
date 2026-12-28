// Canonical screen metadata; entry hints are not server authorization.
const definitions = [
  {id:'permission-management',title:'Quản lý quyền và phân công',description:'Xem quyền được giao, cấp bổ sung, điều chỉnh và thu hồi trong phạm vi quản lý.',icon:'shield',permission:null},
  {id:'conversation',title:'Trao đổi',description:'Hội thoại trong phạm vi nhóm hoặc công việc được cấp quyền.',icon:'mail',permission:null},
  {id:'screening',title:'Tuyển chọn',description:'Phỏng vấn, bài làm và kết quả theo quyền hiện hành.',icon:'users',permission:null},
  {id:'freelance',title:'Freelance',description:'Dự án, ứng tuyển và thực hiện Agreement.',icon:'briefcase',permission:null},
  {id:'delivery-operations',title:'Vận hành email',description:'Theo dõi hàng đợi email và xử lý lượt gửi theo quyền vận hành hiện hành.',icon:'mail',permission:'DELIVERY_OPERATE'},
 {id:'community-reviews-admin',title:'Đánh giá cộng đồng',description:'Duyệt nội dung xuất hiện trên trang Mạng lưới đối tác.',icon:'shield',permission:'organization:admin:review'},
 {id:'public-articles-admin',title:'Tin tức và hoạt động',description:'Soạn thảo và xuất bản bài viết trên trang Góc kết nối.',icon:'activity',permission:'organization:admin:review'},
  {id:'network-connections',title:'Đề nghị kết nối',description:'Trao đổi hai chiều theo quyền đại diện hiện hành.',icon:'building',permission:null},
  {id:'network-cases',title:'Yêu cầu xem xét',description:'Theo dõi nội dung riêng của vụ việc có liên quan.',icon:'shield',permission:null},
  {id:'network-notifications',title:'Thông báo mạng lưới',description:'Cập nhật và công việc theo quyền hiện hành.',icon:'mail',permission:null},
  {id:'network-case-admin',title:'Xử lý vụ việc',description:'Tiếp nhận, phản hồi và phân xử độc lập.',icon:'shield',permission:'organization:concern:review'},
  {id:'partner-discovery',title:'Khám phá đối tác',description:'Tìm hiểu tổ chức chủ động chia sẻ sau xác thực email.',icon:'building',permission:null},
  {id:'partner-full',title:'Danh bạ đối tác',description:'Hồ sơ đối tác theo tổ chức và quyền đại diện hiện hành.',icon:'building',permission:null},
  {id:'partner-manage',title:'Hồ sơ tổ chức của tôi',description:'Soạn, xem trước và chủ động công bố hồ sơ giới thiệu.',icon:'building',permission:null},
  {id:'partner-campaigns',title:'Mời công bố hồ sơ',description:'Chiến dịch mời tổ chức tự nguyện giới thiệu trong mạng lưới.',icon:'mail',permission:'organization:admin:review'},
  {id:'organization-review',title:'Xét duyệt tổ chức',description:'Kiểm tra hồ sơ, minh chứng và cấp quyền theo quyết định.',icon:'building',permission:'organization:admin:review'},
  {id:'organization-governance',title:'Duyệt hai Admin',description:'Xem căn cứ và xác nhận các quyết định nhạy cảm.',icon:'shield',permission:'organization:sensitive:confirm'},
  {id:'organization-lifecycle',title:'Vòng đời tổ chức',description:'Đại diện, đình chỉ, khôi phục và rà soát khẩn cấp.',icon:'building',permission:'organization:admin:review'},
  {id:'organization-operations',title:'Vận hành tổ chức',description:'Thiết lập kỳ, danh mục và thành viên theo mandate hiện hành.',icon:'building',permission:null},
  {id:'organization-nominations',title:'Đề nghị đại diện',description:'Chấp thuận tư cách đại diện được đề nghị.',icon:'user',permission:null},
  {id:'organization-invitations',title:'Lời mời thành viên',description:'Nhận hoặc từ chối lời mời tham gia tổ chức.',icon:'mail',permission:null},
  { id: 'matching-statistics', title: 'Thống kê Matching', description: 'Tra cứu số lượt đối chiếu hoàn tất trong nhật ký hệ thống.', icon: 'activity', permission: 'audit:global:read' },
  { id: 'school-preferences', title: 'Rà soát nguyện vọng', description: 'Ghi nhận rà soát ý định sinh viên trong phạm vi ủy nhiệm.', icon: 'graduation', permission: null },
  { id: 'sent-mentor-invitations', title: 'Lời mời Mentor đã gửi', description: 'Tra cứu, gửi lại và thu hồi lời mời do HR cấp.', icon: 'mail', permission: null },
  { id: 'assignment-management', title: 'Phân công thực tập', description: 'Xác nhận Coordinator, phân công HR, bàn giao Mentor và thu hồi quyền theo phạm vi.', icon: 'shield', permission: null },
  { id: 'evaluations', title: 'Đánh giá thực tập', description: 'Xem điểm và nhận xét theo từng tiêu chí.', icon: 'graduation', permission: null },
  { id: 'internship-operations', title: 'Quản lý thực tập', description: 'Tiến độ, phối hợp và tổng kết thực tập theo phạm vi.', icon: 'briefcase', permission: null },
  { id: 'internship-case', title: 'Hồ sơ thực tập', description: 'Hồ sơ trong phạm vi được phân công.', icon: 'briefcase', permission: null },
  { id: 'school-internship-cases', title: 'Theo dõi hồ sơ thực tập', description: 'Tra cứu trạng thái hồ sơ trong phạm vi nhà trường được ủy quyền.', icon: 'briefcase', permission: null },
  { id: 'school', title: 'Hợp tác doanh nghiệp', description: 'Không gian phối hợp thực tập dành cho nhà trường.', icon: 'building', permission: null },
  { id: 'onboarding', title: 'Hồ sơ đăng ký tổ chức', description: 'Đăng ký và theo dõi hồ sơ trường, doanh nghiệp.', icon: 'building', permission: null },
  { id: 'account', title: 'Tài khoản của tôi', description: 'Thông tin cá nhân, vai trò và bảo mật tài khoản.', icon: 'grid', permission: null },
  { id: 'mentor-invitations', title: 'Lời mời hướng dẫn', description: 'Xem và chấp thuận phân công hướng dẫn thực tập.', icon: 'mail', permission: null },
  { id: 'internship', title: 'Không gian thực tập', description: 'Theo dõi đợt và nhóm thực tập trong phạm vi HR/Mentor được phân công.', icon: 'briefcase', permission: null },
  { id: 'student-overview', title: 'Tổng quan', description: 'Lối vào nhanh tới hồ sơ và các bước tiếp theo của bạn.', icon: 'graduation', permission: 'student_profile:self:read', group: 'student' },
  { id: 'student-profile', title: 'Thông tin và kỹ năng', description: 'Thông tin cá nhân, kỹ năng và lịch có thể thực tập của bạn.', icon: 'user', permission: 'student_profile:self:read', group: 'student' },
  // S04 (SRS 14.1, /ho-so/nang-luc): dự án, chứng chỉ, CV và minh chứng.
  { id: 'student-capability', title: 'Năng lực', description: 'Dự án, chứng chỉ, CV và minh chứng trong hồ sơ của bạn.', icon: 'layers', permission: 'student_profile:self:read', group: 'student' },
  { id: 'student-opportunities', title: 'Cơ hội thực tập', description: 'Tìm cơ hội đã được nhà trường công bố và gửi nguyện vọng.', icon: 'briefcase', permission: 'student_profile:self:read', group: 'student' },
  // S06 (SRS 14.1): lời mời và nguyện vọng chung một màn, 2 tab.
  { id: 'student-invitations', title: 'Lời mời và nguyện vọng', description: 'Phản hồi lời mời, quyết định chia sẻ hồ sơ và theo dõi nguyện vọng đã gửi.', icon: 'mail', permission: 'student_profile:self:read', group: 'student' },
  // S07, S08 (SRS 14.1): giữ id 'student-tasks' cho S07 để không đổi điều hướng cũ.
  { id: 'student-internship', title: 'Thực tập của tôi', description: 'Đơn vị tiếp nhận, kỳ và trạng thái hồ sơ thực tập của chính bạn.', icon: 'briefcase', permission: 't3:workspace:read', group: 'student' },
  { id: 'student-tasks', title: 'Nhiệm vụ và sản phẩm', description: 'Vị trí thực tập, nhiệm vụ được giao, lịch hạn và bài nộp của bạn.', icon: 'calendar', permission: 'student_profile:self:read', group: 'student' },
  { id: 'student-reports', title: 'Báo cáo và đánh giá', description: 'Báo cáo tuần và kết quả đánh giá đã được nhà trường công bố.', icon: 'check-circle', permission: 'student_profile:self:read', group: 'student' },
  { id: 'demands', title: 'Nhu cầu thực tập', description: 'Quản lý bản nháp nhu cầu và tiêu chí tuyển thực tập của doanh nghiệp.', icon: 'briefcase', permission: 'cooperation:enterprise:create' },
  { id: 'admin-overview', title: 'Tổng quan quản trị', description: 'Theo dõi hoạt động và truy cập nhanh các chức năng quản trị.', icon: 'grid', permission: null },
  { id: 'users', title: 'Tài khoản và phân quyền', description: 'Quản lý thành viên và quyền truy cập trong hệ thống.', icon: 'users', permission: 'account:admin:status' },
  { id: 'delegations', title: 'Phân công quyền cán bộ', description: 'Cấp và thu hồi quyền trong từng trường và kỳ thực tập.', icon: 'shield', permission: null },
  { id: 'organizations', title: 'Tổ chức và lời mời', description: 'Kết nối các tổ chức và mời thành viên tham gia.', icon: 'building', permission: 'membership:admin:write' },
  { id: 'audit', title: 'Nhật ký hệ thống', description: 'Theo dõi và tra cứu các hoạt động quan trọng.', icon: 'activity', permission: 'audit:global:read' },
  // DEV08 cho phép quản trị viên toàn cục mở màn hình để kiểm thử; giao diện lập trình vẫn tự kiểm tra quyền ở máy chủ.
  { id: 'taxonomy', title: 'Danh mục kỹ năng', description: 'Quản lý cây kỹ năng chuẩn, tên gọi khác và tra cứu mã.', icon: 'layers', permission: 'taxonomy:skills:read' }
] as const;

export const utilityScreens = ['permission-management','network-connections','network-cases','network-notifications','partner-discovery','partner-full','partner-manage','organization-operations','organization-nominations','organization-invitations','onboarding', 'school-preferences', 'sent-mentor-invitations', 'account', 'mentor-invitations', 'internship', 'internship-operations', 'evaluations', 'school-internship-cases', 'demands', 'school', 'taxonomy', 'assignment-management'];
export type ScreenId = typeof definitions[number]['id'];
export type ScreenDefinition={id:ScreenId;title:string;description:string;icon:string;permission:string|null;group?:'student'};
export const screens:readonly ScreenDefinition[]=definitions;
export const isScreenId = (id:string):id is ScreenId => screens.some(screen=>screen.id===id);
