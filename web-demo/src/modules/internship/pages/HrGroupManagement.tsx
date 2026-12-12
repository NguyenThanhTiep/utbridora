import '../../workspace-ui/enterprise-workspace.css';
import './hr-group-management.css';
import { useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../../api';
import { Icon, LoadingState, Notice } from '../../../components';
import { newIdempotencyKey } from '../../student/api';
import type { CaseRef } from '../cases';
import { caseStateLabel, formatGroupTitle } from '../displayLabels';
import { useManagementRead } from '../management/read';
import type { InternshipGroup, WorkspaceAssignment } from '../types';

type GroupStudent = { caseId: string; studentName: string; state: string };
type GroupRoster = { groupId: string; groupVersion: number; members: GroupStudent[]; unassigned: GroupStudent[] };

const moveReasons = [
  { code: 'GROUP_REBALANCE', label: 'Cân đối số lượng sinh viên' },
  { code: 'SCHEDULE_CHANGE', label: 'Thay đổi lịch thực tập' },
  { code: 'SUPERVISION_CHANGE', label: 'Điều chỉnh người hướng dẫn' },
  { code: 'OTHER', label: 'Lý do khác' },
];

function normalizeName(value: string) {
  return value.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

function studentName(student: GroupStudent) {
  return student.studentName.trim() || 'Sinh viên chưa có tên';
}

function failureMessage(error: unknown) {
  if (error instanceof ApiError) return error.status === 409
    ? 'Danh sách vừa thay đổi. Tải lại nhóm rồi thử lại.'
    : error.message;
  return 'Không thể cập nhật nhóm. Vui lòng thử lại.';
}

export function HrGroupManagement({ assignment, group, groups, groupLabels, changed }: {
  assignment: WorkspaceAssignment; group: InternshipGroup; groups: InternshipGroup[];
  groupLabels: ReadonlyMap<string, string>; changed: () => void;
}) {
  const [query, setQuery] = useState('');
  const [addId, setAddId] = useState('');
  const [moveId, setMoveId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const pending = useRef<{ action: string; body: string; key: string } | null>(null);
  const path = '/t3/groups/' + encodeURIComponent(group.groupId) + '/members';
  const read = useManagementRead<GroupRoster>(path, assignment.id, group.version);
  const roster = read.data?.groupId === group.groupId && read.data.groupVersion === group.version ? read.data : undefined;
  const members = roster?.members ?? [];
  const unassigned = roster?.unassigned ?? [];
  const visible = members.filter(student => normalizeName(studentName(student)).includes(normalizeName(query)));
  const movable = members.filter(student => student.state === 'WAITING_START' || student.state === 'IN_PROGRESS');
  const targets = groups.filter(item => item.groupId !== group.groupId && item.cohortId === group.cohortId);
  const addChoice = unassigned.find(student => student.caseId === addId);
  const moveChoice = movable.find(student => student.caseId === moveId);
  const target = targets.find(item => item.groupId === targetId);
  const validReason = moveReasons.some(item => item.code === reason);

  function updateChoice(set: (value: string) => void, value: string) {
    set(value);
    pending.current = null;
  }

  async function submit(action: 'add' | 'move', event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !roster) return;
    const selected = action === 'add' ? addChoice : moveChoice;
    if (!selected || action === 'move' && (!target || !validReason)) return;

    setBusy(true);
    setFeedback(null);
    const headers = { 'X-Context-Assignment-Id': assignment.id };
    const url = action === 'add' ? path : path + ':move';
    try {
      if (pending.current?.action !== url) {
        const id = selected.caseId;
        const current = await api<CaseRef>('/t3/cases/' + encodeURIComponent(id), { headers });
        if (current.caseId !== id || current.schoolOrgId !== assignment.scope.schoolOrgId
          || current.enterpriseOrgId !== assignment.scope.enterpriseOrgId || current.termId !== assignment.scope.termId) {
          throw new Error('Phạm vi hồ sơ không khớp phân công.');
        }
        const membership = { caseId: id, expectedCaseVersion: current.version };
        const body = target && action === 'move'
          ? { ...membership, toGroupId: target.groupId, expectedFromGroupVersion: group.version,
              expectedToGroupVersion: target.version, reasonCode: reason }
          : { ...membership, expectedGroupVersion: group.version };
        pending.current = { action: url, body: JSON.stringify(body), key: newIdempotencyKey() };
      }
      await api(url, { method: 'POST', body: pending.current.body,
        headers: { ...headers, 'Idempotency-Key': pending.current.key } });
      pending.current = null;
      if (action === 'add') setAddId('');
      else { setMoveId(''); setTargetId(''); setReason(''); }
      changed();
      setFeedback({ tone: 'success', message: action === 'add'
        ? 'Đã thêm ' + studentName(selected) + ' vào nhóm.'
        : 'Đã chuyển ' + studentName(selected) + ' sang nhóm đã chọn.' });
    } catch (error) {
      if (error instanceof ApiError && [400, 403, 404, 409, 422].includes(error.status)) pending.current = null;
      setFeedback({ tone: 'error', message: failureMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return <section className="t3-group-management" aria-labelledby="t3-group-members-heading">
    <section className="t3-group-members-pane">
      <div className="t3-group-mgmt-head">
        <span className="t3-group-management-icon"><Icon name="users" size={20} /></span>
        <h3 id="t3-group-members-heading">Sinh viên trong nhóm</h3>
        {roster && <span className="t3-status-pill" data-tone="teal">{members.length} sinh viên</span>}
      </div>
      {read.loading ? <LoadingState label="Đang tải danh sách sinh viên…" /> : !roster ? <div className="t3-group-roster-empty">
        <Notice tone="error" message={read.error || 'Danh sách vừa thay đổi. Vui lòng tải lại nhóm.'} />
        <button type="button" className="secondary" onClick={changed}>Tải lại nhóm</button>
      </div> : members.length === 0 ? <p className="t3-group-roster-empty">Nhóm này chưa có sinh viên.</p> : <>
        <label className="t3-group-search">Tìm sinh viên<input type="search" value={query} placeholder="Nhập họ và tên" onChange={e=>setQuery(e.target.value)} /></label>
        {visible.length > 0 ? <div className="t3-table-scroll" role="region" aria-label="Danh sách sinh viên trong nhóm" tabIndex={0}>
          <table><thead><tr><th scope="col">Họ và tên</th><th scope="col">Trạng thái thực tập</th></tr></thead>
            <tbody>{visible.map(student => <tr key={student.caseId}>
              <th scope="row">{studentName(student)}</th>
              <td><span className="t3-case-state" data-state={student.state}>{caseStateLabel(student.state)}</span></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="t3-group-roster-empty" role="status">Không tìm thấy sinh viên phù hợp.</p>}
      </>}
    </section>
    {roster && <div className="t3-group-forms-pane">
      <details>
        <summary><span className="t3-group-management-icon"><Icon name="plus" size={18} /></span>
          <span>Thêm sinh viên vào nhóm</span><Icon name="chevron-down" size={16} /></summary>
        {unassigned.length > 0 ? <form onSubmit={event => void submit('add', event)}>
          <label>Sinh viên chưa xếp nhóm<select required disabled={busy} value={addChoice?.caseId || ''}
            onChange={event => updateChoice(setAddId, event.target.value)}>
            <option value="">Chọn sinh viên…</option>
            {unassigned.map(student => <option key={student.caseId} value={student.caseId}>{studentName(student)}</option>)}
          </select></label>
          <button disabled={busy || !addChoice}>Thêm vào nhóm</button>
        </form> : <p>Đợt này không còn sinh viên chờ xếp nhóm.</p>}
      </details>
      {movable.length > 0 && targets.length > 0 && <details>
        <summary><span className="t3-group-management-icon"><Icon name="arrow-right" size={18} /></span>
          <span>Chuyển sinh viên sang nhóm khác</span><Icon name="chevron-down" size={16} /></summary>
        <form onSubmit={event => void submit('move', event)}>
          <label>Sinh viên cần chuyển<select required disabled={busy} value={moveChoice?.caseId || ''}
            onChange={event => updateChoice(setMoveId, event.target.value)}>
            <option value="">Chọn sinh viên…</option>
            {movable.map(student => <option key={student.caseId} value={student.caseId}>{studentName(student)}</option>)}
          </select></label>
          <label>Nhóm đến<select required disabled={busy} value={target?.groupId || ''}
            onChange={event => updateChoice(setTargetId, event.target.value)}>
            <option value="">Chọn nhóm…</option>
            {targets.map(item => <option key={item.groupId} value={item.groupId}>
              {groupLabels.get(item.groupId) || formatGroupTitle(item)} · {item.caseIds.length} sinh viên
            </option>)}
          </select></label>
          <label>Lý do chuyển nhóm<select required disabled={busy} value={reason}
            onChange={event => updateChoice(setReason, event.target.value)}>
            <option value="">Chọn lý do…</option>
            {moveReasons.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
          </select></label>
          <button disabled={busy || !moveChoice || !target || !validReason}>Chuyển sinh viên</button>
        </form>
      </details>}
    </div>}
    {feedback && <Notice message={feedback.message} tone={feedback.tone} />}
  </section>;
}
