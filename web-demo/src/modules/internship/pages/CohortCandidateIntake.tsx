import { useEffect, useState } from 'react';
import { Icon, LoadingState, Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import { formatDateDMY } from '../../../ui/dateFormat';
import { useManagementRead } from '../management/read';
import type { Cohort, WorkspaceAssignment } from '../types';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { uuidPattern, validVersion } from '../workflow';

type Candidate = {
  placementId: string; studentUserId: string; studentName: string; state: string | null;
  startDate: string | null; endDate: string | null; alreadyPresent: boolean; canIntake: boolean;
};
type Candidates = { cohortId: string; cohortVersion: number; content: Candidate[]; page: number; size: number; totalElements: number; totalPages: number };
type Batch = { cohortId: string; version: number; items: { placementId: string; caseId: string | null; outcome: string; reasonCode: string }[] };

export function CohortCreator({ assignment, changed, denied }: { assignment: WorkspaceAssignment; changed: (id?: string) => void; denied: () => void }) {
  const [code, setCode] = useState(''), [name, setName] = useState('');
  const command = useWorkflowCommand(assignment.id, denied);
  return <details className="t3-operation-card t3-cohort-creator"><summary>Tạo đợt thực tập</summary><form className="stack" onSubmit={e => {
    e.preventDefault(); command.run<Cohort>('/t3/cohorts', { termId: assignment.scope.termId, code: code.trim(), name: name.trim() }, value => {
      if (value.schoolOrgId !== assignment.scope.schoolOrgId || value.enterpriseOrgId !== assignment.scope.enterpriseOrgId || value.termId !== assignment.scope.termId) { denied(); return; }
      changed(value.cohortId);
    });
  }}><fieldset disabled={command.busy || command.pending}><label>Mã đợt<input value={code} maxLength={64} required onChange={e => setCode(e.target.value)} /></label>
    <label>Tên đợt<input value={name} maxLength={200} required onChange={e => setName(e.target.value)} /></label><button disabled={!code.trim() || !name.trim()}>Tạo đợt trong kỳ đã chọn</button></fieldset><CommandFeedback command={command} /></form></details>;
}

export function CohortCandidateIntake({ assignment, cohort, changed, denied }: { assignment: WorkspaceAssignment; cohort: Cohort; changed: () => void; denied: () => void }) {
  const [query, setQuery] = useState(''), [search, setSearch] = useState(''), [page, setPage] = useState(0), [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set()), [result, setResult] = useState<Batch | null>(null);
  const command = useWorkflowCommand(assignment.id, denied);
  const blocked = command.busy || command.pending;
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(query.trim()); setPage(0); }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);
  const path = '/t3/cohorts/' + encodeURIComponent(cohort.cohortId);
  const params = new URLSearchParams({ expectedCohortVersion: String(cohort.version), search, page: String(page), size: '25' });
  const read = useManagementRead<Candidates>(result ? null : path + '/placements/candidates?' + params, assignment.id, revision);
  const data = read.data;
  const valid = !!data && data.cohortId === cohort.cohortId && data.cohortVersion === cohort.version && Array.isArray(data.content)
    && data.page === page && data.content.every(item => uuidPattern.test(item.placementId) && uuidPattern.test(item.studentUserId)
      && typeof item.studentName === 'string' && typeof item.canIntake === 'boolean' && typeof item.alreadyPresent === 'boolean');
  const rows = valid ? data.content : [];
  const pickable = rows.filter(item => item.canIntake && !item.alreadyPresent);
  const allChecked = pickable.length > 0 && pickable.every(item => selected.has(item.placementId));
  function toggle(ids: string[], checked: boolean) {
    if (blocked || !!result) return;
    setSelected(previous => {
      const next = new Set(previous);
      for (const id of ids) { if (checked && next.size < 1000) next.add(id); else if (!checked) next.delete(id); }
      return next;
    });
  }
  function refresh() { setSelected(new Set()); setRevision(value => value + 1); command.setMessage(''); }
  function intake() {
    if (!selected.size || !valid || read.loading || blocked) return;
    const placementIds = [...selected].sort();
    command.run<Batch>(path + '/members:batch', { expectedVersion: cohort.version, placementIds, previewId: null, fileHash: null }, value => {
      if (value.cohortId !== cohort.cohortId || !validVersion(value.version) || value.version <= cohort.version || !Array.isArray(value.items)
        || value.items.length !== placementIds.length || new Set(value.items.map(item => item.placementId)).size !== placementIds.length
        || value.items.some(item => !selected.has(item.placementId) || !['ADDED', 'ALREADY_PRESENT', 'INVALID'].includes(item.outcome))) { denied(); return; }
      setResult(value); setSelected(new Set());
    });
  }
  return <section className="panel t3-placement-intake" aria-label="Tiếp nhận sinh viên vào đợt">
    <div className="t3-intake-heading"><div><h3>Tiếp nhận sinh viên vào đợt</h3><p>Chọn sinh viên đã được nhà trường duyệt tiếp nhận, đúng phạm vi đợt đang xem.</p></div>
      {!result && <button type="button" className="secondary" disabled={blocked || read.loading} onClick={refresh}><Icon name="refresh" size={16} />Tải lại danh sách</button>}</div>
    {!result && <><div className="t3-intake-toolbar"><label>Tìm sinh viên<input type="search" placeholder="Nhập tên sinh viên" maxLength={120} value={query} disabled={blocked} onChange={e => { setQuery(e.target.value); setSelected(new Set()); }} /></label>
      <span className="muted">{valid ? data.totalElements + ' sinh viên' : 'Danh sách theo đợt'}</span></div>
      {read.loading ? <LoadingState label="Đang tải danh sách sinh viên…" /> : read.error ? <div className="t3-intake-message"><Notice message={read.error} tone="error" />
        <button type="button" className="secondary" disabled={blocked} onClick={read.status === 409 ? changed : refresh}>{read.status === 409 ? 'Tải phiên bản đợt mới' : 'Thử tải lại'}</button></div>
        : data && !valid ? <Notice message="Không thể xác nhận danh sách thuộc đợt đang xem. Hãy tải lại đợt thực tập." tone="error" />
        : valid && rows.length === 0 ? <div className="t3-intake-empty"><Icon name="users" size={24} /><h4>{search ? 'Không tìm thấy sinh viên phù hợp' : 'Chưa có sinh viên để tiếp nhận'}</h4>
          <p>{search ? 'Thử tìm bằng tên khác hoặc xóa nội dung tìm kiếm.' : 'Sinh viên sẽ xuất hiện khi lượt tiếp nhận đã được trường duyệt và hồ sơ thực tập đã sẵn sàng.'}</p></div>
        : valid && <><div className="t3-intake-selection"><label><input type="checkbox" aria-label="Chọn tất cả sinh viên trong trang" disabled={blocked || !pickable.length} checked={allChecked} onChange={e => toggle(pickable.map(item => item.placementId), e.target.checked)} />Chọn tất cả trong trang</label>
          <span>{pickable.length} sinh viên sẵn sàng</span></div><div className="t3-table-scroll t3-intake-table"><table><thead><tr>
          <th className="t3-intake-check" aria-label="Chọn sinh viên" />
          <th scope="col">Sinh viên</th><th scope="col">Thời gian thực tập</th><th scope="col">Trạng thái</th>
        </tr></thead><tbody>{rows.map(item => <tr key={item.placementId} className={selected.has(item.placementId) ? 'is-selected' : undefined}>
          <td className="t3-intake-check"><input type="checkbox" aria-label={'Chọn sinh viên ' + item.studentName} disabled={blocked || !item.canIntake || item.alreadyPresent}
            checked={selected.has(item.placementId)} onChange={e => toggle([item.placementId], e.target.checked)} /></td>
          <th scope="row">{item.studentName}</th><td data-label="Thời gian thực tập">{item.startDate && item.endDate ? formatDateDMY(item.startDate) + ' – ' + formatDateDMY(item.endDate) : '—'}</td>
          <td data-label="Trạng thái"><span className="t3-status-pill" data-tone={item.alreadyPresent ? 'neutral' : item.canIntake ? 'teal' : 'amber'}>{item.alreadyPresent ? 'Đã có trong đợt' : item.canIntake ? 'Sẵn sàng tiếp nhận' : 'Chưa đủ điều kiện'}</span></td>
        </tr>)}</tbody></table></div>
          {data.totalPages > 1 && <PagerNav page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} busy={blocked} unitLabel="sinh viên" prevLabel="Trang trước" nextLabel="Trang sau"
            ariaLabel="Phân trang sinh viên tiếp nhận" onChange={setPage} />}</>}
      <div className="t3-intake-footer"><span>{selected.size ? 'Đã chọn ' + selected.size + ' sinh viên' : 'Chọn sinh viên trong danh sách để tiếp tục.'}</span>
        <button type="button" disabled={blocked || !selected.size || !valid || read.loading || query.trim() !== search} onClick={intake}>{selected.size ? 'Tiếp nhận ' + selected.size + ' sinh viên' : 'Tiếp nhận sinh viên'}</button></div></>}
    {result && <div className="t3-intake-result" role="status"><Icon name="check" size={24} /><div><h4>Đã xử lý danh sách tiếp nhận</h4>
      <p>Đã thêm {result.items.filter(item => item.outcome === 'ADDED').length}; đã có {result.items.filter(item => item.outcome === 'ALREADY_PRESENT').length}; không hợp lệ {result.items.filter(item => item.outcome === 'INVALID').length}.</p>
      {result.items.some(item => item.outcome === 'INVALID') && <p>Một số hồ sơ đã thay đổi hoặc không còn đủ điều kiện. Tải lại danh sách để kiểm tra.</p>}
      <button type="button" className="secondary" onClick={changed}>Tải phiên bản đợt mới</button></div></div>}
    <CommandFeedback command={command} />
  </section>;
}
