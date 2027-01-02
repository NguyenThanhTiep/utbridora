import type { CSSProperties } from 'react';
import { EmptyState, Icon, Notice } from '../../components';
import type { CooperationRecord, VerificationRecord } from './WorkflowViews';
import type { Demand } from './types';
import { demandStatus } from './demand/DemandStatus';
import type { Resource } from './portal/data';
import type { PortalPage, PortalSide } from './portal/navigation';
import type { NotificationStore } from './notifications/useNotifications';
import type { NotificationTarget } from './notifications/notificationService';
import { useCooperationTitles } from './workflow/useCooperationTitles';
import { SchoolOverviewCards } from './portal/SchoolOverviewCards';
import { PortalStatusSummary } from './portal/PortalStatusSummary';
import { recordRow } from './ui/recordRow';
import { OverviewNotifications } from './portal/OverviewNotifications';
import './portal/overview.css';

export function PortalDashboard({ side, organizationId, revision, demands, cooperations, verifications, navigate, openTask, notifications, termId = '', openDrafts }: {
  organizationId: string; revision: number; termId?: string;
  side: PortalSide; demands: Resource<Demand>; cooperations: Resource<CooperationRecord>;
  verifications: Resource<VerificationRecord>; navigate: (page: PortalPage) => void; openTask: (target: NotificationTarget) => void; notifications?: NotificationStore;
  openDrafts?: () => void;
}) {
  const school = side === 'school';
  const drafts = demands.items.filter(record => !record.softDeletedAt && demandStatus(record,
    cooperations.items.find(item => item.cooperationId === record.cooperationId
      && item.demandId === record.demandId && item.termId === record.data.termId
      && (!item.enterpriseOrgId || item.enterpriseOrgId === organizationId)
      && (!item.schoolOrgId || item.schoolOrgId === record.data.schoolOrgId))?.state) === 'DRAFT');
  const draftResource = { ...demands, loading: demands.loading || cooperations.loading, error: demands.error || cooperations.error };
  const demandTitleById = new Map(demands.items.map(item => [item.demandId, item.data.title]));
  const pendingCooperations = cooperations.items.filter(row => row.state === (school ? 'SUBMITTED' : 'NEEDS_CHANGES'));
  const titles = useCooperationTitles(organizationId, school, pendingCooperations);
  const enterpriseNames = new Map(verifications.items.filter(row => row.state !== 'DRAFT' && row.enterpriseOrgId && row.data.registeredName)
    .map(row => [row.enterpriseOrgId, row.data.registeredName]));
  const cards = [
    { title: school ? 'Hồ sơ chờ xác minh' : 'Xác minh cần bổ sung', icon: 'shield', page: 'verifications' as const,
      resource: verifications, value: verifications.items.filter(row => row.state === (school ? 'SUBMITTED' : 'NEEDS_CHANGES')).length, tone: school ? 'blue' : 'warm',
      hint: 'Hồ sơ cần bổ sung hoặc cập nhật' },
    { title: school ? 'Hợp tác chờ xét duyệt' : 'Bản nháp nhu cầu', icon: 'briefcase', page: school ? 'cooperations' as const : 'demands' as const,
      resource: school ? cooperations : draftResource, value: school ? cooperations.items.filter(row => row.state === 'SUBMITTED').length : drafts.length, tone: 'blue',
      hint: 'Nhu cầu đang soạn thảo theo kỳ' },
    { title: 'Hợp tác đang chờ / phản hồi', icon: 'clock', page: 'cooperations' as const, resource: cooperations,
      value: cooperations.items.filter(row => ['SUBMITTED', 'NEEDS_CHANGES'].includes(row.state)).length, tone: 'warm',
      hint: 'Đang xét duyệt hoặc cần bổ sung' },
    { title: 'Hợp tác đã duyệt', icon: 'users', page: 'proposals' as const, resource: cooperations,
      value: cooperations.items.filter(row => row.state === 'APPROVED').length, tone: 'mint',
      hint: 'Sẵn sàng xem hồ sơ ứng viên' },
  ];
  const tasks = [
    ...verifications.items.filter(row => row.state === (school ? 'SUBMITTED' : 'NEEDS_CHANGES')).map(row => ({
      id: row.verificationId, title: row.data.registeredName || 'Hồ sơ xác minh doanh nghiệp',
      description: 'Hồ sơ xác minh doanh nghiệp', status: school ? 'Chờ xác minh' : 'Cần bổ sung hồ sơ', page: 'verifications' as const,
      target: { page: 'verifications' as const, recordId: row.verificationId },
    })),
    ...pendingCooperations.map(row => {
      const demandTitle = titles.names[row.cooperationId] || demandTitleById.get(row.demandId);
      const enterpriseName = row.enterpriseOrgId ? enterpriseNames.get(row.enterpriseOrgId) : undefined;
      return {
        id: row.cooperationId,
        title: demandTitle || 'Đề nghị hợp tác',
        description: [enterpriseName, !demandTitle && titles.loading ? 'Đang tải tên nhu cầu…' : 'Đề nghị hợp tác', 'Lần gửi ' + row.submissionNo].filter(Boolean).join(' · '),
        status: school ? 'Chờ xét duyệt' : 'Cần bổ sung',
        page: 'cooperations' as const,
        target: { page: 'cooperations' as const, recordId: row.cooperationId, cooperationId: row.cooperationId },
      };
    }),
  ];
  const failed = [verifications.error, cooperations.error, ...(!school ? [demands.error] : [])].filter(Boolean);
  const loading = verifications.loading || cooperations.loading || (!school && demands.loading);
  const taskSection = <section className="panel portal-dashboard-tasks">
    <div className="school-section-head">
      <div className="school-section-title">
        <span className="school-section-icon is-tasks" aria-hidden="true"><Icon name="clock" size={18} /></span>
        <h2>Công việc cần xử lý</h2>
      </div>
      {!loading && tasks.length > 0 && <span className="school-task-counter">{tasks.length} mục chờ</span>}
    </div>
    {loading ? <p className="rc-loading-state" role="status">Đang tải công việc…</p> : tasks.length ? <div className="proposal-table portal-task-scroll" role="region" aria-label="Danh sách công việc cần xử lý" tabIndex={0}><table>
      <thead><tr><th>Nội dung</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>{tasks.map(task => <tr key={task.page + ':' + task.id} className={!school ? 'enterprise-task' : undefined} {...recordRow(() => openTask(task.target))}>
        <td>
          <div className="school-task-item">
            <span className={'school-task-type-icon is-' + task.page} aria-hidden="true">
              <Icon name={task.page === 'verifications' ? 'shield' : 'briefcase'} size={17} />
            </span>
            <div className="school-task-item-text">
              {school ? <strong className="portal-task-title" title={task.title}>{task.title}</strong>
                : <h3 className="portal-task-title" title={task.title}>{task.title}</h3>}
              <span className="portal-task-description" title={task.description}>{task.description}</span>
            </div>
          </div>
        </td>
        <td><span className="t5-badge t5-badge-warning">{task.status}</span></td>
        <td><button type="button" className="secondary school-task-action-btn" aria-label="Xem hồ sơ" title={'Xem hồ sơ: ' + task.title} onClick={() => openTask(task.target)}><span className="overview-sr-only">Xem hồ sơ</span><Icon name="chevron-right" size={16} /></button></td>
      </tr>)}</tbody>
    </table></div> : !failed.length ? <EmptyState icon="shield" title="Không có hồ sơ cần xử lý" description={school ? 'Các hồ sơ mới sẽ xuất hiện tại đây khi được gửi lên hệ thống.' : 'Hồ sơ cần bổ sung và phản hồi mới từ nhà trường sẽ hiển thị tại đây.'} /> : null}
  </section>;
  const shortcutSection = <section className="panel portal-dashboard-shortcuts" aria-label="Truy cập nhanh">
    <div className="school-section-head">
      <div className="school-section-title">
        <span className="school-section-icon is-shortcuts" aria-hidden="true"><Icon name="layers" size={18} /></span>
        <h2>Truy cập nhanh</h2>
      </div>
    </div>
    <div className="portal-shortcuts">
    {school ? <>
      <button className="secondary school-shortcut portal-shortcut is-tone-teal" aria-label="Duyệt hợp tác doanh nghiệp" onClick={() => navigate('cooperations')}><span className="school-shortcut-icon portal-shortcut-icon"><Icon name="briefcase" size={19} /></span><span><b>Duyệt hợp tác</b><small aria-hidden="true">Xem xét đề nghị hợp tác</small></span><Icon name="chevron-right" size={16} /></button>
      <button className="secondary school-shortcut portal-shortcut is-tone-blue" aria-label="Đề xuất sinh viên" onClick={() => navigate('proposals')}><span className="school-shortcut-icon portal-shortcut-icon"><Icon name="users" size={19} /></span><span><b>Đề xuất sinh viên</b><small aria-hidden="true">Theo dõi đề xuất và chỉ tiêu</small></span><Icon name="chevron-right" size={16} /></button>
      <button className="secondary school-shortcut portal-shortcut is-tone-violet" aria-label="Theo dõi tiếp nhận thực tập" onClick={() => navigate('placements')}><span className="school-shortcut-icon portal-shortcut-icon"><Icon name="graduation" size={19} /></span><span><b>Tiếp nhận thực tập</b><small aria-hidden="true">Kiểm tra tiến độ tiếp nhận</small></span><Icon name="chevron-right" size={16} /></button>
    </> : <>
      <button className="secondary portal-shortcut is-tone-teal" aria-label="Gửi yêu cầu hợp tác" onClick={() => navigate('cooperations')}>
        <span className="portal-shortcut-icon"><Icon name="briefcase" size={19} /></span><span><b>Gửi yêu cầu hợp tác</b><small aria-hidden="true">Theo dõi đề nghị và phản hồi từ trường</small></span><Icon name="chevron-right" size={16} /></button>
      <button className="secondary portal-shortcut is-tone-blue" aria-label="Xem ứng viên được đề xuất" onClick={() => navigate('proposals')}>
        <span className="portal-shortcut-icon"><Icon name="users" size={19} /></span><span><b>Xem ứng viên được đề xuất</b><small aria-hidden="true">Hồ sơ được chia sẻ và các lô đề xuất</small></span><Icon name="chevron-right" size={16} /></button>
      <button className="secondary portal-shortcut is-tone-violet" aria-label="Thực tập và bàn giao" onClick={() => navigate('placements')}>
        <span className="portal-shortcut-icon"><Icon name="graduation" size={19} /></span><span><b>Thực tập và bàn giao</b><small aria-hidden="true">Kết quả tiếp nhận và không gian thực tập</small></span><Icon name="chevron-right" size={16} /></button>
    </>}
  </div></section>;
  return <div className={'portal-overview overview-' + side}>
    <div className="portal-overview-kpis">
    {school ? <SchoolOverviewCards organizationId={organizationId} revision={revision} cooperations={cooperations} verifications={verifications} navigate={navigate} termId={termId} />
      : <div className="portal-stat-grid">{cards.map((card, index) => <button key={card.title} className={'portal-stat tone-' + card.tone + (card.resource.loading ? ' is-sk-loading' : '')}
      style={{ '--d': `${index * 65}ms` } as CSSProperties} onClick={() => card.page === 'demands' && openDrafts ? openDrafts() : navigate(card.page)}>
      <span className="portal-stat-title"><span>{card.title}</span><span className="portal-stat-icon" aria-hidden="true"><Icon name={card.icon} size={18} /></span></span>
      <div className="u-sk-slot"><strong className="u-sk-real">{card.resource.loading || card.resource.error ? '—' : card.value}</strong><i className="u-sk-ph u-sk-bar is-metric" aria-hidden="true" /></div>
      <small className="portal-stat-sub">{card.hint}</small>
      <span className="portal-stat-action">Xem chi tiết <Icon name="arrow-right" size={14} /></span>
    </button>)}</div>}
    </div>
    {failed.map((error, index) => <Notice key={index} tone="error" message={error} />)}
    {school && termId && failed.length > 0 && (
      <p className="muted" role="note">
        Lưu ý: Nếu kỳ đang chọn ở trạng thái Đã đóng/Nháp hoặc tài khoản chưa được ủy quyền trong riêng kỳ đó, dữ liệu của kỳ sẽ bị ẩn theo phạm vi ủy quyền. Hãy chọn «Tất cả kỳ» hoặc một kỳ đang hoạt động.
      </p>
    )}
    <div className={'portal-overview-grid ' + (school ? 'school-dashboard-grid' : 'enterprise-dashboard-grid')}>
      <PortalStatusSummary cooperations={cooperations} verifications={verifications} />
      {taskSection}
      {shortcutSection}
      <OverviewNotifications store={notifications} viewAll={() => navigate('notifications')} open={notification => {
        notifications?.markRead([notification.id]);
        openTask(notification.target);
      }} />
    </div>
  </div>;
}
