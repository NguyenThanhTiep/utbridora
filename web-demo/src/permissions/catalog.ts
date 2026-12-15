import type {PermissionGroup} from '../components/PermissionPicker';

const group = (id: string, label: string, entries: [string, string][], description?: string): PermissionGroup => ({id, label, description, options: entries.map(([code, name]) => ({code, label: name}))});
export const PARTNER_MANDATE_PERMISSION_GROUPS = [group('partner', 'Hồ sơ và kết nối đối tác', [
  ['partner:profile:manage', 'Quản lý và công bố hồ sơ đối tác'], ['partner:directory:read', 'Đọc danh bạ đầy đủ'], ['partner:connection:manage', 'Gửi và xử lý đề nghị kết nối'],
], 'Chỉ có hiệu lực khi mandate và quyền hiện hành còn hợp lệ; không tự công bố hay chia sẻ dữ liệu.')];
export const SCHOOL_MANDATE_PERMISSION_GROUPS = [
  group('school-people', 'Danh sách và phân công cán bộ', [['schoolRosterImport:manage', 'Nhập danh sách sinh viên'], ['school:delegation:manage', 'Phân công cán bộ theo kỳ'], ['t3:coordinator:confirm', 'Xác nhận điều phối doanh nghiệp'], ['student_profile:school:read', 'Đọc hồ sơ sinh viên trong phạm vi']], 'Đây là trần được giao tiếp. Cán bộ vẫn cần phân công theo kỳ; đọc hồ sơ cần chọn trường dữ liệu.'),
  group('school-cooperation', 'Xác minh và hợp tác', [['enterprise_verification:school:review', 'Xét duyệt doanh nghiệp tại trường'], ['cooperation:school:review', 'Xét duyệt hợp tác'], ['t5:proposal:manage', 'Xử lý đề xuất sinh viên'], ['opportunity:school:publish', 'Công bố cơ hội thực tập'], ['student:preference:school:review', 'Xét nguyện vọng sinh viên']]),
  group('school-matching', 'Ghép nối và tiếp nhận', [['matching:run:execute', 'Chạy ghép nối'], ['matching:school:detail_read', 'Đọc chi tiết ghép nối'], ['matching:school:nominate', 'Đề cử sinh viên'], ['student:eligibility:school:approve', 'Duyệt điều kiện tham gia'], ['student_profile:share:school:manage', 'Quản lý chia sẻ hồ sơ sinh viên'], ['placement:school:write', 'Quản lý vị trí thực tập']]),
  group('school-completion', 'Theo dõi, kết quả và đóng hồ sơ', [['t3:workspace:read', 'Xem không gian thực tập'], ['t3:grades:publish', 'Công bố điểm'], ['t3:result_policy:manage', 'Quản lý chính sách kết quả'], ['t3:coordination:manage', 'Xử lý điều phối thực tập'], ['t3:enterprise_quality:school:write', 'Đánh giá chất lượng doanh nghiệp'], ['t3:cases:close', 'Đóng hồ sơ thực tập']], 'Phải đáp ứng điều kiện nghiệp vụ của hồ sơ; cấp quyền không tự hoàn tất hay công bố điểm.'),
  group('school-advisory', 'Tư vấn ghép nối', [['matching:school:advisory_read', 'Đọc tư vấn ghép nối'], ['matching:school:advisory_manage', 'Quản lý tư vấn ghép nối']]),
  group('school-project', 'Rà soát dự án Freelance', [['PROJECT_REVIEW', 'Xét duyệt dự án Freelance'], ['PROJECT_CANCELLATION_RESOLVE', 'Giải quyết yêu cầu hủy dự án']], 'Người xét duyệt phải độc lập, đúng trường/kỳ và không có xung đột lợi ích.'),
];
export const ENTERPRISE_MANDATE_PERMISSION_GROUPS = [
  group('screening-manage', 'Quản lý tuyển chọn', [['SCREENING_MANAGE', 'Quản lý kế hoạch tuyển chọn'], ['SCREENING_TEMPLATE_MANAGE', 'Quản lý mẫu bài test'], ['SCREENING_DELEGATE', 'Phân công người thực hiện tuyển chọn']], 'Không tự cấp cho HR hoặc Mentor. Phân công tiếp theo từng kế hoạch, thời hạn và năng lực được phép.'),
  group('screening-execute', 'Phỏng vấn và chấm kết quả', [['SCREENING_INTERVIEW', 'Cho phép phân công phỏng vấn'], ['SCREENING_ASSESS', 'Cho phép phân công chấm bài và kết quả']], 'Quyền gốc này giới hạn các nhiệm vụ được phân công; quyền thực hiện vẫn kiểm tra phân công hiện hành.'),
  group('enterprise-project', 'Quản lý dự án Freelance', [['FREELANCE_PROJECT_MANAGE', 'Quản lý dự án Freelance'], ['FREELANCE_PROJECT_DELEGATE', 'Phân công quản lý dự án Freelance']], 'Áp dụng trên quan hệ hợp tác và dự án hợp lệ, không mở toàn bộ dự án của doanh nghiệp khác.'),
];
const all = [...PARTNER_MANDATE_PERMISSION_GROUPS, ...SCHOOL_MANDATE_PERMISSION_GROUPS, ...ENTERPRISE_MANDATE_PERMISSION_GROUPS].flatMap(item => item.options);
export const labelForPermission = (code: string) => all.find(item => item.code === code)?.label || code;
