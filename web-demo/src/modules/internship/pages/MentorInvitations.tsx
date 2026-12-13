import { useEffect, useRef, useState } from 'react';
import { api } from '../../../api';
import { EmptyState, Icon, Notice } from '../../../components';
import { newIdempotencyKey } from '../../student/api';
import type { ContractPage } from '../../student/types';
import { formatEntityShort, formatGroupTitle, invitationStateLabel } from '../displayLabels';
import type { WorkspaceAssignment, InternshipGroup } from '../types';
type Invitation = { invitationId: string; version: number; state: string; groupIds: string[]; expiresAt: string | null };
export function MentorInvitations() {
  const [items, setItems] = useState<Invitation[]>([]), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const keys = useRef(new Map<string, string>());
  useEffect(() => { const c = new AbortController(); void api<ContractPage<Invitation>>('/t3/mentor-invitations/me?size=100', { signal: c.signal }).then(p => setItems(p.content)).catch(() => { if (!c.signal.aborted) setMessage('Không tải được lời mời hướng dẫn.'); }); return () => c.abort(); }, []);
  const accept = async (i: Invitation) => {
    if (!keys.current.has(i.invitationId)) keys.current.set(i.invitationId, newIdempotencyKey()); setBusy(true);
    try { await api('/t3/mentor-invitations/' + i.invitationId + '/accept', { method: 'POST', body: JSON.stringify({ expectedVersion: i.version }), headers: { 'Idempotency-Key': keys.current.get(i.invitationId)! } }); setItems(current => current.filter(v => v.invitationId !== i.invitationId)); setMessage('Đã chấp thuận hướng dẫn. Đăng nhập lại để cập nhật phân công.'); }
    catch { setMessage('Chưa chấp thuận được. Lời mời hoặc quyền của người mời có thể đã thay đổi.'); } finally { setBusy(false); }
  };
  const pendingCount = items.filter(i => i.state === 'MEMBERSHIP_PENDING').length;
  const acceptedCount = items.filter(i => i.state === 'ACCEPTED').length;
  return <section className="panel workflow-surface t3-mentor-invitations">
    <div className="t3-mentor-inv-header">
      <div>
        <h2 className="t3-section-title"><Icon name="mail" />Lời mời hướng dẫn thực tập</h2>
        <p className="muted">Thao tác của Mentor: kiểm tra nhóm được giao và thời hạn, sau đó bấm «Chấp thuận hướng dẫn» để mở quyền phụ trách nhóm trong Không gian thực tập.</p>
      </div>
      {items.length > 0 && <span className="t3-status-pill" data-tone={pendingCount > 0 ? 'amber' : 'teal'}>
        {pendingCount > 0 ? `${pendingCount} chờ chấp thuận` : `${acceptedCount} đã chấp thuận`}
      </span>}
    </div>
    <Notice message={message} />
    {items.length === 0 && <EmptyState icon="mail" title="Chưa có lời mời hướng dẫn cần xử lý." description="Khi HR gửi lời mời phụ trách nhóm thực tập cho bạn, lời mời sẽ hiển thị tại đây." />}
    <div className="t3-invitation-list">{items.map(i => {
      const isPending = i.state === 'MEMBERSHIP_PENDING';
      const isAccepted = i.state === 'ACCEPTED';
      return <article className={'t3-invitation-card ' + (isAccepted ? 'is-accepted' : isPending ? 'is-pending' : 'is-other')} key={i.invitationId}>
        <div className="t3-invitation-main">
          <div className="t3-invitation-top">
            <span className="t3-invitation-icon"><Icon name="users" size={18} /></span>
            <strong>{i.groupIds.length} nhóm thực tập được giao</strong>
            <span className="t3-status-pill" data-tone={isAccepted ? 'teal' : isPending ? 'amber' : 'neutral'}>{invitationStateLabel(i.state)}</span>
          </div>
          <ul className="t3-invitation-groups" aria-label="Danh sách nhóm trong lời mời">
            {i.groupIds.map(gid => <li key={gid} title={gid}>Nhóm {formatEntityShort(gid)}</li>)}
          </ul>
          <p className="t3-invitation-meta">
            {i.expiresAt && <span>Hạn chấp nhận: <time dateTime={i.expiresAt}>{new Date(i.expiresAt).toLocaleString('vi-VN')}</time></span>}
            {isPending && <span> · Chấp thuận để nhận quyền theo dõi & giao việc cho nhóm.</span>}
            {isAccepted && <span> · Bạn đã chấp thuận hướng dẫn nhóm này.</span>}
          </p>
        </div>
        <div className="t3-invitation-actions">
          {isPending && <button className="t5-btn-teal" disabled={busy} onClick={() => void accept(i)}>Chấp thuận hướng dẫn</button>}
          {isAccepted && <a className="button secondary" href="/workspace/internship/groups">Mở Không gian thực tập →</a>}
        </div>
      </article>;
    })}</div>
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
      {onOpenSentInvitations && <button type="button" className="secondary t3-mentor-history-link" onClick={onOpenSentInvitations}>Xem lời mời đã gửi →</button>}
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
