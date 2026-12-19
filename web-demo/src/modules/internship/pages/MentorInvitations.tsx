import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../../api';
import { EmptyState, Icon, Notice } from '../../../components';
import { formatDateTimeDMY } from '../../../ui/dateFormat';
import { newIdempotencyKey } from '../../student/api';
import type { ContractPage } from '../../student/types';
import { formatEntityShort, formatGroupTitle, invitationStateLabel } from '../displayLabels';
import type { WorkspaceAssignment, InternshipGroup } from '../types';
import '../styles.css';
type Invitation = { invitationId: string; version: number; state: string; enterpriseOrgId?: string; groupIds: string[]; termId?: string; expiresAt: string | null };
type InviteFilter = 'all' | 'pending' | 'accepted' | 'other';

function remainingLabel(expiresAt: string | null): { text: string; expired: boolean } | null {
  if (!expiresAt) return null;
  const diffMs = Date.parse(expiresAt) - Date.now();
  if (!Number.isFinite(diffMs)) return null;
  if (diffMs <= 0) return { text: 'Đã quá hạn', expired: true };
  const hours = Math.ceil(diffMs / 3600000);
  if (hours < 24) return { text: `Còn khoảng ${hours} giờ`, expired: false };
  const days = Math.ceil(hours / 24);
  return { text: `Còn ${days} ngày`, expired: false };
}

export function MentorInvitations() {
  const [items, setItems] = useState<Invitation[]>([]), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true), [filter, setFilter] = useState<InviteFilter>('all');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const keys = useRef(new Map<string, string>());

  const load = useCallback((signal?: AbortSignal) => {
    setLoading(true);
    void api<ContractPage<Invitation>>('/t3/mentor-invitations/me?size=100', { signal })
      .then(p => { if (!signal?.aborted) { setItems(p.content); setMessage(''); } })
      .catch(() => { if (!signal?.aborted) setMessage('Không tải được danh sách lời mời hướng dẫn.'); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);

  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);

  const accept = async (i: Invitation) => {
    if (!keys.current.has(i.invitationId)) keys.current.set(i.invitationId, newIdempotencyKey());
    setBusy(true); setAcceptingId(i.invitationId);
    try {
      await api('/t3/mentor-invitations/' + i.invitationId + '/accept', {
        method: 'POST',
        body: JSON.stringify({ expectedVersion: i.version }),
        headers: { 'Idempotency-Key': keys.current.get(i.invitationId)! },
      });
      setItems(current => current.map(v => v.invitationId === i.invitationId ? { ...v, state: 'ACCEPTED', version: v.version + 1 } : v));
      setMessage('Đã chấp thuận hướng dẫn. Bạn có thể mở Không gian thực tập hoặc đăng nhập lại để cập nhật phân công.');
    } catch {
      setMessage('Chưa chấp thuận được. Lời mời hoặc quyền của người mời có thể đã thay đổi.');
    } finally {
      setBusy(false); setAcceptingId(null);
    }
  };

  const pendingCount = items.filter(i => i.state === 'MEMBERSHIP_PENDING').length;
  const acceptedCount = items.filter(i => i.state === 'ACCEPTED').length;
  const otherCount = items.length - pendingCount - acceptedCount;
  const visible = items.filter(i => {
    if (filter === 'pending') return i.state === 'MEMBERSHIP_PENDING';
    if (filter === 'accepted') return i.state === 'ACCEPTED';
    if (filter === 'other') return i.state !== 'MEMBERSHIP_PENDING' && i.state !== 'ACCEPTED';
    return true;
  });

  return <section className="workflow-surface t3-mentor-invitations" aria-label="Lời mời hướng dẫn thực tập">
    <div className="t3-mentor-inv-toolbar">
      {items.length > 0 ? <div className="t3-mentor-inv-filters" role="tablist" aria-label="Lọc lời mời hướng dẫn">
        <button type="button" role="tab" aria-selected={filter === 'all'} onClick={() => setFilter('all')}>Tất cả ({items.length})</button>
        <button type="button" role="tab" aria-selected={filter === 'pending'} onClick={() => setFilter('pending')}>Chờ chấp thuận ({pendingCount})</button>
        <button type="button" role="tab" aria-selected={filter === 'accepted'} onClick={() => setFilter('accepted')}>Đã chấp thuận ({acceptedCount})</button>
        {otherCount > 0 && <button type="button" role="tab" aria-selected={filter === 'other'} onClick={() => setFilter('other')}>Khác ({otherCount})</button>}
      </div> : <div className="t3-mentor-inv-summary-note">Các lời mời phân công phụ trách nhóm thực tập từ doanh nghiệp sẽ hiển thị tại đây.</div>}
      <div className="t3-mentor-inv-hero-side">
        <div className="t3-mentor-inv-stats" aria-label="Thống kê lời mời">
          <span className="t3-mentor-inv-stat is-pending"><strong>{pendingCount}</strong> chờ xử lý</span>
          <span className="t3-mentor-inv-stat is-accepted"><strong>{acceptedCount}</strong> đã chấp thuận</span>
        </div>
        <button type="button" className="secondary t3-mentor-inv-refresh" disabled={loading || busy} onClick={() => load()}>
          <Icon name="refresh" size={14} />{loading ? 'Đang tải…' : 'Tải lại'}
        </button>
      </div>
    </div>

    <Notice message={message} />

    {!loading && items.length === 0 && <div className="t3-mentor-inv-empty">
      <EmptyState icon="mail" title="Chưa có lời mời hướng dẫn nào" description="Khi HR của doanh nghiệp gửi lời mời phân công bạn phụ trách nhóm thực tập, lời mời sẽ hiển thị tại đây để bạn xem và chấp thuận." />
    </div>}

    {items.length > 0 && visible.length === 0 && <div className="t3-mentor-inv-empty">
      <EmptyState icon="mail" title="Không có lời mời thuộc mục này" description="Thử chuyển sang mục Tất cả để xem toàn bộ lời mời hướng dẫn của bạn." />
    </div>}

    {visible.length > 0 && <div className="t3-invitation-list">{visible.map(i => {
      const isPending = i.state === 'MEMBERSHIP_PENDING';
      const isAccepted = i.state === 'ACCEPTED';
      const remaining = isPending ? remainingLabel(i.expiresAt) : null;
      return <article className={'t3-invitation-card ' + (isAccepted ? 'is-accepted' : isPending ? 'is-pending' : 'is-other')} key={i.invitationId}>
        <div className="t3-invitation-main">
          <div className="t3-invitation-top">
            <div className="t3-invitation-title-wrap">
              <strong>{i.groupIds.length} nhóm thực tập được giao</strong>
              <span className="t3-status-pill" data-tone={isAccepted ? 'teal' : isPending ? 'amber' : 'neutral'}>{invitationStateLabel(i.state)}</span>
            </div>
            {remaining && <span className={'t3-invitation-countdown' + (remaining.expired ? ' is-expired' : '')}>
              <Icon name="clock" size={13} />{remaining.text}
            </span>}
          </div>

          <ul className="t3-invitation-groups" aria-label="Danh sách nhóm trong lời mời">
            {i.groupIds.map((gid, index) => <li key={gid} title={gid}>Nhóm thực tập {index + 1}</li>)}
          </ul>

          <div className="t3-invitation-meta">
            {i.expiresAt && <span className="t3-invitation-deadline">
              <Icon name="calendar" size={14} />Hạn chấp thuận: <time dateTime={i.expiresAt}>{formatDateTimeDMY(i.expiresAt)}</time>
            </span>}
            <p className="t3-invitation-note">
              {isPending ? 'Chấp thuận để nhận quyền theo dõi tiến độ, giao nhiệm vụ và đánh giá sinh viên trong nhóm.'
                : isAccepted ? 'Bạn đã chấp thuận phụ trách các nhóm này trong Không gian thực tập.'
                : 'Lời mời này hiện không còn khả dụng để chấp thuận.'}
            </p>
          </div>
        </div>

        <div className="t3-invitation-actions">
          {isPending && <button type="button" className="t5-btn-teal t3-invitation-accept-btn" disabled={busy || remaining?.expired} onClick={() => void accept(i)}>
            {acceptingId === i.invitationId ? 'Đang chấp thuận…' : 'Chấp thuận hướng dẫn'}
          </button>}
          {isAccepted && <a className="button secondary t3-invitation-open-btn" href="/workspace/internship/groups">Mở Không gian thực tập</a>}
        </div>
      </article>;
    })}</div>}
  </section>;
}
export function MentorInvitationForm({ assignment, group, groups = [group], groupLabels, onOpenSentInvitations }: {
  assignment: WorkspaceAssignment; group: InternshipGroup; groups?: InternshipGroup[]; groupLabels?: Map<string, string>; onOpenSentInvitations?: () => void;
}) {
  const displayGroup = (item: InternshipGroup) => groupLabels?.get(item.groupId) || formatGroupTitle(item);
  const [email, setEmail] = useState(''), [decision, setDecision] = useState('');
  const [selected, setSelected] = useState<string[]>([group.groupId]);
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [lastInvite, setLastInvite] = useState<Invitation | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const pending = useRef<{ body: string; key: string } | null>(null);
  const revokePending = useRef<{ body: string; key: string } | null>(null);
  async function revoke() {
    if (!lastInvite || !/^[A-Z0-9_]{3,64}$/.test(revokeReason.trim())) return;
    const body = JSON.stringify({ expectedVersion: lastInvite.version, reasonCode: revokeReason.trim() });
    if (revokePending.current?.body !== body) revokePending.current = { body, key: newIdempotencyKey() };
    setBusy(true); setMessage('');
    try {
      const value = await api<Invitation>('/t3/mentor-invitations/' + lastInvite.invitationId + '/revoke', {
        method: 'POST', body: revokePending.current.body,
        headers: { 'X-Context-Assignment-Id': assignment.id, 'Idempotency-Key': revokePending.current.key }
      });
      revokePending.current = null; setLastInvite(value); setMessage('Đã thu hồi lời mời và phân công liên quan.');
    } catch { setMessage('Chưa thu hồi được. Kiểm tra trạng thái lời mời và quyền HR rồi thử lại.'); }
    finally { setBusy(false); }
  }
  return <form className="panel workflow-surface t3-mentor-invitation-form" onSubmit={e => { e.preventDefault();
    if (!selected.length) { setMessage('Chọn ít nhất một nhóm trong phạm vi HR.'); return; }
    const data = { email: email.trim(), enterpriseOrgId: assignment.scope.enterpriseOrgId,
      termId: assignment.scope.termId, groupIds: [...selected].sort(), decisionRef: decision.trim() }, body = JSON.stringify(data);
    if (pending.current?.body !== body) pending.current = { body, key: newIdempotencyKey() }; setBusy(true); setMessage('');
    void api<Invitation>('/t3/mentor-invitations', { method: 'POST', body: pending.current.body,
      headers: { 'X-Context-Assignment-Id': assignment.id, 'Idempotency-Key': pending.current.key } })
      .then(i => { pending.current = null; setLastInvite(i); setMessage(i.state === 'REVIEW_REQUIRED'
        ? 'Tài khoản cần được rà soát trước khi nhận lời mời.'
        : 'Đã gửi lời mời. Mentor cần tự chấp thuận trước khi nhận quyền.'); })
      .catch(() => setMessage('Chưa gửi được lời mời. Kiểm tra phân công và thử lại.'))
      .finally(() => setBusy(false));
  }}>
    <div className="t3-card-heading">
      <div><h3>Mời Mentor cho {displayGroup(group)}</h3><p className="muted">Gửi lời mời trực tiếp cho Mentor phụ trách nhóm này. Xem trạng thái hoặc thu hồi ở mục Lời mời Mentor đã gửi.</p></div>
      {onOpenSentInvitations && <button type="button" className="secondary t3-mentor-history-link" onClick={onOpenSentInvitations}>Xem lời mời đã gửi</button>}
    </div>
    <Notice message={message} />
    <fieldset disabled={busy}>
      <div className="t3-mentor-form-grid">
        <label>Email Mentor<input type="email" required placeholder="mentor@congty.vn" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Căn cứ phân công<input required maxLength={120} placeholder="VD: Quyết định phân công hướng dẫn" value={decision} onChange={e => setDecision(e.target.value)} /></label>
      </div>
      <fieldset className="t3-mentor-group-picker"><legend>Nhóm được mời hướng dẫn</legend><div className="t3-mentor-group-chips">{groups.map(item => <label key={item.groupId} className={'t3-mentor-group-chip' + (selected.includes(item.groupId) ? ' is-checked' : '')}>
        <input type="checkbox" checked={selected.includes(item.groupId)}
          onChange={e => setSelected(current => e.target.checked ? [...current, item.groupId] : current.filter(id => id !== item.groupId))} />
        <span title={item.code}>{displayGroup(item)}</span></label>)}</div></fieldset>
      <div className="t3-mentor-form-actions"><button>Gửi lời mời hướng dẫn</button></div>
    </fieldset>
    {lastInvite && <p role="status" className="t3-mentor-invite-status">Trạng thái lời mời vừa gửi: <strong>{invitationStateLabel(lastInvite.state)}</strong> · {lastInvite.groupIds.length} nhóm ({formatEntityShort(lastInvite.invitationId)}).</p>}
    {lastInvite && lastInvite.state !== 'REVOKED' && <div className="stack t3-mentor-revoke-card">
      <label>Mã lý do thu hồi<input value={revokeReason}
        onChange={e => { setRevokeReason(e.target.value.toUpperCase()); revokePending.current = null; }}
        pattern="[A-Z0-9_]{3,64}" minLength={3} maxLength={64} placeholder="VD: ASSIGNMENT_CHANGED" /></label>
      <button type="button" className="secondary" disabled={busy || !/^[A-Z0-9_]{3,64}$/.test(revokeReason.trim())}
        onClick={() => void revoke()}>Thu hồi lời mời vừa gửi</button>
    </div>}
  </form>;
}
