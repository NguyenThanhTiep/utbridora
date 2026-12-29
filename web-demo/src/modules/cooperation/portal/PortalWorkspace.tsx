import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useViewRouting } from '../../../routing/BrowserRouting';
import { EmptyState, Icon, Notice } from '../../../components';
import { ScopedDemands } from '../demand/ScopedDemands';
import { canLeaveDemand } from '../navigation';
import { CooperationFlows, VerificationFlows } from '../WorkflowViews';
import { PortalDashboard } from '../PortalDashboards';
import { StudentRosterPanel } from './StudentRosterPanel';
import { usePortalData, usePortalRefresh } from './data';
import { ApprovedCooperations } from './ApprovedCooperations';
import { ProtectedStatistics } from './ProtectedStatistics';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { OverviewNotifications } from './OverviewNotifications';
import { NotificationScopeFields } from '../notifications/NotificationScopeFields';
import { useNotifications } from '../notifications/useNotifications';
import {useNotificationCenter} from '../../notifications/NotificationHub';
import type { PortalNotification, NotificationTarget } from '../notifications/notificationService';
import { pagesFor, type PortalPage, type PortalSide } from './navigation';
import { usePortalOrganizations } from './usePortalOrganizations';
import type { Grant } from '../../../api';
import { MatchingWorkspace } from '../../matching/MatchingWorkspace';
import { useSurfaceSpotlight } from '../../../ui/useSurfaceSpotlight';
import { portalSpotlightTargets } from '../../../ui/workspaceSurfaces';
import { PortalPageHeader } from './PortalPageHeader';
import { PortalChrome } from './PortalChrome';
import { SchoolMatchingReport } from '../reports/SchoolMatchingReport';
import './portal.css';
import './features.css';
import '../notifications/notifications.css';
import { useContextBarCollapsed } from './useContextBarCollapsed';
import './motion.css';
import './school-layout.css';
import './enterprise-layout.css';
import './enterprise-polish.css';
import './typography.css';
import './summary-cards.css';
import './school-cooperation-layout.css';

const schoolPageMeta: Partial<Record<PortalPage, { kicker: string; subtitle: string }>> = {
  students: { kicker: 'QUẢN LÝ SINH VIÊN', subtitle: 'Nhập danh sách theo kỳ, đối soát dữ liệu hợp lệ và theo dõi kích hoạt tài khoản.' },
  verifications: { kicker: 'QUẢN LÝ NHÀ TRƯỜNG', subtitle: 'Kiểm tra hồ sơ xác minh doanh nghiệp và xử lý yêu cầu' },
  cooperations: { kicker: 'QUẢN LÝ NHÀ TRƯỜNG', subtitle: 'Xét duyệt đề nghị hợp tác thực tập.' },
  matching: { kicker: 'SÀNG LỌC và CHẤM ĐIỂM', subtitle: 'Phân tích mức độ khớp tiêu chí và kỹ năng của sinh viên trước khi đề xuất.' },
  proposals: { kicker: 'ĐIỀU PHỐI ỨNG VIÊN', subtitle: 'Xét điều kiện thực tập, lập danh sách đề xuất, gửi lời mời và chia sẻ hồ sơ.' },
  placements: { kicker: 'QUẢN LÝ NHÀ TRƯỜNG', subtitle: 'Phê duyệt tiếp nhận và theo dõi thực tập.' },
  notifications: { kicker: 'QUẢN LÝ NHÀ TRƯỜNG', subtitle: 'Theo dõi cập nhật và hồ sơ cần xử lý.' },
  reports: { kicker: 'BÁO CÁO NHÀ TRƯỜNG', subtitle: 'Tổng hợp kết quả đối chiếu theo trường, kỳ và nhu cầu; xuất báo cáo CSV.' },
};

const enterprisePageMeta: Partial<Record<PortalPage, { kicker: string; subtitle: string }>> = {
  verifications: { kicker: 'CỔNG DOANH NGHIỆP', subtitle: 'Gửi hồ sơ và theo dõi kết quả xét duyệt của từng trường.' },
  demands: { kicker: 'CỔNG DOANH NGHIỆP', subtitle: 'Tạo, chỉnh sửa bản nháp nhu cầu tuyển dụng và gửi đề nghị hợp tác.' },
  statistics: { kicker: 'THỐNG KÊ ĐƯỢC BẢO VỆ', subtitle: 'Theo dõi số lượng ứng viên phù hợp, bảo đảm quyền riêng tư của sinh viên.' },
  cooperations: { kicker: 'CỔNG DOANH NGHIỆP', subtitle: 'Theo dõi đề nghị hợp tác và phản hồi từ nhà trường.' },
  proposals: { kicker: 'ĐIỀU PHỐI ỨNG VIÊN', subtitle: 'Xem hồ sơ ứng viên được chia sẻ theo từng hợp tác đã duyệt và phản hồi tiếp nhận.' },
  placements: { kicker: 'THỰC TẬP và BÀN GIAO', subtitle: 'Theo dõi sinh viên được tiếp nhận và tiến độ thực tập.' },
  notifications: { kicker: 'TRUNG TÂM THÔNG BÁO', subtitle: 'Theo dõi cập nhật hồ sơ xác minh, hợp tác, ứng viên và tiếp nhận thực tập.' },
};

export function PortalWorkspace({ organizations, side, page, navigate, viewerId, grants = [] }: {
  organizations: string[]; side: PortalSide; page: PortalPage; navigate: (page: PortalPage) => void; viewerId: string; grants?: Grant[];
  user?: { displayName: string; email?: string };
}) {
  const [selected, setSelected] = useState(organizations[0] || '');
  const [orgLogo, setOrgLogo] = useState<{ org: string; name: string; url: string } | null>(null);
  const routing=useViewRouting(side==='school'?'school':'demands');
  const requested=routing?.route.orgId;
  const scope = requested ? organizations.includes(requested)?requested:undefined : organizations.includes(selected) ? selected : organizations[0];
  const surface = useSurfaceSpotlight<HTMLDivElement>(!!scope, portalSpotlightTargets, 'portal');
  const id = useId();
  const organizationNames = usePortalOrganizations(viewerId, side, organizations);
  if (!scope) return <section className="panel"><EmptyState icon="lock" title="Chưa có quyền truy cập"
    description={requested?'Tổ chức trong đường dẫn không thuộc phạm vi được cấp. Chọn lại chức năng hoặc sửa đường dẫn.':'Bạn cần vai trò và phạm vi tổ chức được cấp để sử dụng cổng này.'} /></section>;
  const activeLogo = orgLogo?.org === scope ? orgLogo : null;
  return <div className={'cooperation-workspace portal-workspace has-portal-motion is-' + side} ref={surface}>
    <ScopedPortal key={scope + side} org={scope} side={side} page={page} navigate={navigate} viewerId={viewerId} grants={grants}
      onLogoChange={setOrgLogo}
      organizationPicker={<div className="portal-organization-field">
        <span className={'portal-organization-icon' + (activeLogo ? ' has-logo' : '')}>
          {activeLogo ? (
            <img className="portal-organization-logo" src={activeLogo.url} alt={activeLogo.name} onError={() => setOrgLogo(null)} />
          ) : (
            <Icon name={side === 'school' ? 'graduation' : 'building'} size={22} />
          )}
        </span>
        <div className="portal-context-select"><label htmlFor={id}>{side === 'school' ? 'Nhà trường' : 'Doanh nghiệp'} đang làm việc</label>
          {organizations.length === 1 ? <output id={id} className="portal-organization-name"
            title={organizationNames.names[scope]} aria-busy={organizationNames.loading}>
            {organizationNames.names[scope] || (organizationNames.loading ? 'Đang tải tên tổ chức…' : side === 'school' ? 'Nhà trường hiện tại' : 'Doanh nghiệp hiện tại')}
          </output> : <select id={id} value={scope} title={organizationNames.names[scope] || (side === 'school' ? 'Nhà trường đang làm việc' : 'Doanh nghiệp đang làm việc')} aria-busy={organizationNames.loading}
            onChange={event => { if(canLeaveDemand()){if(routing)routing.go({...routing.route,orgId:event.target.value,schoolId:undefined,termId:undefined,recordId:undefined,cooperationId:undefined,proposalId:undefined});else setSelected(event.target.value);} }}>
            {organizations.map((org, index) => <option key={org} value={org}>
              {organizationNames.names[org] || (organizationNames.loading ? 'Đang tải tên tổ chức…' : `${side === 'school' ? 'Nhà trường' : 'Doanh nghiệp'} ${index + 1}`)}
            </option>)}
          </select>}</div>
      </div>} />
  </div>;
}

function ScopedPortal({ org, side, page, navigate, viewerId, organizationPicker, grants, onLogoChange }: {
  org: string; side: PortalSide; page: PortalPage; navigate: (page: PortalPage) => void; viewerId: string; organizationPicker: ReactNode; grants: Grant[];
  onLogoChange: (logo: { org: string; name: string; url: string } | null) => void;
}) {
  const school = side === 'school';
  const { collapsed: barCollapsed, scopeRef } = useContextBarCollapsed();
  const routing=useViewRouting(side==='school'?'school':'demands');
  const [localScope, setScope] = useState({ schoolOrgId: side === 'school' ? org : '', termId: '' });
  const requestedScope=routing?{schoolOrgId:school?org:routing.route.schoolId || '',termId:routing.route.termId || ''}:localScope;
  const { revision: dataRevision, reload: reloadData } = usePortalRefresh();
  const scope = requestedScope;
  const termId = scope.termId;
  const schoolOrgId = school ? org : scope.schoolOrgId;
  const scopeKey = org + ':' + side + ':' + schoolOrgId + ':' + termId;
  const [demandFilter, setDemandFilter] = useState<'' | 'DRAFT'>('');
  useEffect(() => { setDemandFilter(''); }, [scopeKey]);
  useEffect(() => { if (page !== 'demands') setDemandFilter(''); }, [page]);
  const data = usePortalData(org, side, termId, schoolOrgId, dataRevision);
  // Keep the overview choices independent of its selected school/term. Read only this
  // enterprise's existing, authorized records; creation forms retain their full catalog.
  const overview = !school && page === 'overview';
  const allSchoolsData = usePortalData(org, side, '', '', dataRevision, overview && !!(schoolOrgId || termId));
  const schoolSources = schoolOrgId || termId ? allSchoolsData : data;
  const relatedSchools = useMemo(() => {
    if (!overview) return undefined;
    const resources = [schoolSources.demands, schoolSources.cooperations, schoolSources.verifications];
    return {
      ids: [...new Set([
        ...schoolSources.demands.items.filter(row => !row.softDeletedAt).map(row => row.data.schoolOrgId),
        ...schoolSources.cooperations.items.map(row => row.schoolOrgId),
        ...schoolSources.verifications.items.map(row => row.data.schoolOrgId),
      ].filter((id): id is string => typeof id === 'string' && !!id))],
      loading: resources.some(resource => resource.loading),
      error: resources.map(resource => resource.error).filter(Boolean).join(' '),
    };
  }, [overview, schoolSources.demands, schoolSources.cooperations, schoolSources.verifications]);
  const [revision, setRevision] = useState(0), [localCooperationId, setLocalCooperationId] = useState('');
  const cooperationId=routing?routing.route.cooperationId || '':localCooperationId;
  const setCooperationId=(id:string)=>{if(routing)routing.go({...routing.route,orgId:org,cooperationId:id || undefined,recordId:page==='placements' && id?id:undefined,proposalId:undefined});else setLocalCooperationId(id);};
  const [localFocus, setFocus] = useState<{ key: string; target: NotificationTarget } | null>(null);
  const focus=routing?routing.route.recordId?{key:routing.route.recordId,target:{page,recordId:routing.route.recordId,cooperationId:routing.route.cooperationId,proposalId:routing.route.proposalId}}:null:localFocus;
  const notifications = useNotifications({ org, side, viewerId, ...scope }, data);
  const notificationCenter=useNotificationCenter(viewerId);
  useEffect(() => {
    if(notificationCenter?.enabled)return;
    window.dispatchEvent(new CustomEvent('bridora:portal-unread', { detail: notifications.unread }));
    return () => {
      window.dispatchEvent(new CustomEvent('bridora:portal-unread', { detail: 0 }));
    };
  }, [notifications.unread,notificationCenter?.enabled]);
  const meta = pagesFor(side).find(item => item.id === page) || pagesFor(side)[0];
  const pageMeta = page !== 'overview' ? (school ? schoolPageMeta : enterprisePageMeta)[page] : undefined;
  const changeScope = (schoolOrgId: string, selectedTermId: string) => {
    if(routing)routing.go({...routing.route,orgId:org,schoolId:school?undefined:schoolOrgId || undefined,termId:selectedTermId || undefined,recordId:undefined,cooperationId:undefined,proposalId:undefined});
    else {setScope({ schoolOrgId,termId:selectedTermId });setCooperationId('');setFocus(null);}
  };
  useEffect(() => { if (focus && focus.target.page !== page) setFocus(null); }, [page, focus]);
  const openWorkflow = (target: NotificationTarget, key: string) => {
    if(routing)routing.go({...routing.route,orgId:org,portalPage:target.page,recordId:target.recordId,cooperationId:target.cooperationId,proposalId:target.proposalId});
    else {setFocus({key,target});if(target.cooperationId)setCooperationId(target.cooperationId);navigate(target.page);}
  };
  const openNotification = (notification: PortalNotification) => {
    if (!canLeaveDemand()) return;
    notifications.markRead([notification.id]);
    openWorkflow(notification.target, notification.id);
  };
  const openTask = (target: NotificationTarget) => {
    if (canLeaveDemand()) openWorkflow(target, 'task:' + target.page + ':' + target.recordId);
  };
  const refresh = () => { if (canLeaveDemand()) { reloadData();setRevision(value => value + 1); } };
  const openVerification = () => {
    if (!canLeaveDemand()) return;
    if (routing) routing.go({ kind: 'workspace', screen: 'demands', portalPage: 'verifications', orgId: org });
    else { changeScope('', ''); navigate('verifications'); }
  };
  const pageHeader = <PortalPageHeader side={side}
      title={page === 'overview' ? school ? 'Tổng quan Nhà trường' : 'Tổng quan doanh nghiệp' : page === 'notifications' ? 'Trung tâm thông báo' : meta.title}
      breadcrumb={meta.title} kicker={pageMeta?.kicker || (school ? 'CỔNG NHÀ TRƯỜNG' : 'CỔNG DOANH NGHIỆP')}
      description={pageMeta?.subtitle || (school ? 'Theo dõi hồ sơ, nhu cầu và các bước hợp tác với nhà trường.' : 'Theo dõi nhu cầu, hợp tác và tiến độ tiếp nhận sinh viên.')}
      icon={page === 'overview' ? school ? 'graduation' : 'building' : meta.icon} />;
  const pageContent = <>
    {page === 'overview' && <PortalDashboard side={side} organizationId={org} revision={dataRevision} demands={data.demands} cooperations={data.cooperations} verifications={data.verifications} navigate={navigate} openTask={openTask} notifications={notifications} termId={termId} openDrafts={() => { setDemandFilter('DRAFT'); navigate('demands'); }} />}
    {page === 'students' && school && <StudentRosterPanel org={org} viewerId={viewerId} termId={termId} onTermChange={value => { if (canLeaveDemand()) changeScope(org, value); }} embedded />}
    {page === 'demands' && !school && <ScopedDemands key={'d:' + revision} organizationId={org} cooperations={data.cooperations} schoolOrgId={schoolOrgId} termId={termId} initialStatus={demandFilter} />}
    {page === 'statistics' && !school && <ProtectedStatistics org={org} demands={data.demands} navigate={navigate} />}
    {page === 'matching' && school && <MatchingWorkspace key={termId} organizationId={org} grants={grants} termId={termId} onOpenProposals={coopId => { setCooperationId(coopId); navigate('proposals'); }} />}
    {page === 'reports' && school && <SchoolMatchingReport org={org} termId={termId} openMatching={() => navigate('matching')} />}
    {page === 'notifications' && <NotificationCenter viewerId={viewerId} store={notifications} open={openNotification} refresh={refresh} org={org} revision={revision}
      source={routing ? routing.route.notificationTab || 'workflow' : undefined}
      changeSource={routing ? source => { routing.go({ ...routing.route, notificationTab: source === 'network' ? 'network' : undefined }, { replace: true }); } : undefined} />}
    {page === 'verifications' && <>
      {!school && <div className="enterprise-info-banner" role="note"><Icon name="shield" size={20} /><div>
        <strong>Xác minh độc lập tại từng trường</strong><p>Kết quả xác minh chỉ áp dụng tại trường đã xét duyệt hồ sơ.</p>
      </div></div>}
      <VerificationFlows key={'v:' + revision + ':' + (school ? org : scope.schoolOrgId) + ':' + (focus?.key || '')}
        org={org} school={school} schoolOrgId={school ? undefined : scope.schoolOrgId} focusId={focus?.target.recordId} />
    </>}
    {page === 'cooperations' && <>
      {!school && <Notice tone="error" message={data.demands.error} />}
      <CooperationFlows key={'c:' + revision + ':' + termId} org={org} school={school} demands={data.demands.items} includeProgress={false} focusId={focus?.target.recordId} termId={termId} schoolOrgId={schoolOrgId} />
    </>}
    {(page === 'proposals' || page === 'placements') && <>
      <ApprovedCooperations key={page + revision + ':' + termId} org={org} side={side} schoolOrgId={schoolOrgId} termId={termId}
        onTermChange={value => changeScope(schoolOrgId, value)} onSchoolChange={value => changeScope(value, '')}
        placements={page === 'placements'} records={data.cooperations} demands={data.demands.items} selected={cooperationId} select={setCooperationId} focusProposalId={focus?.target.proposalId} />
    </>}
  </>;
  return <>
    <PortalChrome
      org={org}
      side={side}
      revision={revision}
      fullDirectory={grants.some(grant => grant.organizationId === org && grant.permissions.includes('partner:directory:read'))}
      notifications={<OverviewNotifications title="Thông báo nghiệp vụ" store={notifications} open={openNotification} viewAll={() => navigate('notifications')} />}
      onLogoChange={onLogoChange}
    />
    <div ref={scopeRef} className={'portal-context-bar is-' + side + (barCollapsed ? ' is-collapsed' : '')} aria-hidden={barCollapsed}>
      <div className="portal-context-fields" inert={barCollapsed}>
        {organizationPicker}
        <NotificationScopeFields org={org} side={side} {...scope} relatedSchools={relatedSchools}
          startVerification={openVerification}
          change={(schoolOrgId, value) => { if (canLeaveDemand()) changeScope(schoolOrgId, value); }} />
      </div>
    </div>
    <div key={page + ':' + scopeKey} className={'portal-page-stage' + (page === 'overview' ? ' is-overview' : '')}>
      {pageHeader}
      {page === 'overview' ? pageContent : <div className={'portal-subpage-sheet ' + (school ? 'school-page-' + page : 'enterprise-page enterprise-page-' + page)}>{pageContent}</div>}
    </div>
  </>;
}
