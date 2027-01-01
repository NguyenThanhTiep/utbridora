import { useEffect, useState } from 'react';
import type { Me } from '../../api';
import { EmptyState, LoadingState } from '../../components';
import { DateInput } from '../../ui/DateInput';
import { useMyInternshipCases } from '../student/my-cases';
import { FoundationPreview, type DataflowPreviewState } from './FoundationPreview';
import { currentMonday, isMonday } from './model';
import { DataflowWorkspace } from './DataflowWorkspace';
export type { DataflowPreviewState } from './FoundationPreview';

// Explicit fixture entry preserves the G1 tests; the application always supplies its native viewer.
type Props = { me: Me; initialState?: never } | { initialState: DataflowPreviewState; me?: never };
export function DataflowPage(props: Props) {
  return props.me ? <AuthorizedDataflow me={props.me} /> : <FoundationPreview initialState={props.initialState} />;
}
function AuthorizedDataflow({ me }: { me: Me }) {
  const cases = useMyInternshipCases(me.userId);
  const [selected, setSelected] = useState(''), [week, setWeek] = useState(currentMonday);
  const [dirty, setDirty] = useState(false), [closed, setClosed] = useState(false);
  const choices = closed ? [] : cases.items?.filter(item => item.state === 'IN_PROGRESS') ?? [];
  const selectedCase = choices.find(item => item.caseId === selected) ?? (choices.length === 1 ? choices[0] : undefined);
  useEffect(() => {
    const close = () => { setClosed(true); setSelected(''); setDirty(false); };
    window.addEventListener('session-expired', close);
    window.addEventListener('dataflow:scope-invalid', close);
    return () => { window.removeEventListener('session-expired', close); window.removeEventListener('dataflow:scope-invalid', close); };
  }, []);
  const change = (action: () => void) => {
    if (!dirty || window.confirm('Lựa chọn chưa xác nhận sẽ mất khi đổi phạm vi. Tiếp tục?')) { setDirty(false); action(); }
  };
  return <div className="stack dataflow-shell" data-draft-ignore>
    <header className="panel dataflow-panel">
      <div className="dataflow-panel-head"><div><p className="dataflow-kicker">Minh chứng thực tập</p>
        <h2>DataFlow</h2><p className="dataflow-muted">Đối soát hai nguồn, xác nhận nội dung và chuyển báo cáo tuần.</p></div>
        <span className="dataflow-badge">Không gian sinh viên</span></div>
      <div className="dataflow-context-controls">
        <label>Hồ sơ thực tập<select value={selectedCase?.caseId ?? ''} disabled={closed || !choices.length}
          onChange={event => change(() => setSelected(event.target.value))}>
          <option value="">Chọn hồ sơ có quyền truy cập</option>
          {choices.map(item => <option key={item.caseId} value={item.caseId}>{item.enterpriseName} · {item.termCode}</option>)}
        </select></label>
        <label>Ngày đầu tuần (thứ Hai)<DateInput type="date" value={week} disabled={closed}
          onChange={event => change(() => setWeek(event.target.value))} aria-invalid={!isMonday(week)}
          aria-describedby={!isMonday(week) ? 'dataflow-week-error' : undefined} /></label>
      </div>
      {!isMonday(week) && <p id="dataflow-week-error" role="alert">Chọn ngày thứ Hai để xem đúng tuần báo cáo.</p>}
    </header>
    {closed ? <section className="panel dataflow-panel"><p role="alert">Phiên hoặc quyền đã thay đổi. Dữ liệu đã được xóa khỏi màn hình.</p>
      <button type="button" onClick={() => { cases.retry(); setClosed(false); }}>Xác minh lại phạm vi</button></section>
      : cases.error ? <section className="panel dataflow-panel"><p role="alert">{cases.error}</p>
        <button type="button" onClick={cases.retry}>Tải lại hồ sơ</button></section>
      : cases.items === null ? <LoadingState label="Đang đọc hồ sơ thực tập của bạn…" />
      : !choices.length ? <EmptyState title="Chưa có hồ sơ đang thực tập" description="DataFlow sử dụng hồ sơ thực tập hiện hành do UTBridora cấp quyền." />
      : selectedCase && isMonday(week) ? <DataflowWorkspace key={me.userId + ':' + selectedCase.caseId + ':' + week}
        scope={{ caseId: selectedCase.caseId, weekStart: week }} context={selectedCase} displayName={me.displayName} onDirty={setDirty} />
      : <EmptyState title="Chọn hồ sơ và tuần" description="Chỉ các hồ sơ của chính bạn được sử dụng trong DataFlow." />}
  </div>;
}
