import {lazy,Suspense} from 'react';
import {AccountOverview as RichAccountOverview,PasswordChangeDialog} from './account/AccountOverview';
import {useSessionActivity} from './auth/sessionActivity';
import {FormDraftRecovery,clearFormDrafts} from './ui/FormDraftRecovery';
const CommunityReviewModeration=lazy(()=>import('./modules/partners/CommunityReviewModeration').then(module=>({default:module.CommunityReviewModeration})));
const PublicArticlesAdmin=lazy(()=>import('./modules/partners/PublicArticlesAdmin').then(module=>({default:module.PublicArticlesAdmin})));
const OrganizationOnboarding=lazy(()=>import('./modules/onboarding/OrganizationOnboarding').then(module=>({default:module.OrganizationOnboarding})));
const OrganizationRegistration=lazy(()=>import('./modules/onboarding/OrganizationOnboarding').then(module=>({default:module.OrganizationRegistration})));
const PartnerNetworkWorkspace=lazy(()=>import('./modules/partners/PartnerNetworkWorkspace').then(module=>({default:module.PartnerNetworkWorkspace})));
const PartnerWorkspace=lazy(()=>import('./modules/partners/PartnerWorkspace').then(module=>({default:module.PartnerWorkspace})));
const OrganizationReviewWorkspace=lazy(()=>import('./modules/onboarding/OrganizationOperations').then(module=>({default:module.OrganizationReviewWorkspace})));
const OrganizationOperationWorkspace=lazy(()=>import('./modules/onboarding/OrganizationOperations').then(module=>({default:module.OrganizationOperationWorkspace})));
const OrganizationConsents=lazy(()=>import('./modules/onboarding/OrganizationOperations').then(module=>({default:module.OrganizationConsents})));
const OrganizationGovernanceWorkspace=lazy(()=>import('./modules/onboarding/OrganizationOperations').then(module=>({default:module.OrganizationGovernanceWorkspace})));
const OrganizationMemberAcceptance=lazy(()=>import('./modules/onboarding/OrganizationOperations').then(module=>({default:module.OrganizationMemberAcceptance})));
const OrganizationLifecycleWorkspace=lazy(()=>import('./modules/onboarding/OrganizationOperations').then(module=>({default:module.OrganizationLifecycleWorkspace})));
import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { api, send, login, logout, whoAmI, resumeSession, ApiError, type Me, type Grant } from './api';
import { Brand, EmptyState, Field, Icon, Notice, useAction, roleNames, permissionNames } from './components';
const MatchingStatistics=lazy(()=>import('./modules/matching/MatchingStatistics').then(module=>({default:module.MatchingStatistics})));
const AdminOverview=lazy(()=>import('./management').then(module=>({default:module.AdminOverview})));
const UserManagement=lazy(()=>import('./management').then(module=>({default:module.UserManagement})));
const OrganizationManagement=lazy(()=>import('./management').then(module=>({default:module.OrganizationManagement})));
const AuditViewer=lazy(()=>import('./management').then(module=>({default:module.AuditViewer})));
import { PortalAssistant } from './components/PortalAssistant';
import { useAdminSpotlight } from './adminEffects';
import { RotatingHeadline } from './auth/RotatingHeadline';
import { ConstellationMesh } from './auth/ConstellationMesh';
const ScreeningWorkspace=lazy(()=>import('./modules/screening/ScreeningWorkspace').then(module=>({default:module.ScreeningWorkspace})));
import { ScreeningNavigation } from './modules/screening/ScreeningNavigation';
const GroupChat=lazy(()=>import('./modules/collaboration/GroupChat').then(module=>({default:module.GroupChat})));
const FreelanceWorkspace=lazy(()=>import('./modules/freelance/FreelanceWorkspace').then(module=>({default:module.FreelanceWorkspace})));
import { FreelanceNavigation } from './modules/freelance/FreelanceNavigation';
const InternshipWorkspace=lazy(()=>import('./modules/internship/pages/InternshipWorkspace').then(module=>({default:module.InternshipWorkspace})));
import type { HrSection } from './modules/internship/pages/InternshipWorkspace';
const CaseEntry=lazy(()=>import('./modules/internship/pages/CaseEntry').then(module=>({default:module.CaseEntry})));
const EvaluationsPage=lazy(()=>import('./modules/internship/pages/EvaluationsPage').then(module=>({default:module.EvaluationsPage})));
const SchoolCaseLookup=lazy(()=>import('./modules/internship/pages/SchoolCaseLookup').then(module=>({default:module.SchoolCaseLookup})));
const OperationsPage=lazy(()=>import('./modules/internship/pages/OperationsPage').then(module=>({default:module.OperationsPage})));
const SchoolPreferenceReview=lazy(()=>import('./modules/internship/management/SchoolPreferenceReview').then(module=>({default:module.SchoolPreferenceReview})));
const SentMentorInvitations=lazy(()=>import('./modules/internship/management/SentMentorInvitations').then(module=>({default:module.SentMentorInvitations})));
const AssignmentManagementPage=lazy(()=>import('./modules/internship/management/AssignmentManagementPage').then(module=>({default:module.AssignmentManagementPage})));
const PermissionManagement=lazy(()=>import('./modules/permissions/PermissionManagement').then(module=>({default:module.PermissionManagement})));
import { canDiscoverWorkspace } from './modules/internship/access';

import { studentGrants } from './modules/student/access';
import { useStudentDisplayIdentity } from './modules/student/useStudentDisplayIdentity';
const StudentOverviewPage=lazy(()=>import('./modules/student/pages/StudentOverviewPage').then(module=>({default:module.StudentOverviewPage})));
const MyProfilePage=lazy(()=>import('./modules/student/pages/MyProfilePage').then(module=>({default:module.MyProfilePage})));
import { InvitationsPreferencesPage, type StudentResponseTab } from './modules/student/pages/InvitationsPreferencesPage';
const OpportunitiesPage=lazy(()=>import('./modules/student/pages/OpportunitiesPage').then(module=>({default:module.OpportunitiesPage})));
const InternshipTasksPage=lazy(()=>import('./modules/student/pages/InternshipTasksPage').then(module=>({default:module.InternshipTasksPage})));
const CapabilityPage=lazy(()=>import('./modules/student/pages/CapabilityPage').then(module=>({default:module.CapabilityPage})));
import './modules/dataflow/dataflow.css';
const DataflowPage = lazy(() => import('./modules/dataflow/DataflowPage').then(module => ({ default: module.DataflowPage })));
const ReportsResultsPage=lazy(()=>import('./modules/student/pages/ReportsResultsPage').then(module=>({default:module.ReportsResultsPage})));
const MyInternshipPage=lazy(()=>import('./modules/student/pages/MyInternshipPage').then(module=>({default:module.MyInternshipPage})));
const MentorInvitations=lazy(()=>import('./modules/internship/pages/MentorInvitations').then(module=>({default:module.MentorInvitations})));
import './modules/workflows.css';
// DEV08 đã nối màn hình danh mục kỹ năng vào khung ứng dụng hiện có để người kiểm thử mở được giao diện US-T4-06.
import { SkillTaxonomy } from './modules/taxonomy';
import {portalPageTitle,type PortalPage} from './modules/cooperation/portal/navigation';
import {canLeaveDemand} from './modules/cooperation/navigation';
const DemandWorkspace=lazy(()=>import('./modules/cooperation/DemandWorkspace').then(module=>({default:module.DemandWorkspace})));
const SchoolWorkspace=lazy(()=>import('./modules/cooperation/SchoolWorkspace').then(module=>({default:module.SchoolWorkspace})));
const SchoolDelegations=lazy(()=>import('./modules/delegations/SchoolDelegations').then(module=>({default:module.SchoolDelegations})));
import { PortalAuxiliaryChrome } from './modules/cooperation/portal/PortalAuxiliaryChrome';
import { useSurfaceSpotlight } from './ui/useSurfaceSpotlight';
import { useSidebarNav } from './ui/useSidebarNav';
import { internshipSpotlightTargets, studentSpotlightTargets, workspaceFrames } from './ui/workspaceSurfaces';
import { useOrganizationNames } from './modules/useOrganizationNames';
import './auth/AuthEffects.css';
import { BrowserRouting, useBrowserRouting, WorkspaceRouteContent } from './routing/BrowserRouting';
import { view, routeHref, type ViewRoute } from './routing/routes';
import {screens} from './navigation/catalog';
import {useNavigation} from './navigation/useNavigation';
import {WorkspaceNavigation,NavigationScopeStatus,ContextualNavigation,EnterpriseAssignmentNotice,nodeActive} from './navigation/WorkspaceNavigation';
import {enterpriseEntryTitle} from './navigation/enterpriseMenu';
import {NavigationActions} from './navigation/NavigationActions';
import type {Source,SchoolCapability} from './navigation/authority';
import {sessionLanding,availableAudiences,audienceHome} from './navigation/authority';
import {entryScreens} from './navigation/entryPoints';
import {screenDestination,portalDestination} from './navigation/transitions';
import {canAuthorDemands} from './modules/cooperation/access';


const internshipSections: { id: HrSection; label: string; icon: string }[] = [
  { id: 'overview', label: 'Tổng quan HR', icon: 'grid' },
  { id: 'cohorts', label: 'Đợt thực tập', icon: 'calendar' },
  { id: 'groups', label: 'Nhóm thực tập', icon: 'users' },
  { id: 'mentors', label: 'Người hướng dẫn', icon: 'user' }
];
function initials(name: string) {
  const words = name.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
  return (words.length > 1 ? words[0].charAt(0) + words[words.length - 1].charAt(0) : words[0]?.slice(0, 2) || 'UB').toUpperCase();
}

function PartnerLanding(){useEffect(()=>{location.replace('/partner-network/index.html');},[]);return <main><p role="status">Đang mở Mạng lưới đối tác…</p><a href="/partner-network/index.html">Mở Mạng lưới đối tác</a></main>;}
function StartupScreen() {
  return <main className="startup">
    <Brand />
    <div className="startup-status" role="status"><span className="spinner" aria-hidden="true" />Đang chuẩn bị không gian của bạn…</div>
  </main>;
}

export default function App() {
  if (['', '/mang-luoi-doi-tac'].includes(location.pathname.replace(/\/+$/, ''))) return <PartnerLanding />;
  return <BrowserRouting><Suspense fallback={<StartupScreen />}><AppShell /></Suspense></BrowserRouting>;
}
function AppShell() {
  const router=useBrowserRouting()!,route=router.route;
  const destination=route.kind==='workspace'?route:view('account');
  const destinationRef=useRef(destination);destinationRef.current=destination;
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
  const viewerRef=useRef(me);viewerRef.current=me;
  useSessionActivity(me?.userId);
  const [context, setContext] = useState('0');
  const [organizationForm, setOrganizationForm] = useState<'invite' | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [desktopSidebar, setDesktopSidebar] = useState(() => window.matchMedia('(min-width: 901px)').matches);
  const sidebarRail = sidebarCollapsed && desktopSidebar;
  const [passwordChangeOpen, setPasswordChangeOpen] = useState(false);
  useEffect(()=>setPasswordChangeOpen(false),[me?.userId]);
  const [railTip, setRailTip] = useState<{ label: string; top: number } | null>(null);
  const [portalUnreadCount, setPortalUnreadCount] = useState(0);
  const commonUnreadActive=useRef(false);
  useEffect(()=>{commonUnreadActive.current=false;setPortalUnreadCount(0);},[me?.userId]);
  const [portalOrganization, setPortalOrganization] = useState<{ viewer: string; side: 'school' | 'enterprise'; org: string } | null>(null);
  const [justSignedIn, setJustSignedIn] = useState(false);
  const [justSignedOut, setJustSignedOut] = useState(false);
  const [internshipTopbar, setInternshipTopbar] = useState<HTMLDivElement | null>(null);
  const [internshipKind, setInternshipKind] = useState<'HR' | 'MENTOR' | null>(null);
  const generation = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const navTrack = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const action = useAction();
  const permissions = new Set(grants.filter(grant => grant.role === 'ADMIN' && grant.organizationId === null).flatMap(grant => grant.permissions));
  const schools = studentGrants(grants);
  const enterpriseInternship = !!me && canDiscoverWorkspace(me);
  const menus = entryScreens(me,grants,destination);
  const navigation = useNavigation(me,grants,destination,router.go);
  const enterpriseLanding=navigation.audience==='enterprise'&&screen==='demands'&&portalPage==='overview'&&!destination.orgId&&!destination.schoolId&&!destination.termId;
  const [entryGuarded,setEntryGuarded]=useState(false);
  useEffect(()=>{
    if(!enterpriseLanding||navigation.enterpriseEntry!=='workspace'){setEntryGuarded(false);return;}
    if(!router.go(view('internship',{section:'overview'}),{replace:true}))setEntryGuarded(true);
  },[enterpriseLanding,navigation.enterpriseEntry,router.go]);
  const studentDisplay = useStudentDisplayIdentity(me?.userId || '', schools, !!me && navigation.audience === 'student');
  const displayIdentity = studentDisplay.identity;
  const displayName = displayIdentity?.fullName || me?.displayName || '';
  const spaceRole=({school:'SCHOOL_STAFF',enterprise:'ENTERPRISE',student:'STUDENT',admin:'ADMIN',personal:''})[navigation.audience];
  const spaceGrants=grants.filter(g=>g.role===spaceRole);
  const current = screens.find(item => item.id === screen) || {id:'not-found',title:'Không tìm thấy trang',description:'Đường dẫn không tương ứng với một màn hình của hệ thống.',group:undefined};
  const dataflowPreview = screen === 'student-internship' && destination.dataflowPreview === true;
  const rolePortalSide = navigation.audience==='school'?'school':navigation.audience==='enterprise'&&grants.some(canAuthorDemands)?'enterprise':null;
  const internshipShell = navigation.audience==='enterprise'&&!rolePortalSide;
  const t5Shell = !!rolePortalSide || internshipShell || screen === 'demands' || screen === 'school';
  const hrMentorBadge = navigation.displayKind==='HR'?'HR':navigation.displayKind==='MENTOR'?'MT':'DN';
  const hrMentorKicker = 'THỰC TẬP DOANH NGHIỆP';
  const portalScreen = screen === 'demands' || screen === 'school';
  const nativeInternship = ['school-preferences', 'sent-mentor-invitations', 'internship', 'internship-case', 'school-internship-cases', 'internship-operations', 'evaluations', 'mentor-invitations', 'assignment-management'].includes(screen);
  const portalSide = screen === 'demands' ? 'enterprise' : screen === 'school' ? 'school' : rolePortalSide;
  const organizationSide = navigation.audience === 'school' || navigation.audience === 'enterprise' ? navigation.audience : null;
  const portalOrganizations = [...new Set(spaceGrants.flatMap(grant => grant.organizationId ? [grant.organizationId] : []))];
  const explicitOrg = portalOrganizations.find(org => org === destination.orgId);
  const assignedOrg = navigation.assignments.find(assignment => assignment.id === navigation.selectedAssignmentId)?.scope.enterpriseOrgId;
  const rememberedOrg = portalOrganization?.viewer === me?.userId && portalOrganization?.side === organizationSide
    ? portalOrganizations.find(org => org === portalOrganization?.org) : undefined;
  const auxiliaryOrg = !portalScreen && screen !== 'internship' && route.kind === 'workspace' && organizationSide
    ? destination.orgId ? explicitOrg : rememberedOrg ?? portalOrganizations.find(org => org === assignedOrg) ?? portalOrganizations[0]
    : undefined;
  const auxiliarySide = auxiliaryOrg ? organizationSide : null;
  const headerSide = auxiliarySide ?? portalSide;
  const adminShell = navigation.audience==='admin';
  const studentShell = navigation.audience==='student';
  const partnerShell = navigation.audience==='personal';
  const labeledTopbar = !!auxiliarySide || (!nativeInternship && (studentShell || !!portalSide));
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
    : internshipKind === 'HR' ? [...internshipSections, { id: 'cases', label: 'Theo dõi Case', icon: 'briefcase' }]
    : internshipSections;
  const screenTitle = dataflowPreview ? 'DataFlow' : screen==='permission-management'&&navigation.audience==='student'?'Quyền truy cập của tôi'
    : portalSide && portalScreen ? portalPageTitle(portalSide, portalPage)
    : screen === 'internship' ? internshipSection==='overview'?(navigation.displayKind?enterpriseEntryTitle('internship:overview',navigation.displayKind)!:'Chọn phân công thực tập'):visibleInternshipSections.find(item => item.id === internshipSection)?.label || current.title
    : navigation.audience==='enterprise'?(enterpriseEntryTitle(screen,navigation.displayKind)??current.title):current.title;
  const pageKicker = screen === 'account' || screen === 'mentor-invitations' ? 'KHÔNG GIAN CÁ NHÂN'
    : navigation.audience === 'student' || current.group === 'student' ? 'KHÔNG GIAN SINH VIÊN'
    : navigation.audience === 'school' ? 'KHÔNG GIAN NHÀ TRƯỜNG'
    : navigation.audience === 'enterprise' ? 'KHÔNG GIAN DOANH NGHIỆP'
    : current.group === 'partners' ? 'MẠNG LƯỚI ĐỐI TÁC'
    : 'QUẢN LÝ THỰC TẬP';

  useEffect(() => {
    if (me?.userId && organizationSide && explicitOrg) {
      setPortalOrganization({ viewer: me.userId, side: organizationSide, org: explicitOrg });
    }
  }, [me?.userId, organizationSide, explicitOrg]);

  const activeSidebarEntry = navigation.model.groups.flatMap(group => group.items).find(item => nodeActive(item, destination));
  const { onNavKeyDown } = useSidebarNav(navTrack, {
    revealKey: [routeHref(destination), activeSidebarEntry?.id, mobileOpen].join('|'),
    isRail: sidebarRail,
    syncKey: [
      me?.userId || '',
      workspaceReady,
      screen,
      portalPage,
      internshipSection,
      menus.length,
      portalSide || '',
      sidebarRail,
      portalUnreadCount,
    ].join('|'),
  });

  useEffect(() => {
    if (!sidebarRail) setRailTip(null);
  }, [sidebarRail]);

  const updateRailTipFromTarget = (target: EventTarget | null) => {
    if (!sidebarRail || !sidebar.current) {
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
    if (!portalSide&&!commonUnreadActive.current) setPortalUnreadCount(0);
  }, [portalSide, me?.userId]);

  useEffect(() => {
    const onUnread = (event: Event) => {
      if(event.type==='bridora:notification-center-count')commonUnreadActive.current=true;
      else if(commonUnreadActive.current)return;
      const next = Number((event as CustomEvent<number>).detail);
      setPortalUnreadCount(Number.isFinite(next) && next > 0 ? next : 0);
    };
    window.addEventListener('bridora:portal-unread', onUnread);
    window.addEventListener('bridora:notification-center-count',onUnread);
    return () => {window.removeEventListener('bridora:portal-unread', onUnread);window.removeEventListener('bridora:notification-center-count',onUnread);};
  }, []);

  useEffect(() => {
    const authTitles: Record<string, string> = { login: 'Đăng nhập', forgot: 'Quên mật khẩu', reset: 'Đặt lại mật khẩu', activate: 'Kích hoạt tài khoản' };
    document.title = (me ? screenTitle : authTitles[authScreen] || 'Không gian kết nối') + ' | UT.Bridora';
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
      if (!viewerRef.current) return;
      requestedDestination.current = destinationRef.current;
      router.go({kind:'auth',auth:'login'},{replace:true,guard:false});
      setJustSignedIn(false); setJustSignedOut(false); setMe(null); setGrants([]); setMobileOpen(false);
      setSidebarCollapsed(false); setPortalUnreadCount(0);
      setInternshipKind(null);
      setSessionMessage('Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.');
    };
    const onNavigate = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      const next=target?screenDestination(destinationRef.current,target):null;
      if (next && router.go(next)) setMobileOpen(false);
    };
    window.addEventListener('session-expired', expired);
    window.addEventListener('bridora:navigate', onNavigate);
    return () => { active = false; window.removeEventListener('session-expired', expired); window.removeEventListener('bridora:navigate', onNavigate); };
  }, []);

  useEffect(()=>{
    if(!me && route.kind==='workspace')requestedDestination.current=route;
    if(initializing)return;
    if(me && route.kind==='auth' && route.communityReview){
      window.location.replace('/mang-luoi-doi-tac?viet-danh-gia=1#danh-gia');
      return;
    }
    if(route.kind==='home' || me && route.kind==='auth' && !mailAction)
      router.go(me?sessionLanding(me,grants):{kind:'auth',auth:'login'},{replace:true,guard:false});
  },[initializing,me,grants,route,mailAction,router.go]);
  useEffect(()=>{
    if(screen==='internship' && internshipKind==='MENTOR' && internshipSection!=='overview')
      router.go(view('internship',{section:'overview'}),{replace:true,guard:false});
  },[screen,internshipKind,internshipSection,router.go]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [screen, portalPage, internshipSection, caseId, destination.detailId, me?.userId]);
  useEffect(()=>{setMobileOpen(false);},[route]);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 901px)');
    const changed = () => {
      setDesktopSidebar(media.matches);
      if (media.matches) setMobileOpen(false);
    };
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const controls = () => Array.from(sidebar.current?.querySelectorAll<HTMLButtonElement | HTMLAnchorElement | HTMLSelectElement>('button:not(:disabled), a[href], select:not(:disabled)') || [])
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


  const goNavigationRoute = (next:ViewRoute) => {
    if(router.go(next,{preserveMeeting:true})){if(next.screen!=='organizations')setOrganizationForm(null);setMobileOpen(false);}
  };
  const navigate = (next:string) => {
    const target=screenDestination(destination,next);
    if(target && router.go(target,{preserveMeeting:true})){
      if(next!=='organizations')setOrganizationForm(null);setMobileOpen(false);
    }
  };
  const navigatePortal = (next:PortalPage) => {
    const target=portalDestination(destination,portalEntry,next);
    if(target && router.go(target,{preserveMeeting:true}))setMobileOpen(false);
  };
  const navigateInternship=(next:HrSection)=>{
    if(router.go(view('internship',{section:next}),{preserveMeeting:true})){setMobileOpen(false);}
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
  const signOut = async () => {
    if (!canLeaveDemand()) return;
    await logout();resumeSession(); generation.current += 1;
    setJustSignedIn(false); setJustSignedOut(true); setMe(null); setGrants([]); setContext('0'); setMobileOpen(false); setSidebarCollapsed(false); setPortalUnreadCount(0); requestedDestination.current=null;setToken('');
    setInternshipKind(null);
    setSessionMessage(''); router.go({kind:'auth',auth:'login'},{replace:true,guard:false});
  };
  useEffect(() => {
    const onLogout = () => { void action.run(signOut); };
    window.addEventListener('bridora:logout', onLogout);
    return () => window.removeEventListener('bridora:logout', onLogout);
  });
  const signedIn = async (user: Me) => {
    if(route.kind==='auth' && route.communityReview){
      window.location.replace('/mang-luoi-doi-tac?viet-danh-gia=1#danh-gia');
      return;
    }
    const effective = await api<Grant[]>('/auth/me/permissions');
    const primary = await api<{content:{effective:boolean;kind:string}[]}>('/organization-mandates?size=100').catch(()=>({content:[]}));
    generation.current += 1;
    setJustSignedOut(false); setJustSignedIn(true);
    setGrants(effective); setMe(user);
    setInternshipKind(null);
    const businessAudiences=availableAudiences(user,effective).filter(a=>a!=='personal');
    router.go(route.kind==='workspace'?route:requestedDestination.current || (businessAudiences.length>1?view('account'):businessAudiences.length===0&&primary.content.some(m=>m.effective)?view('organization-operations'):sessionLanding(user,effective)),{replace:true,guard:false});
    requestedDestination.current=null;setContext('0');setSessionMessage('');
  };
  const navigateAuth = (next:string) => { if(['login','forgot','reset','activate'].includes(next) && router.go({kind:'auth',auth:next as 'login'|'forgot'|'reset'|'activate'})){setJustSignedOut(false);action.setMessage('');setSessionMessage('');} };

  if (initializing || route.kind==='home' || me && route.kind==='auth' && !mailAction) return <StartupScreen />;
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
    <button className="text-button full" disabled={action.busy} onClick={() => { setToken(''); router.go(view('account'),{replace:true,guard:false}); }}>Về tài khoản của tôi</button>
  </AuthLayout>;

  return <div className={'workspace navigation-v2' + (studentShell ? ' workspace-student' : '') + (adminShell ? ' workspace-admin' : '') + (t5Shell ? ' workspace-t5' : '') + (partnerShell ? ' workspace-partner' : '') + (headerSide ? ' workspace-role-portal' : '') + (portalScreen ? ' workspace-t5-portal' : auxiliarySide ? ' workspace-t5-chrome' : '') + (internshipShell ? ' workspace-t5-internship' : '') + (nativeInternship ? ' workspace-native-t3' : '') + ((t5Shell && !portalScreen && !nativeInternship) || partnerShell || internshipMotion ? ' has-workspace-motion' : '') + (sidebarRail ? ' is-rail' : '') + (justSignedIn ? ' is-just-signed-in' : '')}>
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
      <div className="sidebar-brand"><a href={routeHref(audienceHome(navigation.audience,menus.some(n=>n.id==='demands')))} aria-label="UT.Bridora trang chủ">{adminShell ? <span className="admin-brand"><span>U</span><span><b>UT.BRIDORA</b><small>Quản trị hệ thống</small></span></span> : <Brand inverse={t5Shell || studentShell || partnerShell} />}</a>
        <button className="btn-icon sidebar-close" aria-label="Đóng menu điều hướng" onClick={() => setMobileOpen(false)}><Icon name="close" /></button></div>
      <button
        type="button"
        className="u417-rail-toggle"
        aria-expanded={!sidebarRail}
        aria-controls="main-navigation"
        aria-label={sidebarRail ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
        title={sidebarRail ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
        onClick={() => setSidebarCollapsed(prev => !prev)}
      >
        <Icon name="chevron-left" size={15} />
      </button>
      <nav aria-label="Điều hướng chính" onKeyDown={onNavKeyDown}>
        <div className="u417-nav-track" ref={navTrack}>
        <WorkspaceNavigation groups={navigation.model.groups} route={destination} collapsed={sidebarRail}
          variant={internshipShell ? 'internship' : navigation.audience}
          expand={()=>setSidebarCollapsed(false)} go={goNavigationRoute}/>
        <span className="u417-ind" aria-hidden="true" />
        </div>
      </nav>
      {internshipShell && (
        <div className="internship-sidebar-role-badge" aria-hidden="true">
          <strong>DOANH NGHIỆP · {hrMentorBadge}</strong>
          <span>{hrMentorKicker}</span>
        </div>
      )}
      <NavigationScopeStatus navigation={navigation}/>
      <div className="sidebar-bottom">
        <div className="sidebar-user"><span className="avatar" title={displayName}>{initials(displayName)}</span><div><b>{displayName}</b>{displayIdentity && <small>MSSV: {displayIdentity.studentCode}</small>}</div></div>
      </div>
      {!t5Shell && !adminShell && !studentShell && <p className="sidebar-caption">Nhà trường · Doanh nghiệp · Sinh viên</p>}
      {sidebarRail && railTip && (
        <div className="u417-rail-tip" aria-hidden="true" style={{ top: railTip.top }}>
          {railTip.label}
        </div>
      )}
    </aside>

    <div className="workspace-main">
      <header className={'topbar' + (labeledTopbar ? ' workspace-topbar' : '') + (t5Shell && (!nativeInternship || auxiliarySide) ? ` is-portal-topbar is-${headerSide || 'internship'}-topbar` : '')
        + (screen === 'internship' ? ' t3-topbar' : '')}>
        {screen === 'internship' ? <><button className="btn-icon menu-toggle t3-topbar-menu" ref={menuButton}
          aria-label="Mở menu điều hướng" aria-expanded={mobileOpen} aria-controls="main-navigation"
          onClick={() => setMobileOpen(previous => !previous)}><Icon name="menu" /></button>
          <div className="t3-topbar-slot" ref={setInternshipTopbar} /></>
        : <div className="topbar-location"><button className="btn-icon menu-toggle" ref={menuButton} aria-label="Mở menu điều hướng"
          aria-expanded={mobileOpen} aria-controls="main-navigation" onClick={() => setMobileOpen(previous => !previous)}><Icon name="menu" /></button>
          {labeledTopbar ? <div className="topbar-heading"><p className="topbar-kicker">{headerSide ? headerSide === 'school' ? 'KHÔNG GIAN NHÀ TRƯỜNG' : 'KHÔNG GIAN DOANH NGHIỆP' : pageKicker}</p><h1 className="topbar-title" ref={heading} tabIndex={-1}>{screenTitle}</h1></div>
            : adminShell ? <div className="admin-location"><small>CỔNG QUẢN TRỊ HỆ THỐNG</small><strong>{screenTitle}</strong></div>
            : internshipShell ? <div className="portal-topbar-identity"><span className="portal-organization-icon"><Icon name="briefcase" size={22} /></span><div><small>KHÔNG GIAN THỰC TẬP · {hrMentorBadge}</small><strong>{screenTitle}</strong></div></div>
            : <><span className="topbar-home"><Icon name="layers" size={17} />Không gian làm việc</span><Icon name="chevron-right" size={14} /><span className="topbar-current">{screenTitle}</span></>}</div>}
        {screen !== 'internship' && <div className="topbar-right"><NavigationActions navigation={navigation} me={me} studentIdentity={displayIdentity} go={goNavigationRoute} changePassword={()=>setPasswordChangeOpen(true)} workflowUnread={portalScreen ? portalUnreadCount : undefined}
          logout={()=>void action.run(signOut)} busy={action.busy}/></div>}

      </header>
      <main className="content" id="main-content" ref={adminShell ? adminSurface : workspaceSurface}>
        {auxiliarySide && auxiliaryOrg && (() => {
          const mandateState = navigation.sources.mandates.state;
          const hasMandate = mandateState === 'ready' && navigation.sources.mandates.data.some(m =>
            m.subjectUserId === me.userId &&
            m.organizationId === auxiliaryOrg &&
            m.state === 'ACTIVE' &&
            m.effective &&
            m.permissionCeiling.includes('partner:directory:read')
          );
          return <PortalAuxiliaryChrome key={me.userId + ':' + auxiliarySide + ':' + auxiliaryOrg}
            org={auxiliaryOrg} side={auxiliarySide} viewerId={me.userId} termId={destination.termId}
            fullDirectory={hasMandate}
            logoOnly={!hasMandate}
            deferProfile={mandateState === 'loading'}
            organizationOptions={screen === 'partner-discovery' ? portalOrganizations : undefined}
            onOrganizationChange={org => setPortalOrganization({ viewer: me.userId, side: auxiliarySide, org })} />;
        })()}
        {screen !== 'internship' && !auxiliarySide && !(studentShell && screen === 'evaluations') && (!studentShell && !portalSide || nativeInternship) && <div key={portalScreen ? 'portal-hdr' : 'hdr:' + screen} className="page-header"><div><p className="section-kicker">{nativeInternship ? 'QUẢN LÝ THỰC TẬP' : (screen.startsWith('partner-') && screen !== 'partner-campaigns' || screen.startsWith('network-') && screen !== 'network-case-admin') ? 'MẠNG LƯỚI ĐỐI TÁC' : screen === 'screening' ? 'TUYỂN CHỌN' : screen === 'freelance' ? 'CÔNG VIỆC FREELANCE'
              : screen === 'onboarding' ? 'ĐĂNG KÝ TỔ CHỨC' : screen === 'account' ? 'KHÔNG GIAN CÁ NHÂN' : screen === 'demands' || screen === 'school' ? current.title : current.group === 'student' ? 'KHÔNG GIAN SINH VIÊN' : 'QUẢN TRỊ NỀN TẢNG'}</p>
          <h1 ref={heading} tabIndex={-1}>{nativeInternship ? screenTitle : current.title}</h1><p className="page-description">{current.description}</p></div>
          <span className="workspace-label"><span className="live-dot" />UT.Bridora</span></div>}
        <Notice message={action.message} tone={action.error ? 'error' : 'info'} />
        <EnterpriseAssignmentNotice navigation={navigation} route={destination} go={goNavigationRoute}/>
        {navigation.audience==='personal'&&navigation.available.length>2&&<Notice message="Bạn có nhiều vai trò. Mở menu tài khoản ở góc trên, chọn vai trò cần làm việc."/>}
        <ContextualNavigation items={navigation.model.contextual} route={destination} go={goNavigationRoute}/>
        <WorkspaceRouteContent key={me.userId}>
        {enterpriseLanding&&navigation.enterpriseEntry!=='portal' ? <section className="panel stack" aria-label="Mở không gian thực tập">
          {navigation.enterpriseEntry==='error'?<><p role="alert">Chưa xác định được phân công làm việc. Hãy tải lại phạm vi.</p><button type="button" onClick={navigation.refresh}>Kiểm tra lại phân công</button></>
            :entryGuarded?<><p>Nội dung chưa lưu đang giữ trang hiện tại. Hãy lưu hoặc bỏ thay đổi trước khi mở phân công.</p><button type="button" onClick={()=>router.go(view('internship',{section:'overview'}))}>Mở bộ chọn phân công</button></>
            :<p role="status">Đang mở không gian HR / Mentor…</p>}
        </section> : portalScreen && menus.some(item => item.id === screen) ? (
          screen === 'demands'
            ? <DemandWorkspace key={me.userId} grants={grants} page={portalPage} onNavigate={navigatePortal} viewerId={me.userId} user={{ displayName: me.displayName, email: me.email }} />
            : <SchoolWorkspace key={me.userId} grants={grants} page={portalPage} onNavigate={navigatePortal} viewerId={me.userId} user={{ displayName: me.displayName, email: me.email }} />
        ) : (
          <div key={screen} className={'app-page-stage' + (!adminShell && !studentShell && portalSide === 'school' && (screen === 'delegations' || screen === 'taxonomy') ? ' school-portal-subview' : '')}>
            {screen === 'account' && me.memberships.some(m => m.role === 'ENTERPRISE') && !grants.some(canAuthorDemands) && !internshipShell
              && <Notice message="Tài khoản có vai trò doanh nghiệp nhưng chưa được cấp quyền quản lý nhu cầu. Nhờ quản trị viên kiểm tra trạng thái xác minh tổ chức và liên kết vai trò." />}
            {route.kind==='not-found' ? <section className="panel"><EmptyState icon="alert" title="Không tìm thấy trang" description="Chọn một chức năng trong menu để tiếp tục." /></section> : !['conversation','screening','freelance'].includes(screen) && !menus.some(item => item.id === screen) ? <section className="panel"><EmptyState icon="lock" title="Không có quyền truy cập" description="Chọn một chức năng trong menu để tiếp tục." /></section>
              : ['assignment-management','delegations','evaluations','internship-operations','organization-operations'].includes(screen)&&navigation.audience==='personal' ? <EmptyState title="Chọn vai trò làm việc" description="Mở menu tài khoản ở góc trên và chọn vai trò trước khi mở nghiệp vụ này."/>
              : screen.startsWith('network-') ? <PartnerNetworkWorkspace key={me.userId+screen+navigation.audience} me={me} navigationManaged audience={navigation.audience}/>
              : screen.startsWith('partner-') ? <PartnerWorkspace key={me.userId+screen+navigation.audience} me={me} navigationManaged audience={navigation.audience}/>
              : screen === 'community-reviews-admin' ? <CommunityReviewModeration/>
              : screen === 'public-articles-admin' ? <PublicArticlesAdmin/>
              : screen === 'conversation' ? <GroupChat key={me.userId+destination.ownerId} userId={me.userId} viewerName={me.displayName} groupId={destination.ownerId} ownerType={destination.ownerType}/>
              : screen === 'freelance' ? <FreelanceWorkspace key={me.userId} userId={me.userId} initialRecordId={destination.recordId} initialResourceType={destination.resourceType} mailAllowed={grants.some(g=>g.role==='ADMIN'&&g.organizationId===null&&g.permissions.includes('DELIVERY_OPERATE'))}/>
              : screen === 'delivery-operations' ? <FreelanceWorkspace key={'mail:'+me.userId} userId={me.userId} mailOnly/>
              : screen === 'screening' ? <ScreeningWorkspace grants={grants} key={me.userId+':'+(destination.cooperationId||'')+':'+(destination.planId||'')} userId={me.userId} initialCaseId={destination.recordId} initialCooperationId={destination.cooperationId} initialPlanId={destination.planId}/>
              : screen === 'onboarding' ? <OrganizationOnboarding key={me.userId} me={me}/>
              : screen === 'organization-review' ? <OrganizationReviewWorkspace key={me.userId} me={me} permissions={permissions}/>
              : screen === 'organization-operations' ? <OrganizationOperationWorkspace key={me.userId+navigation.audience} me={me} audience={navigation.audience}/>
              : screen === 'organization-nominations' ? <OrganizationConsents key={me.userId} me={me} nominations/>
              : screen === 'organization-invitations' ? <OrganizationConsents key={me.userId} me={me}/>
              : screen === 'organization-governance' ? <OrganizationGovernanceWorkspace key={me.userId} me={me}/>
              : screen === 'organization-lifecycle' ? <OrganizationLifecycleWorkspace key={me.userId} me={me}/>
              : screen === 'admin-overview' ? <AdminOverview permissions={permissions} navigate={navigate} />
              : screen === 'users' ? <UserManagement me={me} permissions={permissions} invite={() => { navigate('organizations'); setOrganizationForm('invite'); }} />
              : screen === 'organizations' ? <OrganizationManagement permissions={permissions} initialForm={organizationForm} />
              : ['audit','matching-statistics'].includes(screen) ? <section className="stack">
                <nav className="button-row" aria-label="Nhật ký và thống kê">
                  {menus.some(item=>item.id==='audit')&&<button type="button" className={screen==='audit'?'':'secondary'} aria-current={screen==='audit'?'page':undefined} onClick={()=>navigate('audit')}>Nhật ký hệ thống</button>}
                  {menus.some(item=>item.id==='matching-statistics')&&<button type="button" className={screen==='matching-statistics'?'':'secondary'} aria-current={screen==='matching-statistics'?'page':undefined} onClick={()=>navigate('matching-statistics')}>Thống kê Matching</button>}
                </nav>
                {screen==='matching-statistics'?<MatchingStatistics key={me.userId}/>:<AuditViewer permissions={permissions}/>}
              </section>
              : screen === 'delegations' ? <SchoolDelegations key={me.userId+navigation.audience} grants={spaceGrants} />
              : screen === 'school-preferences' ? <SchoolPreferenceReview key={me.userId} />
              : screen === 'sent-mentor-invitations' ? <SentMentorInvitations key={me.userId} me={me} grants={grants} />
              : screen === 'assignment-management' ? <AssignmentManagementPage key={me.userId+navigation.audience} audience={navigation.audience} />
              : screen === 'permission-management' ? <PermissionManagement key={me.userId} area={destination.permissionArea}/>
              : screen === 'internship-case' ? <CaseEntry key={me.userId + caseId + (destination.followup || '')} caseId={caseId} me={me} grants={grants} />
              : screen === 'school-internship-cases' ? <SchoolCaseLookup key={me.userId+':'+auxiliaryOrg} grants={grants} userId={me.userId} organizationId={auxiliaryOrg||undefined} />
              : screen === 'evaluations' ? <EvaluationsPage key={me.userId+navigation.audience} me={me} grants={spaceGrants} initialAssignmentId={navigation.audience==='enterprise'?navigation.selectedAssignmentId:undefined} onAssignmentChange={navigation.audience==='enterprise'?navigation.selectAssignment:undefined}/>
              : screen === 'internship-operations' ? <OperationsPage key={me.userId+navigation.audience} me={me} grants={spaceGrants} initialAssignmentId={navigation.audience==='enterprise'?navigation.selectedAssignmentId:undefined} onAssignmentChange={navigation.audience==='enterprise'?navigation.selectAssignment:undefined}/>
              : screen === 'internship' ? <InternshipWorkspace key={me.userId} me={me} grants={grants} topbarTarget={internshipTopbar} pageTitle={screenTitle} headingRef={heading}
                  accountMenu={<NavigationActions navigation={navigation} me={me} studentIdentity={displayIdentity} go={goNavigationRoute} changePassword={()=>setPasswordChangeOpen(true)} logout={()=>void action.run(signOut)} busy={action.busy}/>}
                  selectedAssignmentId={navigation.selectedAssignmentId} onAssignmentChange={navigation.selectAssignment} onRefreshAssignments={navigation.refresh}
                  section={internshipSection} onKindChange={kind => {
                    setInternshipKind(kind);
                  }} onSectionChange={navigateInternship} />
              : screen === 'student-overview' ? <StudentOverviewPage me={me} schools={schools} academicIdentity={displayIdentity} onIdentityTermChange={studentDisplay.selectTerm} openProfile={() => navigate('student-profile')}
                openInvitations={() => navigate('student-invitations')} openTasks={() => navigate('student-tasks')} openOpportunities={() => navigate('student-opportunities')} />
              : screen === 'student-profile' ? <MyProfilePage me={me} schools={schools} onIdentityTermChange={studentDisplay.selectTerm} />
              : screen === 'student-capability' ? <CapabilityPage key={me.userId} me={me} schools={schools} />
              : screen === 'student-opportunities' ? <OpportunitiesPage schools={schools} openPreferences={() => setStudentTab('preferences')} />
              : screen === 'student-invitations' ? <InvitationsPreferencesPage tab={studentTab} setTab={setStudentTab} />
              : screen === 'student-internship' ? (dataflowPreview
                  ? <DataflowPage key={me.userId} me={me} />
                  : <MyInternshipPage key={me.userId} me={me} go={goNavigationRoute} />)
              : screen === 'student-tasks' ? <InternshipTasksPage key={me.userId} me={me} />
              : screen === 'student-reports' ? <ReportsResultsPage key={me.userId} me={me} />
              : screen === 'mentor-invitations' ? <MentorInvitations />
              // DEV08 hiển thị mô-đun danh mục kỹ năng trong khung ứng dụng hiện có để người kiểm thử bắt đầu kiểm tra giao diện.
              : screen === 'taxonomy' ? <SkillTaxonomy />
              : <AccountOverview me={me} grants={grants} context={context} setContext={setContext} schoolCapabilities={navigation.sources.schoolCapabilities}
                signedOut={() => { generation.current += 1; setJustSignedIn(false); setJustSignedOut(false); setMe(null); setGrants([]); setSessionMessage('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.'); }} />}
            {screen==='account'&&(adminShell||['school','enterprise','student'].includes(navigation.audience))&&<details className={'panel account-personal-links'+(adminShell?' admin-personal-links':'')}>
              <summary>{['school','enterprise'].includes(navigation.audience)?'Lời mời, hồ sơ và hỗ trợ cá nhân':'Lời mời và hồ sơ cá nhân'}</summary>
              <p>Mở khi cần xử lý lời mời hoặc theo dõi hồ sơ đăng ký của bạn.</p>
              <div className="button-row">{navigation.model.personal.filter(n=>n.route&&['organization-nominations','organization-invitations','onboarding','mentor-invitations',...(['school','enterprise'].includes(navigation.audience)?['network-cases']:[])].includes(n.screen)).map(n=><button type="button" className="secondary" key={n.id} disabled={['loading','error'].includes(n.status)} onClick={()=>n.route&&goNavigationRoute(n.route)}>{n.title}</button>)}</div>
            </details>}
          </div>
        )}
        </WorkspaceRouteContent>
      </main>
      {passwordChangeOpen&&<PasswordChangeDialog user={me} onClose={()=>{
        setPasswordChangeOpen(false);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.topbar .workspace-account-trigger')?.focus());
      }} signedOut={()=>{
        setPasswordChangeOpen(false);generation.current+=1;setJustSignedIn(false);setJustSignedOut(false);setMe(null);setGrants([]);setSessionMessage('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
      }}/>}
      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="app-footer-brand">© {new Date().getFullYear()} UT.Bridora</span>
          <span>Kết nối giáo dục với cơ hội nghề nghiệp.</span>
        </div>
      </footer>
    </div>
    <PortalAssistant key={me.userId} audience={navigation.audience} subRole={navigation.context.internshipKind ?? internshipKind ?? undefined} contextAssignmentId={navigation.selectedAssignmentId || undefined} currentScreen={!portalScreen && portalSide ? portalSide + ':' + screen : screen} />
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
  return <a href="/" className="auth-brand" aria-label="UT.Bridora trang chủ">
    <span className="auth-monogram" aria-hidden="true">U</span>
    <span><b>UT.BRIDORA</b><small>Kết nối thực tập</small></span>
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
          <div className="connection-center">UT.Bridora</div>
          <div className="connection-node node-school"><span><Icon name="university" size={22} /></span><b>Nhà trường</b></div>
          <div className="connection-node node-enterprise"><span><Icon name="briefcase" size={22} /></span><b>Doanh nghiệp</b></div>
          </div>
        </div>
        <p className="auth-protected"><span />KẾT NỐI ĐƯỢC BẢO VỆ</p>
      </div>
      <p className="auth-story-footer">UT.BRIDORA / UNIVERSITY • INDUSTRY</p>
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
        <p className="auth-copyright">UT.Bridora · Cổng truy cập chính thức</p>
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

function AccountOverview({me,grants,context,setContext,signedOut,schoolCapabilities}:{me:Me;grants:Grant[];context:string;setContext:(value:string)=>void;signedOut:()=>void;schoolCapabilities:Source<SchoolCapability[]>}){
 const [passwordOpen,setPasswordOpen]=useState(false);
 const member=me.memberships[Number(context)],now=Date.now();
 const delegated=schoolCapabilities.state==='ready'?schoolCapabilities.data.filter(cap=>cap.schoolOrgId===member?.organizationId
   &&Date.parse(cap.validFrom)<=now&&now<Date.parse(cap.validUntil)):[];
 const delegatedCodes=[...new Set(delegated.map(cap=>cap.permissionCode))].sort();
 return <><RichAccountOverview me={me} grants={grants} context={context} setContext={setContext} onChangePassword={()=>setPasswordOpen(true)}/>
 {member?.role==='SCHOOL_STAFF'&&<section className="panel delegated-permissions"><h3>Quyền nghiệp vụ được ủy nhiệm</h3>
   {schoolCapabilities.state==='loading'?<p role="status">Đang kiểm tra ủy nhiệm hiện hành…</p>:schoolCapabilities.state==='error'?<p role="alert">Chưa kiểm tra được ủy nhiệm. Tải lại phạm vi để thử lại.</p>
     :delegatedCodes.length?<><p>{delegatedCodes.length} quyền có hiệu lực tại ít nhất một kỳ của trường đang xem.</p><ul className="permissions">{delegatedCodes.map(code=><li key={code}>{permissionNames[code]||code}</li>)}</ul>
       <details><summary>Phạm vi cán bộ do trường xác nhận</summary><ul>{delegated.map((cap,index)=><li key={index}>{permissionNames[cap.permissionCode]||cap.permissionCode} · {cap.termCode||'Kỳ được phân công'} · {new Date(cap.validUntil).toLocaleString('vi-VN')}</li>)}</ul></details></>
     :<p>Chưa có ủy nhiệm nghiệp vụ còn hiệu lực tại trường đang xem.</p>}
   {schoolCapabilities.state==='ready'&&!delegatedCodes.includes('schoolRosterImport:manage')&&<p className="notice" role="note">
     Chức năng Danh sách và kích hoạt cần quyền “Nhập danh sách sinh viên” được ủy nhiệm theo kỳ.
     Tài khoản này chưa có quyền đó. Người quản lý ủy nhiệm của trường cần cấp phạm vi trước khi chức năng được mở.
   </p>}
 </section>}
 {passwordOpen&&<PasswordChangeDialog user={me} onClose={()=>setPasswordOpen(false)} signedOut={signedOut}/>}</>;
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
    activate: 'Hoàn tất thông tin để bắt đầu sử dụng UT.Bridora.'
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

function PasswordForm({ signedOut }: { signedOut: () => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const submitting = useRef(false);
  const action = useAction();
  return <form className="password-form" aria-busy={action.busy} onSubmit={event => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    void action.run(async () => {
      try {
        if (next !== confirm) throw new Error('Mật khẩu xác nhận chưa khớp.');
        if ([...next].length < 12 || new TextEncoder().encode(next).length > 72) throw new Error('Mật khẩu cần ít nhất 12 ký tự, tối đa 72 byte UTF-8.');
        await send('/auth/password/change', 'POST', { currentPassword: current, newPassword: next });
        setCurrent(''); setNext(''); setConfirm(''); signedOut();
      } finally { submitting.current = false; }
    });
  }}>
    <span className="password-panel-icon"><Icon name="lock" size={23} /></span><p className="section-kicker">BẢO MẬT TÀI KHOẢN</p><h2>Đổi mật khẩu</h2>
    <p className="section-description">Sau khi cập nhật, bạn cần đăng nhập lại trên các thiết bị.</p>
    <Field label="Mật khẩu hiện tại" type="password" value={current} onChange={setCurrent} autoComplete="current-password" placeholder="Nhập mật khẩu hiện tại" disabled={action.busy} />
    <Field label="Mật khẩu mới" type="password" value={next} onChange={setNext} autoComplete="new-password" placeholder="Tạo mật khẩu mới" hint="Ít nhất 12 ký tự, tối đa 72 byte UTF-8." disabled={action.busy} />
    <Field label="Xác nhận mật khẩu" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Nhập lại mật khẩu mới" disabled={action.busy} />
    <Notice message={action.message} tone={action.error ? 'error' : 'success'} />
    <button className="full" disabled={action.busy}>{action.busy ? <span className="spinner spinner-light" /> : <Icon name="key" size={17} />}Cập nhật mật khẩu</button>
  </form>;
}
