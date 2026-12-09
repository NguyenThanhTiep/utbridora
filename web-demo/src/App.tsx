import {OrganizationOnboarding,OrganizationRegistration} from './modules/onboarding/OrganizationOnboarding';
import {PartnerNetworkWorkspace} from './modules/partners/PartnerNetworkWorkspace';
import {PartnerWorkspace} from './modules/partners/PartnerWorkspace';
import {OrganizationReviewWorkspace,OrganizationOperationWorkspace,OrganizationConsents,OrganizationGovernanceWorkspace,OrganizationMemberAcceptance,OrganizationLifecycleWorkspace} from './modules/onboarding/OrganizationOperations';
import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { api, send, login, logout, whoAmI, ApiError, type Me, type Grant } from './api';
import { Brand, EmptyState, Field, Icon, Notice, useAction } from './components';
import { AccountOverview, PasswordChangeDialog } from './account/AccountOverview';
import { MatchingStatistics } from './modules/matching/MatchingStatistics';
import { AdminOverview, UserManagement, OrganizationManagement, AuditViewer } from './management';
import { CommunityReviewModeration } from './modules/partners/CommunityReviewModeration';
import { PublicArticlesAdmin } from './modules/partners/PublicArticlesAdmin';
import { useAdminSpotlight } from './adminEffects';
import { RotatingHeadline } from './auth/RotatingHeadline';
import { ConstellationMesh } from './auth/ConstellationMesh';
import { InternshipWorkspace } from './modules/internship/pages/InternshipWorkspace';
import type { HrSection } from './modules/internship/pages/InternshipWorkspace';
import { CaseEntry } from './modules/internship/pages/CaseEntry';
import { EvaluationsPage } from './modules/internship/pages/EvaluationsPage';
import { SchoolCaseLookup } from './modules/internship/pages/SchoolCaseLookup';
import { OperationsPage } from './modules/internship/pages/OperationsPage';
import { SchoolPreferenceReview } from './modules/internship/management/SchoolPreferenceReview';
import { SentMentorInvitations } from './modules/internship/management/SentMentorInvitations';
import { AssignmentManagementPage } from './modules/internship/management/AssignmentManagementPage';
import { canDiscoverWorkspace } from './modules/internship/access';

import { studentGrants } from './modules/student/access';
import { StudentOverviewPage } from './modules/student/pages/StudentOverviewPage';
import { MyProfilePage } from './modules/student/pages/MyProfilePage';
import { InvitationsPreferencesPage, type StudentResponseTab } from './modules/student/pages/InvitationsPreferencesPage';
import { OpportunitiesPage } from './modules/student/pages/OpportunitiesPage';
import { InternshipTasksPage } from './modules/student/pages/InternshipTasksPage';
import { CapabilityPage } from './modules/student/pages/CapabilityPage';
import { ReportsResultsPage } from './modules/student/pages/ReportsResultsPage';
import { StudentNavigation } from './modules/student/StudentNavigation';
import { MentorInvitations } from './modules/internship/pages/MentorInvitations';
import './modules/workflows.css';
// DEV08 đã nối màn hình danh mục kỹ năng vào khung ứng dụng hiện có để người kiểm thử mở được giao diện US-T4-06.
import { SkillTaxonomy } from './modules/taxonomy';
import { DemandWorkspace, SchoolWorkspace, PortalNavigation, portalPageTitle, canAuthorDemands, canLeaveDemand, type PortalPage } from './modules/cooperation';
import { PortalAuxiliaryChrome } from './modules/cooperation/portal/PortalAuxiliaryChrome';
import { SchoolDelegations } from './modules/delegations/SchoolDelegations';
import { RoleAccountMenu } from './RoleAccountMenu';
import { useSurfaceSpotlight } from './ui/useSurfaceSpotlight';
import { useSidebarNav } from './ui/useSidebarNav';
import { internshipSpotlightTargets, studentSpotlightTargets, workspaceFrames } from './ui/workspaceSurfaces';
import './auth/AuthEffects.css';
import { BrowserRouting, useBrowserRouting } from './routing/BrowserRouting';
import { view, routeHref, type ViewRoute } from './routing/routes';

const screens = [
  {id:'network-connections',title:'Đề nghị kết nối',description:'Trao đổi hai chiều theo quyền đại diện hiện hành.',icon:'building',permission:null},
  {id:'network-cases',title:'Yêu cầu xem xét',description:'Theo dõi nội dung riêng của vụ việc có liên quan.',icon:'shield',permission:null},
  {id:'network-notifications',title:'Thông báo mạng lưới',description:'Cập nhật và công việc theo quyền hiện hành.',icon:'mail',permission:null},
  {id:'network-case-admin',title:'Xử lý vụ việc',description:'Tiếp nhận, phản hồi và phân xử độc lập.',icon:'shield',permission:'organization:concern:review'},
  {id:'partner-discovery',title:'Khám phá đối tác',description:'Tìm hiểu tổ chức chủ động chia sẻ sau xác thực email.',icon:'building',permission:null},
  {id:'partner-full',title:'Danh bạ đối tác',description:'Hồ sơ đối tác theo tổ chức và quyền đại diện hiện hành.',icon:'building',permission:null},
  {id:'partner-manage',title:'Hồ sơ tổ chức của tôi',description:'Soạn, xem trước và chủ động công bố hồ sơ giới thiệu.',icon:'building',permission:null},
  {id:'partner-campaigns',title:'Mời công bố hồ sơ',description:'Chiến dịch mời tổ chức tự nguyện giới thiệu trong mạng lưới.',icon:'mail',permission:'organization:admin:review'},
  {id:'community-reviews-admin',title:'Đánh giá cộng đồng',description:'Duyệt nội dung xuất hiện trên trang Mạng lưới đối tác.',icon:'shield',permission:'organization:admin:review'},
  {id:'public-articles-admin',title:'Tin tức & hoạt động',description:'Soạn thảo, tải ảnh bìa và xuất bản bài viết trên trang Góc kết nối.',icon:'activity',permission:'organization:admin:review'},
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
  { id: 'evaluations', title: 'Đánh giá thực tập', description: 'Chấm rubric, công bố và xem kết quả theo quyền được phân công.', icon: 'graduation', permission: null },
  { id: 'internship-operations', title: 'Quản lý thực tập', description: 'Tiến độ, phối hợp và tổng kết thực tập theo phạm vi.', icon: 'briefcase', permission: null },
  { id: 'internship-case', title: 'Hồ sơ thực tập', description: 'Hồ sơ trong phạm vi được phân công.', icon: 'briefcase', permission: null },
  { id: 'school-internship-cases', title: 'Theo dõi hồ sơ thực tập', description: 'Tra cứu trạng thái hồ sơ trong phạm vi nhà trường được ủy quyền.', icon: 'briefcase', permission: null },
  { id: 'school', title: 'Hợp tác doanh nghiệp', description: 'Không gian phối hợp thực tập dành cho nhà trường.', icon: 'building', permission: null },
  { id: 'onboarding', title: 'Hồ sơ đăng ký tổ chức', description: 'Đăng ký và theo dõi hồ sơ trường, doanh nghiệp.', icon: 'building', permission: null },
  { id: 'account', title: 'Tài khoản của tôi', description: 'Thông tin cá nhân, vai trò và bảo mật tài khoản.', icon: 'grid', permission: null },
  { id: 'mentor-invitations', title: 'Lời mời hướng dẫn', description: 'Xem và chấp thuận phân công hướng dẫn thực tập.', icon: 'mail', permission: null },
  { id: 'internship', title: 'Không gian thực tập', description: 'Theo dõi đợt và nhóm thực tập trong phạm vi HR/Mentor được phân công.', icon: 'briefcase', permission: null },
  { id: 'student-overview', title: 'Tổng quan', description: 'Lối vào nhanh tới hồ sơ và các bước tiếp theo của bạn.', icon: 'graduation', permission: 'student_profile:self:read', group: 'student' },
  { id: 'student-profile', title: 'Thông tin chung', description: 'Thông tin cơ bản trong hồ sơ sinh viên của bạn.', icon: 'user', permission: 'student_profile:self:read', group: 'student' },
  // S04 (SRS 14.1, /ho-so/nang-luc): dự án, chứng chỉ, CV và minh chứng.
  { id: 'student-capability', title: 'Năng lực', description: 'Dự án, chứng chỉ, CV và minh chứng trong hồ sơ của bạn.', icon: 'layers', permission: 'student_profile:self:read', group: 'student' },
  { id: 'student-opportunities', title: 'Cơ hội thực tập', description: 'Tìm cơ hội đã được nhà trường công bố và gửi nguyện vọng.', icon: 'briefcase', permission: 'student_profile:self:read', group: 'student' },
  // S06 (SRS 14.1): lời mời và nguyện vọng chung một màn, 2 tab.
  { id: 'student-invitations', title: 'Lời mời và nguyện vọng', description: 'Phản hồi lời mời, quyết định chia sẻ hồ sơ và theo dõi nguyện vọng đã gửi.', icon: 'mail', permission: 'student_profile:self:read', group: 'student' },
  // S07, S08 (SRS 14.1): giữ id 'student-tasks' cho S07 để không đổi điều hướng cũ.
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
];
const internshipSections: { id: HrSection; label: string; icon: string }[] = [
  { id: 'overview', label: 'Tổng quan HR', icon: 'grid' },
  { id: 'cohorts', label: 'Đợt thực tập', icon: 'calendar' },
  { id: 'groups', label: 'Nhóm thực tập', icon: 'users' },
  { id: 'mentors', label: 'Người hướng dẫn', icon: 'user' }
];
const utilityScreens = ['network-connections','network-cases','network-notifications','partner-discovery','partner-full','partner-manage','organization-operations','organization-nominations','organization-invitations','onboarding', 'school-preferences', 'sent-mentor-invitations', 'account', 'mentor-invitations', 'internship', 'internship-operations', 'evaluations', 'school-internship-cases', 'demands', 'school', 'taxonomy', 'assignment-management'];
function initials(name: string) {
  const words = name.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
  return (words.length > 1 ? words[0].charAt(0) + words[words.length - 1].charAt(0) : words[0]?.slice(0, 2) || 'UB').toUpperCase();
}

function isMixedRestricted(grants: Grant[]): boolean {
  return grants.some(grant =>
    (grant.role === 'ADMIN' && grant.organizationId === null)
    || (grant.role === 'STUDENT' && !!grant.organizationId));
}

function defaultPortalSide(grants: Grant[]): 'enterprise' | 'school' | null {
  if (isMixedRestricted(grants)) return null;
  const enterprise = grants.some(canAuthorDemands);
  const school = grants.some(grant => grant.role === 'SCHOOL_STAFF' && !!grant.organizationId);
  return enterprise === school ? null : enterprise ? 'enterprise' : 'school';
}

function isInternshipShell(grants: Grant[]): boolean {
  if (defaultPortalSide(grants) || isMixedRestricted(grants)) return false;
  return grants.some(grant => grant.role === 'ENTERPRISE' && !!grant.organizationId);
}

function defaultDestination(user:Me, grants:Grant[]):ViewRoute {
  const side=defaultPortalSide(grants);
  return side ? view(side==='school'?'school':'demands',{portalPage:'overview'})
    : isInternshipShell(grants) && canDiscoverWorkspace(user) ? view('internship',{section:'overview'})
    : studentGrants(grants).length ? view('student-overview') : view(grants.length?'account':'partner-discovery');
}
export default function App() { return <BrowserRouting><AppShell /></BrowserRouting>; }
function AppShell() {
  const router=useBrowserRouting()!,route=router.route;
  const destination=route.kind==='workspace'?route:view('account');
  const screen=route.kind==='not-found'?'not-found':destination.screen;
  const portalPage=destination.portalPage || 'overview';
  const caseId=destination.caseId || '';
  const studentTab=destination.studentTab || 'invitations';
  const internshipSection=destination.section || 'overview';
  const authScreen=route.kind==='auth'?route.auth:'login';
  const requestedDestination=useRef<ViewRoute|null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [initializing, setInitializing] = useState(true);
  const [token, setToken] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') || '');
  const [memberInvitationVersion] = useState(()=>Number(new URLSearchParams(location.hash.slice(1)).get('version')||'1'));
  const mailAction=route.kind==='auth' && ['reset','activate'].includes(route.auth) && !!token;
  const [sessionMessage, setSessionMessage] = useState('');
  const [context, setContext] = useState('0');
  const [organizationForm, setOrganizationForm] = useState<'invite' | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [railTip, setRailTip] = useState<{ label: string; top: number } | null>(null);
  const [portalUnreadCount, setPortalUnreadCount] = useState(0);
  const [portalOrganization, setPortalOrganization] = useState<{ viewer: string; org: string }>();
  const [justSignedIn, setJustSignedIn] = useState(false);
  const [justSignedOut, setJustSignedOut] = useState(false);
  const [internshipTopbar, setInternshipTopbar] = useState<HTMLDivElement | null>(null);
  const [internshipScrolled, setInternshipScrolled] = useState(false);
  const [internshipMenuOpen, setInternshipMenuOpen] = useState(false);
  const [internshipKind, setInternshipKind] = useState<'HR' | 'MENTOR' | null>(null);
  const generation = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const navTrack = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenu = useRef<HTMLDivElement>(null);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const passwordOpener = useRef<HTMLElement | null>(null);
  const action = useAction();
  const permissions = new Set(grants.filter(grant => grant.role === 'ADMIN' && grant.organizationId === null).flatMap(grant => grant.permissions));
  const isAdmin = grants.some(grant => grant.role === 'ADMIN' && grant.organizationId === null);
  const schools = studentGrants(grants);
  const enterpriseInternship = !!me && canDiscoverWorkspace(me);
  const schoolGradeAccess = grants.some(g => g.role === 'SCHOOL_STAFF' && !!g.organizationId
    && (g.permissions.includes('t3:grades:publish') || g.permissions.includes('t3:result_policy:manage')));
  const schoolCaseAccess = grants.some(g => g.role === 'SCHOOL_STAFF' && !!g.organizationId && g.permissions.includes('t3:workspace:read'));
  const nestedEvaluations = enterpriseInternship || schoolGradeAccess;
  const menus = screens.filter(item => item.id === 'organization-lifecycle' ? !!destination.orgId && isAdmin : item.id === 'admin-overview' ? isAdmin : item.id === 'internship-case' ? !!caseId
    : item.id === 'community-reviews-admin' ? isAdmin && permissions.has('organization:admin:review')
    : item.id === 'public-articles-admin' ? isAdmin && permissions.has('organization:admin:review')
    : item.id === 'school-preferences' ? grants.some(g => g.role === 'SCHOOL_STAFF' && !!g.organizationId && g.permissions.includes('student:preference:school:review'))
    : item.id === 'sent-mentor-invitations' ? grants.some(g => g.role === 'ENTERPRISE' && !!g.organizationId && g.permissions.includes('t3:mentor:invite'))
    : item.id === 'assignment-management' ? grants.some(g => !!g.organizationId && (g.role === 'SCHOOL_STAFF' && g.permissions.includes('t3:coordinator:confirm') || g.role === 'ENTERPRISE' && (g.permissions.includes('t3:hr:manage') || g.permissions.includes('t3:mentors:manage'))))
    : item.id === 'school-internship-cases' ? schoolCaseAccess
    : item.id === 'internship' ? enterpriseInternship
    : item.id === 'internship-operations' ? grants.some(grant => ['SCHOOL_STAFF','ENTERPRISE'].includes(grant.role) && !!grant.organizationId && grant.permissions.includes('t3:workspace:read'))
    : item.id === 'evaluations' ? grants.some(grant => ['SCHOOL_STAFF','ENTERPRISE','STUDENT'].includes(grant.role) && !!grant.organizationId)
    : item.id === 'school' ? grants.some(grant => grant.role === 'SCHOOL_STAFF' && !!grant.organizationId)
    : item.id === 'demands' ? grants.some(canAuthorDemands)
    : item.id === 'delegations' ? permissions.has('membership:admin:write') || grants.some(g => g.role === 'SCHOOL_STAFF' && g.permissions.includes('school:delegation:manage'))
    : item.permission === null || (item.id === 'taxonomy' ? grants.some(grant => grant.permissions.includes('taxonomy:skills:read')) : (item.group === 'student' ? schools.length > 0 : permissions.has(item.permission))));
  const current = screens.find(item => item.id === screen) || {id:'not-found',title:'Không tìm thấy trang',description:'Đường dẫn không tương ứng với một màn hình của hệ thống.',group:undefined};
  const rolePortalSide = defaultPortalSide(grants);
  const retiredNetworkScreen = screen === 'network-notifications' && rolePortalSide;
  const internshipShell = isInternshipShell(grants);
  const t5Shell = !!rolePortalSide || internshipShell || screen === 'demands' || screen === 'school';
  const enterprisePerms = new Set(
    grants.filter(grant => grant.role === 'ENTERPRISE' && !!grant.organizationId).flatMap(grant => grant.permissions),
  );
  const canHr = enterprisePerms.has('t3:mentor:invite') || enterprisePerms.has('t3:grade_visibility:manage');
  const canMentor = enterprisePerms.has('internship:enterprise:evaluate')
    || enterprisePerms.has('t3:task:create') || enterprisePerms.has('t3:report:review');
  const hrMentorBadge = canHr && !canMentor ? 'HR' : canMentor && !canHr ? 'MT' : 'DN';
  const hrMentorLabel = canHr && !canMentor ? 'Tài khoản HR' : canMentor && !canHr ? 'Tài khoản Mentor' : 'HR và Mentor';
  const hrMentorKicker = canHr && !canMentor ? 'QUẢN LÝ NHÂN SỰ (HR)'
    : canMentor && !canHr ? 'NGƯỜI HƯỚNG DẪN (MENTOR)' : 'ĐIỀU PHỐI THỰC TẬP';
  const portalScreen = screen === 'demands' || screen === 'school';
  const nativeInternship = ['school-preferences', 'sent-mentor-invitations', 'internship', 'internship-case', 'school-internship-cases', 'internship-operations', 'evaluations', 'mentor-invitations', 'assignment-management'].includes(screen);
  const portalSide = screen === 'demands' ? 'enterprise' : screen === 'school' ? 'school' : rolePortalSide;
  const auxiliaryPortal = !portalScreen && screen !== 'internship' ? portalSide : null;
  const portalOrganizations = portalSide ? [...new Set(grants
    .filter(grant => portalSide === 'school' ? grant.role === 'SCHOOL_STAFF' && grant.organizationId : canAuthorDemands(grant))
    .map(grant => grant.organizationId!))] : [];
  const auxiliaryOrganizations = auxiliaryPortal ? portalOrganizations : [];
  const requestedPortalOrganization = portalOrganizations.find(org => org === destination.orgId);
  const lastPortalOrganization = portalOrganization?.viewer === me?.userId
    ? portalOrganizations.find(org => org === portalOrganization?.org) : undefined;
  const auxiliaryOrg = auxiliaryPortal
    ? destination.orgId ? requestedPortalOrganization : lastPortalOrganization ?? auxiliaryOrganizations[0]
    : undefined;
  useEffect(() => {
    if (me?.userId && requestedPortalOrganization) {
      setPortalOrganization({ viewer: me.userId, org: requestedPortalOrganization });
    }
  }, [me?.userId, requestedPortalOrganization]);
  const adminShell = isAdmin && !portalSide;
  const studentShell = !adminShell && !t5Shell && menus.some(item => item.group === 'student');
  const partnerShell = !adminShell && !studentShell && !t5Shell;
  const internshipMotion = nativeInternship && !studentShell && !adminShell;
  const workspaceReady=!!me && !initializing && (route.kind==='workspace' || route.kind==='not-found');
  const adminSurface = useAdminSpotlight(adminShell && workspaceReady);
  const workspaceSurface = useSurfaceSpotlight<HTMLElement>(
    workspaceReady && ((t5Shell && !portalScreen && !adminShell && !nativeInternship) || studentShell || partnerShell || internshipMotion),
    studentShell ? studentSpotlightTargets : internshipMotion ? internshipSpotlightTargets : workspaceFrames + ', .t3-report-row-btn, .partner-card',
    'portal',
  );
  const portalEntry = portalSide === 'enterprise' ? 'demands' : 'school';
  const visibleInternshipSections: typeof internshipSections = !enterpriseInternship ? [] : internshipKind === 'MENTOR'
    ? [{ id: 'overview', label: 'Nhóm được giao', icon: 'users' }]
    : internshipKind === 'HR' ? [...internshipSections, { id: 'cases', label: 'Theo dõi hồ sơ thực tập', icon: 'briefcase' }]
    : internshipSections;
  const internshipActive = screen === 'internship' || screen === 'school-internship-cases' || screen === 'evaluations' && nestedEvaluations;
  useEffect(() => {
    if (internshipActive) setInternshipMenuOpen(true);
  }, [internshipActive, screen, internshipSection]);
  const screenTitle = portalSide && portalScreen ? portalPageTitle(portalSide, portalPage)
    : screen === 'internship' ? visibleInternshipSections.find(item => item.id === internshipSection)?.label || current.title : current.title;
  const pageKicker = screen === 'account' || screen === 'mentor-invitations' ? 'KHÔNG GIAN CÁ NHÂN'
    : current.group === 'student' ? 'KHÔNG GIAN SINH VIÊN' : 'QUẢN LÝ THỰC TẬP';

  const { onNavKeyDown } = useSidebarNav(navTrack, {
    isRail: sidebarCollapsed,
    revealKey: [me?.userId || '', workspaceReady, screen, portalPage, internshipSection, internshipMenuOpen, mobileOpen, menus.length, portalSide || ''].join('|'),
    syncKey: [
      me?.userId || '',
      workspaceReady,
      screen,
      portalPage,
      internshipSection,
      internshipMenuOpen,
      menus.length,
      portalSide || '',
      sidebarCollapsed,
      portalUnreadCount,
    ].join('|'),
  });

  useEffect(() => {
    if (!sidebarCollapsed) setRailTip(null);
  }, [sidebarCollapsed]);

  const updateRailTipFromTarget = (target: EventTarget | null) => {
    if (!sidebarCollapsed || !sidebar.current || !window.matchMedia('(min-width: 901px)').matches) {
      if (railTip) setRailTip(null);
      return;
    }
    const button = (target as HTMLElement | null)?.closest<HTMLButtonElement>('button.nav');
    if (!button || !sidebar.current.contains(button)) {
      if (railTip) setRailTip(null);
      return;
    }
    const label = button.getAttribute('title') || button.textContent?.trim() || '';
    if (!label) {
      if (railTip) setRailTip(null);
      return;
    }
    const btnRect = button.getBoundingClientRect();
    const asideRect = sidebar.current.getBoundingClientRect();
    const top = Math.round(btnRect.top - asideRect.top + btnRect.height / 2);
    setRailTip(prev => (prev && prev.label === label && prev.top === top ? prev : { label, top }));
  };

  const handleSidebarPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const aside = sidebar.current;
    if (!aside) return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const rect = aside.getBoundingClientRect();
      aside.style.setProperty('--u417-mx', `${Math.round(event.clientX - rect.left)}px`);
      aside.style.setProperty('--u417-my', `${Math.round(event.clientY - rect.top)}px`);
      aside.setAttribute('data-u417-glow', 'true');
    }
    updateRailTipFromTarget(event.target);
  };

  const handleSidebarPointerLeave = () => {
    sidebar.current?.removeAttribute('data-u417-glow');
    setRailTip(null);
  };

  const handleSidebarFocus = (event: FocusEvent<HTMLElement>) => {
    updateRailTipFromTarget(event.target);
  };

  const handleSidebarBlur = (event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget as Node | null;
    if (!next || !sidebar.current?.contains(next)) setRailTip(null);
  };

  useEffect(() => {
    if (!portalSide) setPortalUnreadCount(0);
  }, [portalSide, me?.userId]);

  useEffect(() => {
    const onUnread = (event: Event) => {
      const next = Number((event as CustomEvent<number>).detail);
      setPortalUnreadCount(Number.isFinite(next) && next > 0 ? next : 0);
    };
    window.addEventListener('bridora:portal-unread', onUnread);
    return () => window.removeEventListener('bridora:portal-unread', onUnread);
  }, []);

  useEffect(() => {
    const authTitles: Record<string, string> = { login: 'Đăng nhập', forgot: 'Quên mật khẩu', reset: 'Đặt lại mật khẩu', activate: 'Kích hoạt tài khoản' };
    document.title = (me ? screenTitle : authTitles[authScreen] || 'Không gian kết nối') + ' | UTBridora';
  }, [me?.userId, screenTitle, authScreen]);

  useEffect(() => {
    let active = true;
    const currentGeneration = ++generation.current;
    void (async () => {
      try {
        const user = await whoAmI();
        const effective = await api<Grant[]>('/auth/me/permissions');
        if (active && generation.current === currentGeneration) {
          setMe(user); setGrants(effective);

        }
      } catch (error) {
        if (active && !(error instanceof ApiError && error.status === 401)) action.setMessage('Không thể tải phiên. Vui lòng thử đăng nhập lại.');
      } finally { if (active) setInitializing(false); }
    })();
    const expired = () => {
      generation.current += 1;
      setJustSignedIn(false); setJustSignedOut(false); setPasswordDialogOpen(false); setMe(null); setGrants([]); setMobileOpen(false);
      setSidebarCollapsed(false); setPortalUnreadCount(0);
      setInternshipKind(null); setInternshipMenuOpen(false);
      setSessionMessage('Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.');
    };
    const onNavigate = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      if (target && router.go(view(target))) setMobileOpen(false);
    };
    window.addEventListener('session-expired', expired);
    window.addEventListener('bridora:navigate', onNavigate);
    return () => { active = false; window.removeEventListener('session-expired', expired); window.removeEventListener('bridora:navigate', onNavigate); };
  }, []);

  useEffect(() => {
    if (!me) return;
    let checking = false;
    const verifySession = () => {
      if (document.hidden || checking) return;
      checking = true;
      void whoAmI().catch(error => {
        if (error instanceof ApiError && error.status === 401) window.dispatchEvent(new Event('session-expired'));
      }).finally(() => { checking = false; });
    };
    document.addEventListener('visibilitychange', verifySession);
    return () => document.removeEventListener('visibilitychange', verifySession);
  }, [me?.userId]);

  useEffect(()=>{
    if(!me && route.kind==='workspace')requestedDestination.current=route;
    if(initializing)return;
    if(me && route.kind==='auth' && route.communityReview) {
      window.location.replace('/mang-luoi-doi-tac?viet-danh-gia=1#danh-gia');
      return;
    }
    if(route.kind==='home' || me && route.kind==='auth' && !mailAction)
      router.go(me?defaultDestination(me,grants):{kind:'auth',auth:'login'},{replace:true,guard:false});
  },[initializing,me,grants,route,mailAction,router.go]);
  useEffect(() => {
    if (!initializing && me && retiredNetworkScreen) {
      router.go(view(retiredNetworkScreen === 'school' ? 'school' : 'demands', {
        portalPage: 'notifications', notificationTab: 'network',
      }), { replace: true });
    }
  }, [initializing, me, retiredNetworkScreen, router.go]);
  useEffect(()=>{
    if(screen==='internship' && internshipKind==='MENTOR' && internshipSection!=='overview')
      router.go(view('internship',{section:'overview'}),{replace:true,guard:false});
  },[screen,internshipKind,internshipSection,router.go]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [screen, portalPage, internshipSection, caseId, destination.detailId, me?.userId]);
  useEffect(()=>{setMobileOpen(false);setAccountOpen(false);},[route]);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 901px)');
    const changed = () => { if (media.matches) setMobileOpen(false); };
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, []);
  useEffect(() => {
    if (screen !== 'internship') return;
    const update = () => setInternshipScrolled(previous => window.scrollY > 120 ? true : window.scrollY < 16 ? false : previous);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [screen]);
  useEffect(() => {
    if (!mobileOpen) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const controls = () => Array.from(sidebar.current?.querySelectorAll<HTMLButtonElement | HTMLAnchorElement>('button:not(:disabled), a[href]') || [])
      .filter(node => node.tabIndex >= 0 && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden');
    controls()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setMobileOpen(false); }
      if (event.key !== 'Tab') return;
      const nodes = controls(), first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('keydown', keydown);
      menuButton.current?.focus({ preventScroll: true });
    };
  }, [mobileOpen]);
  useEffect(() => setAccountOpen(false), [screen, me?.userId]);
  useEffect(() => {
    if (!accountOpen) return;
    const pointer = (event: MouseEvent) => { if (!accountMenu.current?.contains(event.target as Node)) setAccountOpen(false); };
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setAccountOpen(false); accountMenu.current?.querySelector<HTMLButtonElement>('.profile-shortcut')?.focus();
    };
    document.addEventListener('mousedown', pointer); document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('mousedown', pointer); document.removeEventListener('keydown', keydown); };
  }, [accountOpen]);

  const navigate = (next:string) => {
    if(router.go(next===screen?destination:view(next,next==='demands'?{portalPage:'demands'}:{}))){
      if(next!=='organizations')setOrganizationForm(null);setMobileOpen(false);
    }
  };
  const navigatePortal = (next:PortalPage) => {
    if(router.go(view(portalEntry,{portalPage:next,...(destination.screen===portalEntry?{orgId:destination.orgId,schoolId:destination.schoolId,termId:destination.termId,cooperationId:['proposals','placements'].includes(next)?destination.cooperationId:undefined}:{})})))setMobileOpen(false);
  };
  const navigateInternship=(next:HrSection)=>{
    if(router.go(view('internship',{section:next}))){setInternshipMenuOpen(true);setMobileOpen(false);}
  };
  const openAuxiliaryNotifications = () => {
    if (router.go(view(portalEntry, { portalPage: 'notifications', orgId: auxiliaryOrg,
      termId: auxiliaryOrg && auxiliaryPortal === 'school' ? destination.termId : undefined }))) setMobileOpen(false);
  };
  const setStudentTab=(tab:StudentResponseTab)=>{router.go(view('student-invitations',{studentTab:tab}));};
  useEffect(() => {
    if (!justSignedIn) return;
    const timer = setTimeout(() => setJustSignedIn(false), 2600);
    return () => clearTimeout(timer);
  }, [justSignedIn]);
  useEffect(() => {
    if (!justSignedOut) return;
    const timer = setTimeout(() => setJustSignedOut(false), 2600);
    return () => clearTimeout(timer);
  }, [justSignedOut]);
  const openPasswordDialog = () => {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    passwordOpener.current = active?.closest('.role-menu-wrapper, .account-menu-wrap')
      ?.querySelector<HTMLElement>('.workspace-account-trigger, .role-menu-trigger, .profile-shortcut') || active;
    setAccountOpen(false);
    setPasswordDialogOpen(true);
  };
  const closePasswordDialog = () => {
    setPasswordDialogOpen(false);
    const opener = passwordOpener.current;
    passwordOpener.current = null;
    requestAnimationFrame(() => opener?.focus({ preventScroll: true }));
  };
  const passwordChanged = () => {
    generation.current += 1;
    setJustSignedIn(false);
    setJustSignedOut(false);
    setPasswordDialogOpen(false);
    setMe(null);
    setGrants([]);
    setSessionMessage('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
  };
  const accountPortal = adminShell ? { label: 'Quản trị hệ thống', icon: 'shield' }
    : portalSide === 'school' ? { label: 'Cổng Nhà trường', icon: 'university' }
    : portalSide === 'enterprise' ? { label: 'Cổng Doanh nghiệp', icon: 'briefcase' }
    : internshipShell ? { label: 'Không gian HR và Mentor', icon: 'briefcase' }
    : studentShell ? { label: 'Cổng Sinh viên', icon: 'graduation' }
    : { label: 'Tài khoản UTBridora', icon: 'user' };
  const signOut = async () => {
    if (!canLeaveDemand()) return;
    await logout(); generation.current += 1;
    setJustSignedIn(false); setJustSignedOut(true); setPasswordDialogOpen(false); setMe(null); setGrants([]); setContext('0'); setMobileOpen(false); setSidebarCollapsed(false); setPortalUnreadCount(0); requestedDestination.current=null;setToken('');
    setInternshipKind(null); setInternshipMenuOpen(false);
    setSessionMessage(''); router.go({kind:'auth',auth:'login'},{replace:true,guard:false});
  };
  useEffect(() => {
    const onLogout = () => { void action.run(signOut); };
    window.addEventListener('bridora:logout', onLogout);
    return () => window.removeEventListener('bridora:logout', onLogout);
  });
  const signedIn = async (user: Me) => {
    if (route.kind === 'auth' && route.communityReview) {
      window.location.replace('/mang-luoi-doi-tac?viet-danh-gia=1#danh-gia');
      return;
    }
    const effective = await api<Grant[]>('/auth/me/permissions');
    const defaultTarget = defaultDestination(user, effective);
    const hasRoleOverview = Boolean(
      defaultPortalSide(effective)
      || (isInternshipShell(effective) && canDiscoverWorkspace(user))
      || studentGrants(effective).length
    );
    const hasEffectiveMandate = hasRoleOverview
      ? false
      : await api<{content:{effective:boolean;kind:string}[]}>('/organization-mandates?size=100')
          .then(res => res.content.some(m => m.effective))
          .catch(() => false);
    generation.current += 1;
    setJustSignedOut(false); setJustSignedIn(true);
    setGrants(effective); setMe(user);
    setInternshipKind(null);
    router.go(
      route.kind === 'workspace'
        ? route
        : requestedDestination.current || (hasEffectiveMandate ? view('organization-operations') : defaultTarget),
      { replace: true, guard: false },
    );
    requestedDestination.current = null; setContext('0'); setSessionMessage('');
  };
  const navigateAuth = (next:string) => { if(['login','forgot','reset','activate'].includes(next) && router.go({kind:'auth',auth:next as 'login'|'forgot'|'reset'|'activate'})){setJustSignedOut(false);action.setMessage('');setSessionMessage('');} };

  if (initializing || route.kind==='home' || me && route.kind==='auth' && !mailAction) return <main className="startup"><Brand /><div className="startup-status" role="status"><span className="spinner" />Đang chuẩn bị không gian của bạn…</div></main>;
  if(!me && route.kind==='not-found')return <main className="content"><section className="panel stack"><h1>Không tìm thấy trang</h1><p>Đường dẫn không tương ứng với một màn hình của hệ thống.</p><button onClick={()=>router.go({kind:'auth',auth:'login'})}>Đến trang đăng nhập</button></section></main>;
  if(route.kind==='organization-auth')return <OrganizationRegistration key={String(route.verify)+String(!!me)} verify={route.verify} token={token} clearToken={()=>setToken('')} me={me}/>;
  if(route.kind==='organization-member')return <OrganizationMemberAcceptance id={route.id} version={memberInvitationVersion} token={token} clearToken={()=>setToken('')} me={me}/>;
  if (!me) return <>
    {justSignedOut && <SessionFeedback variant="logout" title="Đã đăng xuất an toàn" subtitle="Phiên làm việc đã được đóng" />}
    <AuthLayout screen={authScreen} justSignedOut={justSignedOut}><AuthForm screen={authScreen} token={token} clearToken={() => setToken('')}
      navigate={navigateAuth} signedIn={signedIn} />
      <div className={sessionMessage ? 'auth-warning' : undefined}>
        <Notice message={sessionMessage || action.message} tone={sessionMessage ? 'info' : action.error ? 'error' : 'info'} />
      </div>
    </AuthLayout>
  </>;

  // A mail link can be opened in a browser which is already signed in.
  // Keep its token in memory and provide an explicit session switch.
  if (mailAction) return <AuthLayout screen={authScreen}>
    <span className="auth-form-icon"><Icon name="mail" size={26} /></span>
    <h2 className="auth-title">Tiếp tục với liên kết email</h2>
    <p className="auth-description">Bạn đang đăng nhập bằng tài khoản <strong>{me.email}</strong>. Đăng xuất trước khi sử dụng liên kết này.</p>
    <Notice message={action.message} tone={action.error ? 'error' : 'info'} />
    <button className="full" disabled={action.busy} onClick={() => void action.run(async () => {
      await logout(); generation.current += 1; setJustSignedIn(false); setMe(null); setGrants([]);
    })}>Đăng xuất và mở liên kết<Icon name="arrow-right" size={18} /></button>
    <button className="text-button full" disabled={action.busy} onClick={() => { setToken(''); router.go(defaultDestination(me,grants),{replace:true,guard:false}); }}>Về tài khoản của tôi</button>
  </AuthLayout>;

  return <div className={'workspace' + (studentShell ? ' workspace-student' : '') + (adminShell ? ' workspace-admin' : '') + (t5Shell ? ' workspace-t5' : '') + (partnerShell ? ' workspace-partner' : '') + (portalSide ? ' workspace-role-portal' : '') + (portalScreen ? ' workspace-t5-portal' : auxiliaryPortal ? ' workspace-t5-chrome' : '') + (internshipShell ? ' workspace-t5-internship' : '') + (nativeInternship ? ' workspace-native-t3' : '') + ((t5Shell && !portalScreen && !nativeInternship) || partnerShell || internshipMotion ? ' has-workspace-motion' : '') + (sidebarCollapsed ? ' is-rail' : '') + (justSignedIn ? ' is-just-signed-in' : '')}>
    {justSignedIn && <SessionFeedback variant="login" title="Đăng nhập thành công" subtitle={`Chào mừng ${me.displayName}`} />}
    <a className="skip-link" href="#main-content">Bỏ qua điều hướng</a>
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Đóng phần nền menu" onClick={() => setMobileOpen(false)} tabIndex={-1} />}
    <aside
      className={'sidebar' + (mobileOpen ? ' is-open' : '')}
      ref={sidebar}
      id="main-navigation"
      onPointerMove={handleSidebarPointerMove}
      onPointerLeave={handleSidebarPointerLeave}
      onFocusCapture={handleSidebarFocus}
      onBlurCapture={handleSidebarBlur}
    >
      <div className="sidebar-brand"><a href={routeHref(defaultDestination(me,grants))} aria-label="UTBridora trang chủ">{adminShell ? <span className="admin-brand"><span>U</span><span><b>UTBridora</b><small>Quản trị hệ thống</small></span></span> : <Brand inverse={t5Shell || studentShell || partnerShell} />}</a>
        <button className="btn-icon sidebar-close" aria-label="Đóng menu điều hướng" onClick={() => setMobileOpen(false)}><Icon name="close" /></button></div>
      <button
        type="button"
        className="u417-rail-toggle"
        aria-expanded={!sidebarCollapsed}
        aria-controls="main-navigation"
        aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
        title={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
        onClick={() => setSidebarCollapsed(prev => !prev)}
      >
        <Icon name="chevron-left" size={15} />
      </button>
      <nav aria-label="Điều hướng chính" onKeyDown={onNavKeyDown}>
        <div className="u417-nav-track" ref={navTrack}>
        {adminShell ? <>
          <p className="nav-group-label">QUẢN TRỊ HỆ THỐNG</p>
          {['admin-overview', 'users', 'organizations', 'taxonomy', 'audit', 'delegations'].map(id => menus.find(item => item.id === id)).filter(item => item !== undefined).map(item => <button key={item.id}
            className={'nav' + (screen === item.id ? ' active' : '')} title={item.title} aria-current={screen === item.id ? 'page' : undefined}
            onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
          <p className="nav-group-label nav-group-utilities">TÀI KHOẢN và TIỆN ÍCH</p>
          {menus.filter(item => !['admin-overview', 'users', 'organizations', 'taxonomy', 'audit', 'delegations'].includes(item.id)).map(item => <button key={item.id}
            className={'nav' + (screen === item.id ? ' active' : '')} title={item.title} aria-current={screen === item.id ? 'page' : undefined}
            onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
        </> : studentShell ? <StudentNavigation items={menus} activeScreen={screen} navigate={navigate} /> : portalSide === 'school' ? (
          <PortalNavigation
            side="school"
            page={portalScreen ? portalPage : undefined}
            navigate={navigatePortal}
            extraItems={menus.filter(item => item.id !== portalEntry && item.id !== 'network-notifications' && item.group !== 'student')}
            activeScreen={portalScreen ? undefined : screen}
            onNavigateScreen={navigate}
            unreadCount={portalUnreadCount}
            isRail={sidebarCollapsed}
            onExpandRail={() => setSidebarCollapsed(false)}
          />
        ) : internshipShell ? <>
          <div className="portal-navigation is-internship">
            <p className="nav-group-label">KHÔNG GIAN THỰC TẬP</p>
            {menus.filter(item => ['internship', 'internship-operations', 'evaluations', 'mentor-invitations'].includes(item.id)).map(item => <button key={item.id}
              className={'nav' + (screen === item.id ? ' active' : '')} title={item.title} aria-current={screen === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
            {screen === 'internship' && <div className="internship-submenu">{visibleInternshipSections.map(section => <button key={section.id}
              className={'nav internship-subnav' + (internshipSection === section.id ? ' active' : '')}
              title={section.label}
              aria-current={internshipSection === section.id ? 'page' : undefined}
              onClick={() => navigateInternship(section.id)}>
              <Icon name={section.icon} size={16} /><span>{section.label}</span></button>)}</div>}
          </div>
          <p className="nav-group-label">TÀI KHOẢN và TIỆN ÍCH</p>
          {menus.filter(item => !['internship', 'internship-operations', 'evaluations', 'mentor-invitations'].includes(item.id)).map(item => <button key={item.id}
            className={'nav' + (screen === item.id ? ' active' : '')} title={item.title} aria-current={screen === item.id ? 'page' : undefined}
            onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
        </> : <>
        {portalSide && <PortalNavigation side={portalSide} page={portalScreen ? portalPage : undefined} navigate={navigatePortal} unreadCount={portalUnreadCount} isRail={sidebarCollapsed} onExpandRail={() => setSidebarCollapsed(false)} />}
        <p className="nav-group-label">{portalSide ? 'TÀI KHOẢN và TIỆN ÍCH' : 'KHÔNG GIAN CỦA BẠN'}</p>
        {menus.filter(item => utilityScreens.includes(item.id) && item.id !== 'school-internship-cases'
          && !(item.id === 'evaluations' && nestedEvaluations)
          && (!portalSide || item.id !== portalEntry && item.id !== 'network-notifications')).map(item =>
          item.id === 'internship' ? <div key={item.id}>
            <button className={'nav internship-parent' + (internshipActive ? ' active' : '')}
              title={item.title}
              aria-expanded={internshipMenuOpen && !sidebarCollapsed} aria-controls="internship-submenu"
              onClick={() => {
                if (!internshipActive && !canLeaveDemand()) return;
                if (sidebarCollapsed) {
                  setSidebarCollapsed(false);
                  setInternshipMenuOpen(true);
                  if (!internshipActive) {
                    navigate(enterpriseInternship ? 'internship' : schoolCaseAccess ? 'school-internship-cases' : 'evaluations');
                  }
                  return;
                }
                setInternshipMenuOpen(open => !open);
                if (!internshipMenuOpen && !internshipActive) {
                  navigate(enterpriseInternship ? 'internship' : schoolCaseAccess ? 'school-internship-cases' : 'evaluations');
                }
              }}>
              <Icon name={item.icon} /><span>{item.title}</span><Icon name="chevron-down" size={15} />
            </button>
            {internshipMenuOpen && !sidebarCollapsed && <div id="internship-submenu" className="internship-submenu">
              {visibleInternshipSections.map(section => <button key={section.id}
                className={'nav internship-subnav' + (screen === 'internship' && internshipSection === section.id ? ' active' : '')}
                title={section.label}
                aria-current={screen === 'internship' && internshipSection === section.id ? 'page' : undefined}
                onClick={() => navigateInternship(section.id)}>
                <Icon name={section.icon} size={16} /><span>{section.label}</span>
              </button>)}
              {menus.filter(child => (child.id === 'evaluations' && nestedEvaluations) || child.id === 'school-internship-cases')
                .map(child => <button key={child.id}
                  className={'nav internship-subnav' + (screen === child.id ? ' active' : '')}
                  title={child.title}
                  aria-current={screen === child.id ? 'page' : undefined} onClick={() => navigate(child.id)}>
                  <Icon name={child.icon} size={16} /><span>{child.title}</span>
                </button>)}
            </div>}
          </div> : <button key={item.id} className={'nav' + (screen === item.id ? ' active' : '')}
            title={item.title}
            aria-current={screen === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
        {menus.some(item => item.group === 'student') && <p className="nav-group-label student-nav-group">SINH VIÊN</p>}
        {menus.filter(item => item.group === 'student').map(item => <button key={item.id} className={'nav' + (screen === item.id ? ' active' : '')}
          title={item.title}
          aria-current={screen === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
        {menus.some(item => !utilityScreens.includes(item.id) && item.group !== 'student') && <p className="nav-group-label nav-group-admin">QUẢN TRỊ HỆ THỐNG</p>}
        {menus.filter(item => !utilityScreens.includes(item.id) && item.group !== 'student').map(item => <button key={item.id} className={'nav' + (screen === item.id ? ' active' : '')}
          title={item.title}
          aria-current={screen === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}
        </>}
        <span className="u417-ind" aria-hidden="true" />
        </div>
      </nav>
      {internshipShell && (
        <div className="internship-sidebar-role-badge" aria-hidden="true">
          <strong>DOANH NGHIỆP · {hrMentorBadge}</strong>
          <span>{hrMentorKicker}</span>
        </div>
      )}
      <div className="sidebar-bottom">
        <div className="sidebar-user"><span className="avatar" title={me.displayName}>{initials(me.displayName)}</span><div><b>{me.displayName}</b></div></div>
      </div>
      {!t5Shell && !adminShell && !studentShell && <p className="sidebar-caption">Nhà trường · Doanh nghiệp · Sinh viên</p>}
      {sidebarCollapsed && railTip && (
        <div className="u417-rail-tip" aria-hidden="true" style={{ top: railTip.top }}>
          {railTip.label}
        </div>
      )}
    </aside>

    <div className="workspace-main">
      <header className={'topbar' + ((!nativeInternship && (studentShell || portalSide)) || auxiliaryPortal ? ' workspace-topbar' : '') + (t5Shell && (!nativeInternship || auxiliaryPortal) ? ` is-portal-topbar is-${portalSide || 'internship'}-topbar` : '')
        + (screen === 'internship' ? ' t3-topbar' + (internshipScrolled ? ' is-condensed' : '') : '')}>
        {screen === 'internship' ? <><button className="btn-icon menu-toggle t3-topbar-menu" ref={menuButton}
          aria-label="Mở menu điều hướng" aria-expanded={mobileOpen} aria-controls="main-navigation"
          onClick={() => setMobileOpen(previous => !previous)}><Icon name="menu" /></button>
          <div className="t3-topbar-slot" ref={setInternshipTopbar} /></>
        : <div className="topbar-location"><button className="btn-icon menu-toggle" ref={menuButton} aria-label="Mở menu điều hướng"
          aria-expanded={mobileOpen} aria-controls="main-navigation" onClick={() => setMobileOpen(previous => !previous)}><Icon name="menu" /></button>
          {((!nativeInternship && (studentShell || portalSide)) || auxiliaryPortal) ? <div className="topbar-heading"><p className="topbar-kicker">{portalSide ? portalSide === 'school' ? 'KHÔNG GIAN NHÀ TRƯỜNG' : 'KHÔNG GIAN DOANH NGHIỆP' : pageKicker}</p><h1 className="topbar-title" ref={heading} tabIndex={-1}>{screenTitle}</h1></div>
            : adminShell ? <div className="admin-location"><small>CỔNG QUẢN TRỊ HỆ THỐNG</small><strong>{screenTitle}</strong></div>
            : internshipShell ? <div className="portal-topbar-identity"><span className="portal-organization-icon"><Icon name="briefcase" size={22} /></span><div><small>KHÔNG GIAN THỰC TẬP · {hrMentorBadge}</small>{screen === 'internship-operations' ? <h1 className="topbar-title" ref={heading} tabIndex={-1}>{screenTitle}</h1> : <strong>{screenTitle}</strong>}</div></div>
            : <><span className="topbar-home"><Icon name="layers" size={17} />Không gian làm việc</span><Icon name="chevron-right" size={14} /><span className="topbar-current">{screenTitle}</span></>}</div>}
        {auxiliaryPortal && <div className="portal-header-actions">
          <button type="button" className="secondary portal-refresh-btn" aria-label="Tải lại trang" title="Tải lại trang"
            onClick={() => window.location.reload()}><Icon name="refresh" size={15} /><span>Tải lại trang</span></button>
        </div>}
        {screen !== 'internship' && <div className="topbar-right">
          {studentShell ? <>
            <span className="topbar-date"><Icon name="calendar" size={16} />{new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())}</span>
            <div className="account-menu-wrap" ref={accountMenu}>
              <button className="profile-shortcut workspace-account-trigger" aria-label="Mở menu tài khoản" aria-expanded={accountOpen}
                aria-controls="account-menu" onClick={() => setAccountOpen(open => !open)}>
                <span className="avatar avatar-small">SV</span><span className="workspace-account-label" title={me.displayName}>Sinh viên</span><Icon name="chevron-down" size={14} className="workspace-account-caret" /></button>
              {accountOpen && <div className="account-menu role-menu-popover" id="account-menu" role="region" aria-label="Menu Sinh viên">
                <div className="role-menu-header"><span className="role-menu-header-avatar">SV</span><div className="role-menu-header-meta">
                  <span className="role-menu-header-kicker">CỔNG SINH VIÊN</span>
                  <p className="account-menu-user"><b>{me.displayName}</b><small>{me.email}</small></p>
                </div></div>
                <div className="role-menu-list">
                  <button type="button" className="role-menu-item" onClick={() => { setAccountOpen(false); navigate('student-overview'); }}><Icon name="grid" size={16} /><span>Tổng quan</span></button>
                  <button type="button" className="role-menu-item" onClick={() => { setAccountOpen(false); navigate('account'); }}><Icon name="user" size={16} /><span>Tài khoản của tôi</span></button>
                  <button type="button" className="role-menu-item" onClick={openPasswordDialog}><Icon name="lock" size={16} /><span>Đổi mật khẩu</span></button>
                  <div className="role-menu-divider" aria-hidden="true" />
                  <button type="button" className="account-menu-logout role-menu-item is-danger" disabled={action.busy} onClick={() => { setAccountOpen(false); void action.run(signOut); }}><Icon name="logout" size={16} /><span>Đăng xuất</span></button>
                </div>
              </div>}
            </div>
          </> : portalSide ? <>
            <span className="topbar-date"><Icon name="calendar" size={16} />{new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())}</span>
            <span className="portal-header-notifications">{auxiliaryPortal && !auxiliaryOrg &&
              <button type="button" className="portal-notification-shortcut" aria-label="Mở trung tâm thông báo" title="Thông báo"
                onClick={openAuxiliaryNotifications}><Icon name="bell" size={20} /></button>}</span>
            <RoleAccountMenu
              badge={portalSide === 'school' ? 'NT' : 'DN'}
              label={portalSide === 'school' ? 'Nhà trường' : 'Doanh nghiệp'}
              kicker={portalSide === 'school' ? 'CỔNG NHÀ TRƯỜNG' : 'CỔNG DOANH NGHIỆP'}
              title={me.displayName}
              email={me.email}
              variant="topbar"
              onOverview={!portalScreen || portalPage !== 'overview' ? () => navigatePortal('overview') : undefined}
              onAccount={() => navigate('account')}
              onChangePassword={openPasswordDialog}
              onLogout={() => void action.run(signOut)}
              logoutDisabled={action.busy}
            />
          </> : internshipShell ? <>
            <RoleAccountMenu
              badge={hrMentorBadge}
              label={hrMentorLabel}
              kicker={hrMentorKicker}
              title={me.displayName}
              email={me.email}
              variant="topbar"
              onOverview={screen !== 'internship' && menus.some(item => item.id === 'internship') ? () => navigate('internship') : undefined}
              overviewLabel="Không gian thực tập"
              onAccount={() => navigate('account')}
              onChangePassword={openPasswordDialog}
              onLogout={() => void action.run(signOut)}
              logoutDisabled={action.busy}
            />
          </> : adminShell ? <>
            <button className="profile-shortcut" aria-label="Mở tài khoản của tôi" onClick={() => navigate('account')}><span className="avatar avatar-small">{initials(me.displayName)}</span><span>{me.displayName}</span></button>
            <RoleAccountMenu
              badge="QT"
              label="Quản trị"
              kicker="QUẢN TRỊ HỆ THỐNG"
              title={me.displayName}
              email={me.email}
              variant="topbar"
              onOverview={() => navigate('admin-overview')}
              overviewLabel="Tổng quan quản trị"
              onAccount={() => navigate('account')}
              onChangePassword={openPasswordDialog}
              onLogout={() => void action.run(signOut)}
              logoutDisabled={action.busy}
            />
          </> : <>
            <span className="topbar-date"><Icon name="calendar" size={16} />{new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date())}</span>
            <RoleAccountMenu
              badge={initials(me.displayName)}
              label={me.displayName}
              kicker="TÀI KHOẢN CÁ NHÂN"
              title={me.displayName}
              email={me.email}
              variant="topbar"
              onOverview={menus.some(item => item.id === 'student-overview') ? () => navigate('student-overview') : undefined}
              onAccount={() => navigate('account')}
              onChangePassword={openPasswordDialog}
              onLogout={() => void action.run(signOut)}
              logoutDisabled={action.busy}
            />
          </>}
        </div>}
      </header>
      <main className="content" id="main-content" ref={adminShell ? adminSurface : workspaceSurface}>
        {auxiliaryPortal && auxiliaryOrg && <PortalAuxiliaryChrome key={me.userId + ':' + auxiliaryPortal + ':' + auxiliaryOrg}
          org={auxiliaryOrg} side={auxiliaryPortal} viewerId={me.userId} termId={destination.termId}
          fullDirectory={grants.some(grant => grant.organizationId === auxiliaryOrg && grant.permissions.includes('partner:directory:read'))}
          organizationOptions={screen === 'partner-discovery' ? auxiliaryOrganizations : undefined}
          onOrganizationChange={screen === 'partner-discovery' ? org => setPortalOrganization({ viewer: me.userId, org }) : undefined}
          openNotifications={openAuxiliaryNotifications} />}
        {(!studentShell && !portalSide || nativeInternship && !auxiliaryPortal) && !(screen === 'internship' || screen === 'evaluations' || (internshipShell && screen === 'internship-operations')) && <div key={portalScreen ? 'portal-hdr' : 'hdr:' + screen} className="page-header"><div><p className="section-kicker">{nativeInternship ? 'QUẢN LÝ THỰC TẬP' : (screen.startsWith('partner-') && screen !== 'partner-campaigns' || screen.startsWith('network-') && screen !== 'network-case-admin') ? 'MẠNG LƯỚI ĐỐI TÁC' : screen === 'onboarding' ? 'ĐĂNG KÝ TỔ CHỨC' : screen === 'account' ? 'KHÔNG GIAN CÁ NHÂN' : screen === 'demands' || screen === 'school' ? current.title : current.group === 'student' ? 'KHÔNG GIAN SINH VIÊN' : 'QUẢN TRỊ NỀN TẢNG'}</p>
          <h1 ref={heading} tabIndex={-1}>{nativeInternship ? screenTitle : current.title}</h1><p className="page-description">{current.description}</p></div>
          <span className="workspace-label"><span className="live-dot" />UTBridora</span></div>}
        <Notice message={action.message} tone={action.error ? 'error' : 'info'} />
        {portalScreen && menus.some(item => item.id === screen) ? (
          screen === 'demands'
            ? <DemandWorkspace key={me.userId} grants={grants} page={portalPage} onNavigate={navigatePortal} viewerId={me.userId} user={{ displayName: me.displayName, email: me.email }} />
            : <SchoolWorkspace key={me.userId} grants={grants} page={portalPage} onNavigate={navigatePortal} viewerId={me.userId} user={{ displayName: me.displayName, email: me.email }} />
        ) : (
          <div key={screen} className={'app-page-stage' + (!adminShell && !studentShell && portalSide === 'school' && (screen === 'delegations' || screen === 'taxonomy') ? ' school-portal-subview' : '')}>
            {screen === 'account' && me.memberships.some(m => m.role === 'ENTERPRISE') && !grants.some(canAuthorDemands) && !internshipShell
              && <Notice message="Tài khoản có vai trò doanh nghiệp nhưng chưa được cấp quyền quản lý nhu cầu. Nhờ quản trị viên kiểm tra trạng thái xác minh tổ chức và liên kết vai trò." />}
            {route.kind==='not-found' ? <section className="panel"><EmptyState icon="alert" title="Không tìm thấy trang" description="Chọn một chức năng trong menu để tiếp tục." /></section> : !menus.some(item => item.id === screen) ? <section className="panel"><EmptyState icon="lock" title="Không có quyền truy cập" description="Chọn một chức năng trong menu để tiếp tục." /></section>
              : retiredNetworkScreen ? null
              : screen.startsWith('network-') ? <PartnerNetworkWorkspace key={me.userId+screen} me={me}/>
              : screen.startsWith('partner-') ? <PartnerWorkspace key={me.userId+screen} me={me} withinRolePortal={!!portalSide} headerOrganizationId={auxiliaryOrg}/>
              : screen === 'onboarding' ? <OrganizationOnboarding key={me.userId} me={me}/>
              : screen === 'organization-review' ? <OrganizationReviewWorkspace key={me.userId} me={me} permissions={permissions}/>
              : screen === 'organization-operations' ? <OrganizationOperationWorkspace key={me.userId} me={me}/>
              : screen === 'organization-nominations' ? <OrganizationConsents key={me.userId} me={me} nominations/>
              : screen === 'organization-invitations' ? <OrganizationConsents key={me.userId} me={me}/>
              : screen === 'organization-governance' ? <OrganizationGovernanceWorkspace key={me.userId} me={me}/>
              : screen === 'organization-lifecycle' ? <OrganizationLifecycleWorkspace key={me.userId} me={me}/>
              : screen === 'admin-overview' ? <AdminOverview permissions={permissions} navigate={navigate} />
              : screen === 'community-reviews-admin' ? <CommunityReviewModeration key={me.userId} />
              : screen === 'public-articles-admin' ? <PublicArticlesAdmin key={me.userId} />
              : screen === 'users' ? <UserManagement me={me} permissions={permissions} invite={() => { navigate('organizations'); setOrganizationForm('invite'); }} />
              : screen === 'organizations' ? <OrganizationManagement permissions={permissions} initialForm={organizationForm} />
              : screen === 'matching-statistics' ? <MatchingStatistics key={me.userId} />
              : screen === 'audit' ? <AuditViewer permissions={permissions} />
              : screen === 'delegations' ? <SchoolDelegations key={me.userId} grants={grants} />
              : screen === 'school-preferences' ? <SchoolPreferenceReview key={me.userId} />
              : screen === 'sent-mentor-invitations' ? <SentMentorInvitations key={me.userId} me={me} grants={grants} />
              : screen === 'assignment-management' ? <AssignmentManagementPage key={me.userId} />
              : screen === 'internship-case' ? <CaseEntry key={me.userId + caseId + (destination.followup || '')} caseId={caseId} me={me} grants={grants} />
              : screen === 'school-internship-cases' ? <SchoolCaseLookup key={me.userId} grants={grants} userId={me.userId} />
              : screen === 'evaluations' ? <EvaluationsPage key={me.userId} me={me} grants={grants} />
              : screen === 'internship-operations' ? <OperationsPage key={me.userId} me={me} grants={grants} />
              : screen === 'internship' ? <InternshipWorkspace key={me.userId} me={me} grants={grants} topbarTarget={internshipTopbar}
                  pageTitle={screenTitle} headingRef={heading}
                  onOpenSentInvitations={menus.some(item => item.id === 'sent-mentor-invitations') ? () => navigate('sent-mentor-invitations') : undefined}
                  accountMenu={<RoleAccountMenu badge={hrMentorBadge} label={hrMentorLabel} kicker={hrMentorKicker}
                    title={me.displayName} email={me.email} variant="topbar" onAccount={() => navigate('account')}
                    onChangePassword={openPasswordDialog}
                    onLogout={() => void action.run(signOut)} logoutDisabled={action.busy} />}
                  section={internshipSection} onKindChange={kind => {
                    setInternshipKind(kind);
                  }} onSectionChange={navigateInternship} />
              : screen === 'student-overview' ? <StudentOverviewPage me={me} schools={schools} openProfile={() => navigate('student-profile')}
                  openInvitations={() => { if (router.go(view('student-invitations', { studentTab: 'invitations' }))) setMobileOpen(false); }}
                  openTasks={() => navigate('student-tasks')} openOpportunities={() => navigate('student-opportunities')} />
              : screen === 'student-profile' ? <MyProfilePage me={me} schools={schools} />
              : screen === 'student-capability' ? <CapabilityPage key={me.userId} me={me} schools={schools} />
              : screen === 'student-opportunities' ? <OpportunitiesPage schools={schools} openPreferences={() => setStudentTab('preferences')} />
              : screen === 'student-invitations' ? <InvitationsPreferencesPage tab={studentTab} setTab={setStudentTab} />
              : screen === 'student-tasks' ? <InternshipTasksPage key={me.userId} me={me} />
              : screen === 'student-reports' ? <ReportsResultsPage key={me.userId} me={me} />
              : screen === 'mentor-invitations' ? <MentorInvitations />
              // DEV08 hiển thị mô-đun danh mục kỹ năng trong khung ứng dụng hiện có để người kiểm thử bắt đầu kiểm tra giao diện.
              : screen === 'taxonomy' ? <SkillTaxonomy />
              : <AccountOverview me={me} grants={grants} context={context} setContext={setContext}
                portalLabel={accountPortal.label} portalIcon={accountPortal.icon}
                onChangePassword={openPasswordDialog} />}
          </div>
        )}
      </main>
      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="app-footer-brand">© {new Date().getFullYear()} UTBridora</span>
          <span>Kết nối giáo dục với cơ hội nghề nghiệp.</span>
        </div>
      </footer>
    </div>
    {passwordDialogOpen && <PasswordChangeDialog user={me} onClose={closePasswordDialog} signedOut={passwordChanged} />}
  </div>;
}

function SessionFeedback({ variant, title, subtitle }: { variant: 'login' | 'logout'; title: string; subtitle: string }) {
  return <>
    <div className={`session-sweep is-${variant}`} aria-hidden="true" />
    <div className={`session-toast is-${variant}`} aria-hidden="true">
      <span className="session-toast-icon"><Icon name={variant === 'login' ? 'check' : 'logout'} size={16} /></span>
      <div><strong>{title}</strong><small>{subtitle}</small></div>
    </div>
  </>;
}

function AuthBrand() {
  return <a href="/" className="auth-brand" aria-label="UTBridora trang chủ">
    <span className="auth-monogram" aria-hidden="true">U</span>
    <span><b>UTBridora</b><small>Kết nối thực tập</small></span>
  </a>;
}

function AuthLayout({ screen, justSignedOut = false, children }: { screen: string; justSignedOut?: boolean; children: ReactNode }) {
  const helpDialog = useRef<HTMLDialogElement>(null);
  const entrySurface = useSurfaceSpotlight<HTMLElement>(true, '.auth-card', 'auth');
  const labels: Record<string, string> = { login: 'CỔNG ĐĂNG NHẬP', forgot: 'KHÔI PHỤC MẬT KHẨU', reset: 'KHÔI PHỤC MẬT KHẨU', activate: 'KÍCH HOẠT TÀI KHOẢN' };
  return <main className={'auth-shell' + (justSignedOut ? ' is-just-signed-out' : '')}>
    <section className="auth-story">
      <AuthBrand />
      <div className="auth-story-content"><span className="auth-tag">NỀN TẢNG KẾT NỐI THỰC TẬP</span>
        <RotatingHeadline />
        <span className="auth-heading-rule" aria-hidden="true" />
        <p className="auth-story-description">Cùng quản lý hành trình thực tập giữa sinh viên, nhà trường và doanh nghiệp trên một nền tảng thống nhất.</p>
        <div className="connection-art">
          <ConstellationMesh />
          <p className="connection-title">MỘT NỀN TẢNG CHUNG</p>
          <div className="connection-map" aria-hidden="true">
          <svg viewBox="0 0 460 460" className="connection-lines">
            <path d="M121.747 144.5 230 207l108.253-62.5M230 207v125" />
            <circle cx="230" cy="207" r="60" /><circle cx="230" cy="207" r="76" />
            <circle className="connection-wave" cx="230" cy="207" r="98" />
            <circle className="connection-orbit" cx="230" cy="207" r="125" />
            <path className="connection-flow flow-student" d="M121.747 144.5 230 207" />
            <path className="connection-flow flow-school" d="M338.253 144.5 230 207" />
            <path className="connection-flow flow-enterprise" d="M230 332V207" />
            <g className="connection-sparks"><circle cx="278" cy="378" r="2" /><circle cx="316" cy="366" r="2" /><circle cx="354" cy="378" r="2" /><circle cx="392" cy="366" r="2" /><circle cx="430" cy="378" r="2" /></g>
          </svg>
          <div className="connection-node node-student"><span><Icon name="graduation" size={22} /></span><b>Sinh viên</b></div>
          <div className="connection-center">UTBridora</div>
          <div className="connection-node node-school"><span><Icon name="university" size={22} /></span><b>Nhà trường</b></div>
          <div className="connection-node node-enterprise"><span><Icon name="briefcase" size={22} /></span><b>Doanh nghiệp</b></div>
          </div>
        </div>
        <p className="auth-protected"><span />KẾT NỐI ĐƯỢC BẢO VỆ</p>
      </div>
      <p className="auth-story-footer">UTBridora / UNIVERSITY • INDUSTRY</p>
    </section>
    <section className="auth-entry" ref={entrySurface}>
      <header className="auth-entry-header">
        <div className="auth-mobile-brand"><AuthBrand /></div>
        <span className="auth-entry-label">{labels[screen]}</span>
        <button className="text-button auth-help-button" type="button" aria-haspopup="dialog" aria-controls="auth-help" onClick={() => helpDialog.current?.showModal()}>Cần hỗ trợ?</button>
        <span className="auth-security-tag"><Icon name="shield" size={13} />AN TOÀN · BẢO MẬT</span>
      </header>
      <div className="auth-entry-body">
        <div className="auth-card">{children}</div>
        <p className="auth-entry-footer">Bảo mật phiên đăng nhập · Quản lý quyền truy cập theo vai trò</p>
        <p className="auth-copyright">UTBridora · Cổng truy cập chính thức</p>
      </div>
    </section>
    <dialog className="auth-help-dialog" id="auth-help" ref={helpDialog} aria-labelledby="auth-help-title">
      <div className="auth-help-heading"><h2 id="auth-help-title">Hỗ trợ truy cập</h2><button className="secondary" type="button" onClick={() => helpDialog.current?.close()}>Đóng</button></div>
      <ol>
        <li><b>Đăng nhập tài khoản</b><p>Sử dụng email được cấp và mật khẩu bạn đã đặt. Kiểm tra chữ hoa, chữ thường và trạng thái phím Caps Lock.</p></li>
        <li><b>Chưa kích hoạt tài khoản</b><p>Mở liên kết lời mời trong email để điền họ tên và tự đặt mật khẩu. Lời mời có hiệu lực 48 giờ và chỉ dùng một lần.</p></li>
        <li><b>Quên mật khẩu hoặc liên kết hết hạn</b><p>Chọn “Quên mật khẩu?” tại màn đăng nhập để yêu cầu hướng dẫn mới. Liên kết đặt lại có hiệu lực 30 phút. Kiểm tra cả hộp thư và thư rác.</p></li>
      </ol>
      <p className="auth-help-contact">Nếu chưa nhận được lời mời, tài khoản bị khóa hoặc vẫn không đăng nhập được, hãy liên hệ quản trị viên đã cấp tài khoản cho bạn. Không chia sẻ mật khẩu hoặc liên kết xác nhận.</p>
    </dialog>
  </main>;
}

function AuthForm({ screen, token, clearToken, navigate, signedIn }: {
  screen: string; token: string; clearToken: () => void; navigate: (screen: string) => void; signedIn: (user: Me) => Promise<void>;
}) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [name, setName] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loginOk, setLoginOk] = useState(false);
  const [invalidFields, setInvalidFields] = useState<{ email?: boolean; name?: boolean; password?: boolean; confirm?: boolean }>({});
  const [shakeSeq, setShakeSeq] = useState<{ email?: number; name?: number; password?: number; confirm?: number }>({});
  const action = useAction();
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!action.busy && Object.values(invalidFields).some(Boolean)) {
      formRef.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
    }
  }, [action.busy, invalidFields]);
  const titles: Record<string, string> = { login: 'Đăng nhập', forgot: 'Quên mật khẩu', reset: 'Mật khẩu mới', activate: 'Kích hoạt tài khoản' };
  const overlines: Record<string, string> = { login: 'CHÀO MỪNG TRỞ LẠI', forgot: 'BƯỚC 01 / YÊU CẦU', reset: 'BƯỚC 03 / ĐẶT LẠI', activate: 'TÀI KHOẢN / LỜI MỜI' };
  const submitLabels: Record<string, string> = { login: 'Đăng nhập', forgot: 'Gửi hướng dẫn', reset: 'Lưu mật khẩu mới', activate: 'Kích hoạt tài khoản' };
  const descriptions: Record<string, string> = {
    login: 'Nhập thông tin tài khoản để tiếp tục.',
    forgot: 'Nhập email tài khoản để nhận hướng dẫn đặt lại mật khẩu.',
    reset: 'Tạo mật khẩu mới để bảo vệ tài khoản của bạn.',
    activate: 'Hoàn tất thông tin để bắt đầu sử dụng UTBridora.'
  };
  const guidanceTitles: Record<string, string> = { forgot: 'Bảo vệ tài khoản', reset: 'Thông tin liên kết', activate: 'Thông tin lời mời' };
  const guidance: Record<string, string> = {
    forgot: 'Kết quả phản hồi không xác nhận email có tồn tại trong hệ thống. Không chia sẻ liên kết khôi phục.',
    reset: 'Liên kết đặt lại mật khẩu có hiệu lực trong 30 phút kể từ khi được gửi và chỉ sử dụng một lần.',
    activate: 'Lời mời có hiệu lực trong 48 giờ kể từ khi được gửi và chỉ sử dụng một lần. Bạn tự đặt mật khẩu để kích hoạt tài khoản.'
  };
  const tokenFlow = ['reset', 'activate'].includes(screen);
  const linkError = tokenFlow && action.error && action.message.startsWith('Liên kết');
  const flagFieldError = (targets: Array<'email' | 'name' | 'password' | 'confirm'>) => {
    setInvalidFields(targets.reduce<Record<string, boolean>>((acc, field) => ({ ...acc, [field]: true }), {}));
    setShakeSeq(prev => targets.reduce((acc, field) => ({ ...acc, [field]: (prev[field] || 0) + 1 }), { ...prev }));
  };
  const clearFieldError = (field: 'email' | 'name' | 'password' | 'confirm') => {
    setInvalidFields(prev => prev[field] ? { ...prev, [field]: false } : prev);
  };
  const changeScreen = () => {
    if (action.busy || loginOk) return;
    action.setMessage(''); setPassword(''); setConfirm(''); setPasswordVisible(false);
    setLoginOk(false); setInvalidFields({});
    navigate(screen === 'login' ? 'forgot' : 'login');
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current || loginOk) return;
    submitting.current = true;
    setInvalidFields({});
    void action.run(async () => {
      try {
        if (screen === 'login') {
          if (!/\S+@\S+\.\S+/.test(email.trim())) { flagFieldError(['email']); throw new Error('Vui lòng nhập địa chỉ email hợp lệ.'); }
          if (!password) { flagFieldError(['password']); throw new Error('Vui lòng nhập mật khẩu.'); }
          try {
            const user = await login(email, password);
            setLoginOk(true);
            setPassword('');
            if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
              await new Promise(resolve => window.setTimeout(resolve, 340));
            }
            await signedIn(user);
          } catch (error) {
            setLoginOk(false);
            if (error instanceof ApiError && (error.status === 401 || error.errorCode === 'INVALID_CREDENTIALS')) {
              flagFieldError(['email', 'password']);
            } else {
              flagFieldError(['password']);
            }
            throw error;
          }
          return;
        }
        if (screen === 'forgot') {
          if (!/\S+@\S+\.\S+/.test(email.trim())) { flagFieldError(['email']); throw new Error('Vui lòng nhập địa chỉ email hợp lệ.'); }
          await send('/auth/password/forgot', 'POST', { email });
          action.setMessage('Nếu địa chỉ hợp lệ, hướng dẫn đặt lại mật khẩu sẽ được gửi qua email.');
          return;
        }
        if (!token) throw new Error('Liên kết thiếu mã xác nhận. Vui lòng yêu cầu liên kết mới.');
        if (screen === 'activate' && !name.trim()) { flagFieldError(['name']); throw new Error('Vui lòng nhập họ và tên của bạn.'); }
        if (password !== confirm) { flagFieldError(['confirm']); throw new Error('Mật khẩu xác nhận chưa khớp.'); }
        if ([...password].length < 12 || new TextEncoder().encode(password).length > 72) {
          flagFieldError(['password']); throw new Error('Mật khẩu cần ít nhất 12 ký tự, tối đa 72 byte UTF-8.');
        }
        try { await send(screen === 'reset' ? '/auth/password/reset' : '/auth/invitations/accept', 'POST', screen === 'reset' ? { token, newPassword: password } : { token, displayName: name, password }); }
        catch (error) { if (error instanceof ApiError && error.status === 400) throw new Error('Liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng.'); throw error; }
        clearToken(); setPassword(''); setConfirm(''); navigate('login'); action.setMessage('Thành công. Vui lòng đăng nhập bằng mật khẩu mới.');
      } finally { submitting.current = false; }
    });
  };
  return <form ref={formRef} key={screen} noValidate className={'auth-form' + (screen === 'login' ? ' auth-form-login' : '')} onSubmit={submit} aria-busy={action.busy} aria-label={'Biểu mẫu ' + titles[screen]}>
    <span className="auth-form-icon" aria-hidden="true"><Icon name="check" size={16} /></span>
    {screen === 'login' && <a className="auth-network-link" href="/mang-luoi-doi-tac"><Icon name="arrow-left" size={14} />Tìm hiểu mạng lưới đối tác</a>}
    <p className="auth-overline">{overlines[screen]}</p>
    <h2 className="auth-title" id="auth-title">{titles[screen]}</h2><p className="auth-description">{descriptions[screen]}</p>
    <div className="auth-fields">
      {['login', 'forgot'].includes(screen) && <Field floating label="Email" icon="mail" type="email" value={email}
        onChange={value => { setEmail(value); clearFieldError('email'); }}
        placeholder="Nhập địa chỉ email" autoComplete="username" maxLength={254} disabled={action.busy || loginOk}
        invalidHighlight={invalidFields.email} shakeNonce={shakeSeq.email} />}
      {screen === 'activate' && <Field floating label="Họ và tên" icon="user" value={name}
        onChange={value => { setName(value); clearFieldError('name'); }} maxLength={150} autoComplete="name"
        placeholder="Nhập họ và tên của bạn" disabled={action.busy}
        invalidHighlight={invalidFields.name} shakeNonce={shakeSeq.name} />}
      {screen !== 'forgot' && <Field floating label={screen === 'login' ? 'Mật khẩu' : 'Mật khẩu mới'} type="password" value={password}
        onChange={value => { setPassword(value); clearFieldError('password'); }}
        placeholder={screen === 'login' ? 'Nhập mật khẩu' : 'Tạo mật khẩu mới'}
        passwordVisible={screen === 'login' ? passwordVisible : undefined} onPasswordVisibilityChange={screen === 'login' ? setPasswordVisible : undefined}
        autoComplete={screen === 'login' ? 'current-password' : 'new-password'} disabled={action.busy || loginOk}
        invalidHighlight={invalidFields.password} shakeNonce={shakeSeq.password} />}
      {tokenFlow && <Field floating label="Xác nhận mật khẩu" type="password" value={confirm}
        onChange={value => { setConfirm(value); clearFieldError('confirm'); }}
        placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" disabled={action.busy}
        invalidHighlight={invalidFields.confirm} shakeNonce={shakeSeq.confirm} />}
    </div>
    {screen === 'login' && <div className="auth-options">
      <label className="auth-show-password"><input type="checkbox" checked={passwordVisible} onChange={event => setPasswordVisible(event.target.checked)} disabled={action.busy || loginOk} />Hiện mật khẩu</label>
      <button className="text-button" type="button" disabled={action.busy || loginOk} onClick={changeScreen}>Quên mật khẩu?</button>
    </div>}
    {tokenFlow && <p className="password-requirement"><Icon name="info" size={15} />Tối thiểu 12 ký tự, tối đa 72 byte UTF-8.</p>}
    <div className={linkError ? 'auth-warning' : undefined}><Notice message={action.message} tone={action.error ? 'error' : 'success'} /></div>
    {tokenFlow && !token && <div className="auth-warning"><Notice tone="error" message="Liên kết thiếu mã xác nhận. Vui lòng mở lại liên kết trong email hoặc yêu cầu liên kết mới." /></div>}
    <button
      className={'auth-submit full' + (action.busy && !loginOk ? ' is-busy' : '') + (loginOk ? ' is-ok' : '')}
      disabled={action.busy || loginOk || tokenFlow && !token}
      aria-label={action.busy && !loginOk ? 'Đang xử lý…' : loginOk ? 'Đăng nhập thành công' : undefined}
    >
      <span className="auth-submit-text">{submitLabels[screen]}{screen === 'login' && <Icon name="arrow-right" size={18} />}</span>
      <i className="auth-submit-spin" aria-hidden="true" />
      <svg className="auth-submit-check" viewBox="0 0 22 22" aria-hidden="true"><path d="M5.5 11.5l4 4L17 7.5" /></svg>
    </button>
    {guidance[screen] && <div className="auth-guidance"><b>{guidanceTitles[screen]}</b><p>{guidance[screen]}</p></div>}
    {screen !== 'login' && <button className="text-button auth-back full" type="button" disabled={action.busy} onClick={changeScreen}><Icon name="arrow-left" size={16} />Quay lại đăng nhập</button>}
    {screen === 'login' && <p className="auth-invitation-note">Sau khi đăng nhập, hệ thống đưa bạn đến không gian phù hợp với quyền truy cập.</p>}
    {screen === 'login' && <a className="auth-organization-link" href="/dang-ky-to-chuc"><span className="auth-organization-icon"><Icon name="building" size={18} /></span><span>Đăng ký trường / doanh nghiệp</span><Icon name="arrow-right" size={17} /></a>}
  </form>;
}
