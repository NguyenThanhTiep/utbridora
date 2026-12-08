import { useEffect, useState } from 'react';
import {Badge,Empty,Icon,Loading,Notice,SectionTitle,Steps} from '../../workspace-ui';
import './placement-candidates.css';
import type { Cohort, WorkspaceAssignment } from '../types';
import { accessLost, workflowError, workflowRead } from '../workflow-api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';

type Candidate = {
  placementId: string; placementState: string; caseState: string | null; selectable: boolean; reasonCode: string;
  allowedIdentityFields: string[]; displayName: string | null; studentCode: string | null;
};
type CandidatePage = {
  cohortVersion: number; content: Candidate[]; page: number; size: number; totalElements: number; totalPages: number;
};
type BatchResult = { cohortId: string; version: number; items: { placementId: string; outcome: string; reasonCode: string }[] };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reason(code: string) {
  return code === 'NONE' ? 'Có thể tiếp nhận' : code === 'WAITING_HANDOFF' ? 'Chờ bàn giao hồ sơ từ nhà trường'
    : code === 'ALREADY_PRESENT' ? 'Đã có trong đợt này' : 'Chưa đủ điều kiện tiếp nhận';
}
function identity(row: Candidate) {
  return [row.allowedIdentityFields.includes('displayName') && row.displayName,
    row.allowedIdentityFields.includes('studentCode') && row.studentCode].filter(Boolean).join(' · ')
    || 'Thông tin sinh viên chưa được cấp quyền';
}
function valid(value: CandidatePage, page: number) {
  return value && value.page === page && value.size === 25 && Number.isSafeInteger(value.cohortVersion) && value.cohortVersion > 0
    && Number.isSafeInteger(value.totalElements) && value.totalElements >= 0 && Number.isSafeInteger(value.totalPages)
    && value.totalPages === Math.ceil(value.totalElements / 25) && Array.isArray(value.content) && value.content.length <= 25
    && new Set(value.content.map(row => row.placementId)).size === value.content.length
    && value.content.every(row => uuid.test(row.placementId) && ['APPROVED', 'ACTIVE'].includes(row.placementState)
      && typeof row.selectable === 'boolean' && ['NONE', 'WAITING_HANDOFF', 'ALREADY_PRESENT', 'PLACEMENT_UNAVAILABLE'].includes(row.reasonCode)
      && row.selectable === (row.reasonCode === 'NONE') && (!row.selectable || ['WAITING_START', 'IN_PROGRESS'].includes(row.caseState || ''))
      && Array.isArray(row.allowedIdentityFields) && row.allowedIdentityFields.every(field => ['displayName', 'studentCode'].includes(field))
      && (row.displayName === null || typeof row.displayName === 'string') && (row.studentCode === null || typeof row.studentCode === 'string'));
}

export function PlacementCandidateSelector({ assignment, cohort, changed, denied, lockChanged }: {
  assignment: WorkspaceAssignment; cohort: Cohort; changed: () => void; denied: () => void; lockChanged: (locked: boolean) => void;
}) {
  const [page, setPage] = useState(0), [reload, setReload] = useState(0), [query, setQuery] = useState('');
  const [data, setData] = useState<CandidatePage | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Record<string, Candidate>>({}), [review, setReview] = useState(false);
  const [result, setResult] = useState<BatchResult | null>(null);
  const command = useWorkflowCommand(assignment.id, denied), locked = command.busy || command.pending;
  const path = `/t3/cohorts/${encodeURIComponent(cohort.cohortId)}`;
  useEffect(() => { lockChanged(locked); return () => lockChanged(false); }, [locked, lockChanged]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setData(null);
    workflowRead<CandidatePage>(path + `/placement-candidates?page=${page}&size=25`, assignment.id, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        if (!valid(value, page)) throw new Error('Invalid candidate page');
        if (value.cohortVersion !== cohort.version) {
          setSelected({}); setReview(false); setError('Đợt thực tập đã thay đổi. Bấm tải lại đợt để dùng phiên bản mới.'); return;
        }
        setData(value);
        // A refreshed page may have become unavailable. Never keep those rows selected.
        setSelected(previous => {
          const next = { ...previous };
          value.content.forEach(row => { if (next[row.placementId]) { if (row.selectable) next[row.placementId] = row; else delete next[row.placementId]; } });
          return next;
        });
      }).catch(failure => {
        if (controller.signal.aborted) return;
        setSelected({}); setReview(false); setError(workflowError(failure)); if (accessLost(failure)) denied();
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, assignment.id, cohort.version, page, reload]);
  const rows = data?.content.filter(row => identity(row).toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))) || [];
  const selections = Object.values(selected).sort((a, b) => a.placementId.localeCompare(b.placementId));
  function toggle(row: Candidate, checked: boolean) {
    if (locked || !row.selectable) return;
    setSelected(previous => {
      const next = { ...previous }; if (checked && Object.keys(next).length < 1000) next[row.placementId] = row; else if (!checked) delete next[row.placementId];
      return next;
    }); setReview(false); setResult(null);
  }
  return <div className="placement-candidates" aria-label="Chọn sinh viên tiếp nhận">
    <SectionTitle title="Chọn sinh viên tiếp nhận" icon="users" description="Tiếp nhận đã được trường phê duyệt trong đúng doanh nghiệp, trường và kỳ đang chọn."/>
    <Steps items={["Chọn sinh viên","Kiểm tra danh sách","Hoàn tất tiếp nhận"]} current={result?2:review?1:0}/>
    <p className="placement-candidate-privacy"><Icon name="shield" size={16}/>Tên và MSSV hiển thị theo quyền chia sẻ hiện hành.</p>
    {loading && <Loading label="Đang tải sinh viên…"/>}
    {error && <Notice tone="danger">{error}</Notice>}
    {!locked && <div className="button-row">
      <button className="secondary" disabled={loading} onClick={() => { setReview(false); setReload(n => n + 1); }}>Tải lại danh sách sinh viên</button>
      <button className="secondary" onClick={changed}>Tải lại đợt</button>
    </div>}
    {data && !review && <>
      <label>Tìm trong trang<input type="search" value={query} disabled={locked} placeholder="Tên hoặc MSSV được chia sẻ" onChange={e => setQuery(e.target.value)} /></label>
      <div className="placement-candidate-selection"><strong>{data.totalElements} tiếp nhận · Trang {page + 1}/{Math.max(1, data.totalPages)}</strong><Badge tone={selections.length?"info":"neutral"}>Đã chọn {selections.length}/1000</Badge></div>
      <div className="button-row">
        <button className="secondary" disabled={locked || !rows.some(row => row.selectable)} onClick={() => {
          setSelected(previous => { const next = { ...previous }; rows.filter(row => row.selectable).forEach(row => { if (Object.keys(next).length < 1000) next[row.placementId] = row; }); return next; });
        }}>Chọn các dòng hợp lệ đang hiển thị</button>
        <button className="secondary" disabled={locked || !selections.length} onClick={() => setSelected({})}>Bỏ chọn tất cả</button>
      </div>
      <div className="t3-table-scroll"><table><thead><tr><th>Chọn</th><th>Sinh viên</th><th>Tiếp nhận</th><th>Điều kiện</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.placementId} className={selected[row.placementId]?"is-selected":""}>
          <td><input type="checkbox" aria-label={'Chọn ' + identity(row) + ' · ' + row.placementId.slice(-8)} checked={!!selected[row.placementId]}
            disabled={locked || !row.selectable || selections.length >= 1000 && !selected[row.placementId]} onChange={e => toggle(row, e.target.checked)} /></td>
          <td>{identity(row)}</td><td><details><summary>Mã tiếp nhận · {row.placementId.slice(-8)}</summary><code>{row.placementId}</code></details></td>
          <td><Badge tone={row.selectable?"success":row.reasonCode==="WAITING_HANDOFF"?"warning":"neutral"}>{reason(row.reasonCode)}</Badge></td>
        </tr>)}</tbody></table></div>
      {!rows.length && <Empty title="Không có sinh viên phù hợp trong trang này." icon="search">Thử đổi nội dung tìm kiếm hoặc chuyển sang trang khác.</Empty>}
      <div className="placement-candidate-pagination">
        <button className="secondary" disabled={locked || page === 0} onClick={() => { setQuery(''); setPage(p => p - 1); }}>Trang trước</button>
        <button className="secondary" disabled={locked || page + 1 >= data.totalPages} onClick={() => { setQuery(''); setPage(p => p + 1); }}>Trang sau</button>
        <button disabled={locked || !selections.length} onClick={() => setReview(true)}>Kiểm tra {selections.length} sinh viên đã chọn</button>
      </div>
    </>}
    {review && <section className="stack placement-candidate-review" aria-label="Xác nhận danh sách sinh viên">
      <h4>Kiểm tra trước khi tiếp nhận vào {cohort.name}</h4>
      <ul>{selections.map(row => <li key={row.placementId}>{identity(row)} · Tiếp nhận {row.placementId.slice(-8)}</li>)}</ul>
      <p>Hệ thống sẽ kiểm tra lại trạng thái và phạm vi khi xác nhận. Những hồ sơ không còn hợp lệ sẽ không được thêm vào đợt.</p>
      <div className="button-row"><button className="secondary" disabled={locked} onClick={() => setReview(false)}>Quay lại chọn</button>
        <button disabled={locked || !selections.length} onClick={() => command.run<BatchResult>(path + '/members:batch', {
          expectedVersion: cohort.version, placementIds: selections.map(row => row.placementId), previewId: null, fileHash: null
        }, value => { setResult(value); setSelected({}); setReview(false); setData(null); })}>Xác nhận tiếp nhận {selections.length} sinh viên</button></div>
    </section>}
    <CommandFeedback command={command} />
    {result && <div className="placement-candidate-result" role="status"><SectionTitle title="Đã xử lý danh sách tiếp nhận." icon="check-circle" description="Kiểm tra kết quả từng hồ sơ bên dưới rồi tải phiên bản đợt mới để tiếp tục."/><ul>{result.items.map(item => <li key={item.placementId}>
      Tiếp nhận {item.placementId.slice(-8)}: {item.outcome === 'ADDED' ? 'Đã nhận vào đợt' : item.outcome === 'ALREADY_PRESENT' ? 'Đã có trong đợt' : 'Không được thêm — cần kiểm tra lại điều kiện'}
    </li>)}</ul><button onClick={changed}>Tải phiên bản đợt mới</button></div>}
  </div>;
}
