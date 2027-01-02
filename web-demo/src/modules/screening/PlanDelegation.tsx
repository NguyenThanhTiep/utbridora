import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api';
import { PermissionPicker } from '../../components/PermissionPicker';
import { ConfirmAction } from '../workspace-ui';
import type { Commands, DirtyChange } from './ScreeningWorkspace';
import { useScreeningDirty } from './useScreeningDirty';
import { localTime, localTimeSecond, type Plan } from './types';
import '../permissions/permission-grant-editors.css';

type Member = { userId: string; label: string; displayName?: string; email?: string };
type Assignment = { id: string; userId: string; capabilities: string[]; version: number; effectiveFrom?: string; effectiveUntil: string; active: boolean; displayName?: string; email?: string };
type Context = { members: Member[]; assignments: Assignment[]; allowedCapabilities?: string[]; delegationUntil?: string; delegationFrom?: string;
  enterpriseName?: string; schoolName?: string; termCode?: string; nextMemberCursor?: string | null; nextAssignmentCursor?: string | null };
const capabilityOptions = [
  { code: 'MANAGE', label: 'Quản lý kế hoạch', description: 'Soạn, phát hành và quản lý kế hoạch. Không tự cấp quyền chấm hoặc công bố kết quả.' },
  { code: 'INTERVIEW', label: 'Tham gia phỏng vấn', description: 'Thực hiện phỏng vấn trong kế hoạch được giao.' },
  { code: 'ASSESS', label: 'Chấm và công bố kết quả', description: 'Chấm bản đã nộp, ghi nhận và công bố kết quả tuyển chọn theo quy định.' },
];
import { screeningDateTime } from './screeningLabels';
const label = (member: Member) => member.displayName || member.label;

export function PlanDelegation({ plan, commands, disabled, onDirty }: { plan: Plan; commands: Commands; disabled: boolean; onDirty: DirtyChange }) {
  const [context, setContext] = useState<Context>({ members: [], assignments: [] });
  const [user, setUser] = useState(''), [caps, setCaps] = useState<string[]>(['INTERVIEW', 'ASSESS']);
  const [from, setFrom] = useState(localTimeSecond(new Date().toISOString())), [until, setUntil] = useState(localTime(plan.closesAt));
  const [reference, setReference] = useState(''), [search, setSearch] = useState(''), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const dirty = useScreeningDirty('plan:' + plan.id + ':delegation', onDirty, () => { setUser(''); setCaps(['INTERVIEW', 'ASSESS']); setReference(''); });
  const dirtyRef = useRef(dirty.dirty); dirtyRef.current = dirty.dirty;
  const sourceError = useRef(false);
  useEffect(() => {
    let live = true; setLoading(true); setError(''); sourceError.current = false;
    void api<Context>('/screening/plans/' + plan.id + '/delegation-context').then(result => {
      if (!live) return; setContext(result);
      if (!dirtyRef.current) {
        if (result.delegationFrom) setFrom(old => Date.parse(old) < Date.parse(result.delegationFrom!) ? localTimeSecond(new Date(Math.ceil(Date.parse(result.delegationFrom!) / 1000) * 1000).toISOString()) : old);
        if (result.delegationUntil) setUntil(old => Date.parse(old) > Date.parse(result.delegationUntil!) ? localTime(result.delegationUntil!) : old);
      }
      setCaps(old => old.filter(code => (result.allowedCapabilities || ['MANAGE', 'INTERVIEW', 'ASSESS']).includes(code)));
    }).catch(reason => { if (live) { sourceError.current = true; if (!commands.denied(reason)) setError('Chưa tải được người nhận và quyền nguồn. Chưa thể cấp phân công.'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [plan.id, commands.outcome?.serial]);
  useEffect(() => { if (commands.outcome?.path.includes('/assignments')) { dirty.setDirty(false); setReference(''); } }, [commands.outcome?.serial]);
  async function more(kind: 'members' | 'assignments') {
    const cursor = kind === 'members' ? context.nextMemberCursor : context.nextAssignmentCursor;
    if (!cursor || disabled || loading) return;
    try {
      const result = await api<Context>('/screening/plans/' + plan.id + '/delegation-context?' + new URLSearchParams({ [kind === 'members' ? 'memberCursor' : 'assignmentCursor']: cursor }));
      setContext(old => kind === 'members'
        ? { ...old, members: [...new Map([...old.members, ...result.members].map(member => [member.userId, member])).values()], nextMemberCursor: result.nextMemberCursor }
        : { ...old, assignments: [...new Map([...old.assignments, ...result.assignments].map(assignment => [assignment.id, assignment])).values()], nextAssignmentCursor: result.nextAssignmentCursor });
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 410) {
        try { setContext(await api<Context>('/screening/plans/' + plan.id + '/delegation-context')); setError('Danh sách cũ đã hết hạn. Đã tải lại; nội dung đang nhập được giữ để bạn kiểm tra.'); }
        catch (failure) { sourceError.current = true; if (!commands.denied(failure)) setError('Chưa tải lại được phân công.'); }
      } else if (!commands.denied(reason)) setError('Chưa tải thêm được phân công. Các lựa chọn đã tải vẫn được giữ.');
    }
  }
  const selected = context.members.find(member => member.userId === user), query = search.trim().toLocaleLowerCase('vi');
  const members = context.members.filter(member => member.userId === user || !query || [label(member), member.email || ''].some(value => value.toLocaleLowerCase('vi').includes(query)));
  const assignmentLabel = (assignment: Assignment) => { const member = context.members.find(member => member.userId === assignment.userId); return assignment.displayName || (member && label(member)) || 'Thành viên ' + assignment.userId.slice(-8); };
  const allowed = context.allowedCapabilities || ['MANAGE', 'INTERVIEW', 'ASSESS'];
  const options = capabilityOptions.filter(option => allowed.includes(option.code));
  const periodValid = Date.parse(from) < Date.parse(until) && (!context.delegationFrom || Date.parse(from) >= Date.parse(context.delegationFrom))
    && (!context.delegationUntil || Date.parse(until) <= Date.parse(context.delegationUntil));
  const locked = disabled || loading || sourceError.current;
  return <section className="stack permission-native-editor screening-delegation-editor" aria-label="Phân công tuyển chọn"><h4>Phân công quản lý, phỏng vấn và chấm bài</h4>
    <p className="permission-native-scope">{[context.enterpriseName, context.schoolName, context.termCode].filter(Boolean).join(' · ') || 'Trong kế hoạch tuyển chọn đang mở'}</p>
    {loading && <p role="status">Đang kiểm tra thành viên và quyền nguồn…</p>}
    <form onSubmit={event => { event.preventDefault(); if (selected && caps.length && reference.trim() && periodValid && !locked)
      void commands.command('/screening/plans/' + plan.id + '/assignments', { userId: user, capabilities: caps, effectiveFrom: new Date(from).toISOString(), effectiveUntil: new Date(until).toISOString(), decisionRef: reference }); }}>
      <fieldset disabled={locked}><legend>Cấp phân công trong kế hoạch</legend>
        <div className="permission-native-grid"><label>Tìm thành viên theo tên hoặc email<input type="search" value={search} maxLength={150} onChange={event => setSearch(event.target.value)} placeholder="Tìm trong thành viên đã tải…"/></label>
          <label>Thành viên nhận phân công<select aria-label="Thành viên nhận phân công" required value={user} onChange={event => { setUser(event.target.value); dirty.setDirty(true); }}><option value="">Chọn thành viên</option>
            {members.map(member => <option key={member.userId} value={member.userId}>{label(member)}{member.email ? ' · ' + member.email : ''}</option>)}</select></label></div>
        <p className="permission-native-hint">Tìm trong {context.members.length} thành viên đã tải.{context.nextMemberCursor ? ' Bấm Xem thêm để tìm cả những người ở trang sau.' : ''}</p>
        {context.nextMemberCursor && <button type="button" className="secondary" onClick={() => void more('members')}>Xem thêm thành viên nhận phân công</button>}
        {selected && <div className="permission-recipient-card"><strong>{label(selected)}</strong><span>{selected.email || 'Chưa có email trong dữ liệu nguồn'}</span><span>{context.enterpriseName || 'Thành viên doanh nghiệp của kế hoạch'}</span></div>}
        <PermissionPicker label="Chọn nhiệm vụ tuyển chọn" value={caps} onChange={value => { setCaps(value); dirty.setDirty(true); }} groups={[{ id: 'screening', label: 'Tuyển chọn sinh viên', description: 'Chỉ chọn nhiệm vụ cần giao. Quyền quản lý, phỏng vấn và chấm kết quả được kiểm tra riêng.', options }]}/>
        <div className="permission-native-grid"><label>Phân công từ<input aria-label="Phân công từ" type="datetime-local" step={1} min={context.delegationFrom && localTimeSecond(context.delegationFrom)} required value={from} onChange={event => { setFrom(event.target.value); dirty.setDirty(true); }}/></label>
          <label>Phân công đến<input aria-label="Phân công đến" type="datetime-local" max={context.delegationUntil && localTime(context.delegationUntil)} required value={until} onChange={event => { setUntil(event.target.value); dirty.setDirty(true); }}/></label></div>
        <p className="permission-native-hint">Các ô ngày giờ dùng múi giờ trình duyệt ({Intl.DateTimeFormat().resolvedOptions().timeZone}); thời hạn trong danh sách hiển thị giờ Việt Nam.</p>
        {!periodValid && <p role="alert">Thời hạn phải nằm trong quyền nguồn và kế hoạch; ngày kết thúc phải sau ngày bắt đầu.</p>}
        <label>Căn cứ phân công/thu hồi<input required value={reference} maxLength={120} onChange={event => { setReference(event.target.value); dirty.setDirty(true); }}/></label>
        <p className="permission-native-hint">Quyền chấm bài chỉ mở các bản đã nộp. Người nhận không được là chính người cấp.</p>{error && <p role="alert">{error}</p>}
        <button disabled={!selected || !caps.length || !reference.trim() || !periodValid}>Cấp phân công</button>
      </fieldset>
    </form>
    <div className="permission-native-existing"><h4>Phân công đã cấp trong kế hoạch</h4>{context.assignments.length === 0 && !loading && !sourceError.current && <p>Chưa có phân công trong kế hoạch.</p>}
      <ul>{context.assignments.map(assignment => <li key={assignment.id} data-screening-assignment-user={assignment.userId}><div><strong>{assignmentLabel(assignment)}</strong>
        {assignment.email && <span>{assignment.email}</span>}<span>{context.enterpriseName || 'Doanh nghiệp của kế hoạch'}</span>
        <span>{assignment.capabilities.map(code => capabilityOptions.find(option => option.code === code)?.label || code).join(', ')}</span><span>{assignment.active ? 'Còn phân công' : 'Đã thu hồi'} · đến {screeningDateTime(assignment.effectiveUntil)}</span></div>
        {assignment.active && <ConfirmAction danger className="secondary" disabled={locked || !reference.trim()} title="Thu hồi phân công tuyển chọn?" description={<><p>{assignmentLabel(assignment)}{assignment.email ? ' · ' + assignment.email : ''}</p><p>Thu hồi nhiệm vụ trong kế hoạch này. Kết quả đã công bố vẫn được giữ lịch sử.</p><p>Căn cứ: {reference}</p></>} confirmText="Xác nhận thu hồi phân công" onConfirm={() => void commands.command('/screening/assignments/' + assignment.id + '/revoke', { expectedVersion: assignment.version, reasonCode: 'REVOKED', decisionRef: reference })}>Thu hồi phân công {assignmentLabel(assignment)}</ConfirmAction>}
      </li>)}</ul>{context.nextAssignmentCursor && <button disabled={locked} onClick={() => void more('assignments')}>Xem thêm phân công đã cấp</button>}
      <a href="/workspace/permissions">Quản lý bổ sung, giảm quyền, thời hạn và lịch sử tập trung →</a>
    </div>
  </section>;
}
