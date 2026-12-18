import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Icon, Notice } from '../../components';
import { PagerNav } from '../../ui/PagerNav';
import { lost, partnerError, usePartnerCommand, type Mandate } from './api';
import { ConnectionDetailsDialog } from './ConnectionWorkspace';
import { localDate, type NetPage } from './network-api';
import {NotificationHub,useNotificationCenter} from '../notifications/NotificationHub';

type NetworkNotice = {
  id: string; targetType: 'CONNECTION' | 'REVIEW_CASE'; targetId: string;
  createdAt: string; readAt: string | null; message: string; deliveryState: string;
};
type Workspace = { id: string; name: string };

const deliveryLabels: Record<string, string> = {
  SENT: 'Đã gửi', FAILED: 'Gửi thất bại', CANCELLED: 'Đã ngừng gửi',
};

export function NetworkNotifications(props:Parameters<typeof LegacyNetworkNotifications>[0]){
  const center=useNotificationCenter('network');
  return center?.enabled?<NotificationHub userId="network" embedded initialCategory="network"/>:<LegacyNetworkNotifications {...props}/>;
}
function LegacyNetworkNotifications({ showAdminLink = false, embedded = false, preferredWorkspace, revision = 0 }: {
  showAdminLink?: boolean; embedded?: boolean; preferredWorkspace?: string; revision?: number;
}) {
  const [result, setResult] = useState<NetPage<NetworkNotice> | null>(null);
  const [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  const [error, setError] = useState(''), [scopes, setScopes] = useState<Workspace[]>([]);
  const [selection, setSelection] = useState<string>();
  const [openConnection, setOpenConnection] = useState<{ id: string; workspace: string }>();
  const command = usePartnerCommand();
  const requestedWorkspace = selection ?? preferredWorkspace;
  const workspace = scopes.some(scope => scope.id === requestedWorkspace) ? requestedWorkspace || '' : '';
  const hasConnections = result?.content.some(notice => notice.targetType === 'CONNECTION');

  function problem(reason: unknown) {
    if (lost(reason)) {
      command.forget();
      setResult(null);
      setScopes([]);
      setSelection('');
    }
    setError(partnerError(reason));
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setResult(null);
    setError('');
    void api<NetPage<NetworkNotice>>('/network-notifications?' + new URLSearchParams({ page: String(page), size: '25' }), { signal })
      .then(value => { if (!signal.aborted) setResult(value); })
      .catch(reason => { if (!signal.aborted) problem(reason); });
    return () => controller.abort();
  }, [page, refresh, revision]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setScopes([]);
    void Promise.all([
      api<Workspace[]>('/onboarding/organizations', { signal }),
      api<{ content: Mandate[] }>('/organization-mandates?size=100', { signal }),
    ]).then(([organizations, mandates]) => {
      if (signal.aborted) return;
      const allowed = new Set(mandates.content.filter(mandate =>
        mandate.state === 'ACTIVE' && mandate.permissionCeiling.includes('partner:connection:manage')).map(mandate => mandate.organizationId));
      setScopes(organizations.filter(organization => allowed.has(organization.id)));
    }).catch(() => {});
    return () => controller.abort();
  }, [revision]);

  const reload = () => { setError(''); setRefresh(value => value + 1); };

  return <section className="partner-stack partner-workflow partner-notifications-workspace" aria-label="Thông báo mạng lưới">
    {!embedded && <header className="partner-card"><span className="partner-workflow-symbol" aria-hidden="true"><Icon name="bell" size={25} /></span>
      <h1>Thông báo mạng lưới</h1>
      <p>Thông báo chỉ dẫn đến nội dung còn được phép xem.</p>
    </header>}
    {(!embedded || (hasConnections && scopes.length > 0 && (scopes.length > 1 || !workspace))) &&
      <div className="partner-notification-scope">
        <span className="partner-context-icon" aria-hidden="true"><Icon name="building" size={21} /></span>
        <label>Phạm vi mở đề nghị kết nối<select value={workspace} onChange={event => setSelection(event.target.value)}>
          <option value="">Chọn tổ chức của bạn khi mở đề nghị</option>
          {scopes.map(scope => <option key={scope.id} value={scope.id}>{scope.name}</option>)}
        </select></label>
      </div>}
    <Notice tone="error" message={command.message} />
    {command.pending && <button disabled={command.busy} onClick={() => void command.retry<NetworkNotice>().then(reload).catch(problem)}>
      Thử lại thao tác đánh dấu vừa gửi
    </button>}
    {error ? <Notice tone="error" message={error} /> : !result ? <p role="status">Đang tải thông báo…</p> : <>
      {result.content.length ? result.content.map(item => <article key={item.id} className={'partner-card partner-notification' + (item.readAt ? ' is-read' : '')}>
        <span className="partner-record-icon" aria-hidden="true"><Icon name={item.targetType === 'CONNECTION' ? 'mail' : 'shield'} size={21} /></span>
        <div className="partner-notification-content">
          <div className="partner-notification-labels">
            <span className="partner-pill" data-tone={item.targetType === 'CONNECTION' ? 'blue' : 'amber'}>
              {item.targetType === 'CONNECTION' ? 'Kết nối' : 'Xem xét'}
            </span>
            <span className={item.readAt ? undefined : 'partner-unread-label'}>{item.readAt ? 'Đã đọc' : 'Chưa đọc'}</span>
            <time dateTime={item.createdAt}>{localDate(item.createdAt)}</time>
          </div>
          <p className="partner-notification-message">{item.message}</p>
          {(!embedded || item.deliveryState === 'FAILED') && <p><span className="partner-delivery-state" data-state={item.deliveryState}>
            Email: {deliveryLabels[item.deliveryState] || 'Đang xử lý'}
          </span></p>}
          {item.targetType === 'CONNECTION'
            ? workspace ? <a href={'/partners/connections/' + item.targetId + '?workspace=' + workspace} onClick={event => {
              if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              setOpenConnection({ id: item.targetId, workspace });
            }}>Mở đề nghị theo tổ chức đã chọn</a>
              : <p>{scopes.length ? 'Chọn tổ chức để mở đề nghị.' : 'Chưa có quyền mở đề nghị.'}</p>
            : <><a href={'/partners/review-cases/' + item.targetId}>Mở nội dung theo tư cách liên quan</a>
              {showAdminLink && <a href={'/admin/review-cases/' + item.targetId}>Mở theo tư cách người xử lý được phân công</a>}</>}
        </div>
        {(!embedded || !item.readAt) && <button className="secondary" disabled={!!item.readAt || command.busy || command.pending}
          onClick={() => void command.execute('/network-notifications/' + item.id + '/read', 'POST', {}).then(reload).catch(problem)}>
          Đánh dấu đã xem
        </button>}
      </article>) : <section className="partner-empty"><h2>Chưa có thông báo mạng lưới</h2></section>}
      <PagerNav page={page} totalPages={result.totalPages} totalElements={result.totalElements} unitLabel="thông báo" onChange={setPage} />
    </>}
    {openConnection && <ConnectionDetailsDialog id={openConnection.id} workspace={openConnection.workspace}
      names={{}} onClose={() => setOpenConnection(undefined)} />}
  </section>;
}
