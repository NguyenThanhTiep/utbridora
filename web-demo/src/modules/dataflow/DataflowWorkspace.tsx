import { useEffect, useRef, useState } from 'react';
import { EmptyState, LoadingState } from '../../components';
import type { Command, Confirmation, ConfirmationRequest, Delivery, EventHistory, HandoffRequest,
  Overview, Plan, Projection, Refresh, Revision, Scope, Snapshot, Vector } from './contracts';
import * as client from './dataflowApi';
import { codepoints, coverageLabel, emptyPlan, planSize, retryBinding, statusLabel, updateAllowed } from './model';
import { EvidenceDrawer } from './EvidenceDrawer';

const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
function Timestamp({ value }: { value?: string | null }) {
  return value && Number.isFinite(Date.parse(value)) ? <time dateTime={value}>{time.format(new Date(value))}</time> : <>Chưa xác minh</>;
}
const counterNames: Record<string, string> = { inputOccurrences: 'Dòng tiếp nhận', acceptedSourceVersions: 'Phiên bản hợp lệ',
  duplicates: 'Dòng trùng', invalid: 'Dòng không hợp lệ', distinctWorks: 'Công việc có minh chứng', selectedWorks: 'Công việc được chọn',
  selectedEvidence: 'Minh chứng được chọn', conflictFlags: 'Dấu hiệu mâu thuẫn', conflictGroups: 'Nhóm mâu thuẫn' };
const warningLabel: Record<string, string> = { EMPTY_SOURCE: 'Nguồn rỗng đã được xử lý. Xác nhận bạn đã kiểm tra nguồn này.',
  MISSING_CONTENT: 'Thiếu nội dung cần thiết để xác minh.', EMPTY_JOURNAL: 'Nhật ký tuần rỗng.', EMPTY_TASK: 'Nguồn nhiệm vụ tuần rỗng.' };
const vectorEqual = (a: Vector | null, b: Vector) => !!a && JSON.stringify(a) === JSON.stringify(b);
function ProjectionView({ projection, label }: { projection: Projection; label: string }) {
  const [section, setSection] = useState('completedWork');
  const sections = [['completedWork', 'Việc đã làm', 10000], ['difficulties', 'Khó khăn', 5000], ['nextPlan', 'Kế hoạch tiếp theo', 5000]] as const;
  return <section className="dataflow-projection" aria-label={label}>
    <div className="dataflow-segments" aria-label="Phần nội dung báo cáo">{sections.map(([key,title]) => <button className="secondary" type="button" key={key}
      aria-pressed={section === key} onClick={() => setSection(key)}>{title}</button>)}</div>
    {sections.filter(([key]) => key === section).map(([key,title,max]) => <div key={key} className="dataflow-report-text" tabIndex={0} role="region" aria-label={title}>
      <h4>{title} <small>{codepoints(projection[key])}/{max} ký tự</small></h4><p>{projection[key] || 'Không có khó khăn phát sinh.'}</p></div>)}
    <p className="dataflow-muted">{projection.evidenceFileIds.length} tệp đính kèm báo cáo. Minh chứng nguồn được giữ riêng.</p>
  </section>;
}
function revisionKey(row: Revision) { return row.reportId + ':' + row.revisionNo + ':' + row.entityVersion; }
function mergeRevisions(previous: Revision[], incoming: Revision[]) {
  const result = new Map(previous.map(row => [revisionKey(row), row]));
  incoming.forEach(row => result.set(revisionKey(row), row));
  return [...result.values()].sort((a, b) => b.revisionNo - a.revisionNo || b.entityVersion - a.entityVersion);
}

export function DataflowWorkspace({ scope, onDirty }: {
  scope: Scope; onDirty: (dirty: boolean) => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null), [base, setBase] = useState<Vector | null>(null);
  const [plan, setPlan] = useState<Plan>(emptyPlan), [preview, setPreview] = useState<Confirmation | null>(null);
  const [snapshot, setSnapshot] = useState<Pick<Snapshot, 'snapshotId' | 'snapshotVersion' | 'snapshotKind'> | null>(null);
  const [feedback, setFeedback] = useState<Refresh | null>(null), [revisions, setRevisions] = useState<Revision[]>([]);
  const [delivered, setDelivered] = useState<Delivery | null>(null), [intended, setIntended] = useState<HandoffRequest | null>(null);
  const [selectedCommand, setSelectedCommand] = useState(''), [events, setEvents] = useState<EventHistory | null>(null);
  const [busy, setBusy] = useState(''), [failure, setFailure] = useState<Error | null>(null), [message, setMessage] = useState('');
  const [tab, setTab] = useState<'overview' | 'evidence' | 'report'>('overview'), [filter, setFilter] = useState('');
  const [table, setTable] = useState<'works' | 'evidence'>('works');
  const [drawer, setDrawer] = useState<{ evidenceId?: string; workId?: string } | null>(null);
  const [stale, setStale] = useState(false), [consent, setConsent] = useState(false), [confirmedReview, setConfirmedReview] = useState(false);
  const [confirmUncertain, setConfirmUncertain] = useState(false);
  const lifetime = useRef<AbortController | null>(null), locked = useRef(false), planRef = useRef(plan), baseRef = useRef(base);
  const drawerOpener = useRef<HTMLElement | null>(null);
  const confirmIntent = useRef<{ key: string; body: ConfirmationRequest } | null>(null);
  planRef.current = plan; baseRef.current = base;
  const dirty = planSize(plan) > 0;
  const commands = overview?.commands ?? [];
  const command = commands.find(item => item.commandId === selectedCommand) ?? commands[0];
  const deliveryProjection = delivered?.receipt.projection ?? command?.delivery?.projection ?? null;
  const deliveryReportId = delivered?.receipt.reportId ?? command?.delivery?.reportId;
  const canUpdate = updateAllowed(feedback, deliveryProjection) && feedback?.current?.reportId === deliveryReportId;
  const pendingCommand = !!intended && delivered?.receipt.commandId !== intended.commandId
    && !(feedback?.recovery?.commandId === intended.commandId && feedback.commitOutcome === 'COMMITTED');
  const hasCreate = commands.some(item => item.action === 'CREATE') || !!delivered || !!feedback?.current || !!intended;

  function acceptOverview(value: Overview) {
    if (value.caseId !== scope.caseId || value.weekStart !== scope.weekStart || !value.versions || !Array.isArray(value.commands))
      throw Error('Phản hồi không khớp phạm vi. Dừng đọc dữ liệu.');
    if (baseRef.current && !vectorEqual(baseRef.current, value.versions) && planSize(planRef.current)) setStale(true);
    if (!planSize(planRef.current)) { setBase(value.versions); baseRef.current = value.versions; }
    setOverview(value);
  }
  function acceptFeedback(value: Refresh) {
    setFeedback(previous => {
      const old = previous?.current, next = value.current;
      if (old && next && old.reportId === next.reportId && (next.revisionNo < old.revisionNo
        || next.revisionNo === old.revisionNo && next.entityVersion < old.entityVersion))
        return { ...previous!, syncState: 'UNVERIFIED', comparison: 'UNVERIFIED' };
      return value;
    });
    setRevisions(previous => mergeRevisions(previous, value.history));
    setConsent(false);
  }
  async function run(label: string, action: (signal: AbortSignal) => Promise<void>) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || locked.current) return;
    locked.current = true; setBusy(label); setFailure(null); setMessage('');
    try { await action(signal); }
    catch (error) {
      if (!signal.aborted) {
        const value = error instanceof Error ? error : Error('Không xử lý được yêu cầu.');
        setFailure(value);
        if (value instanceof client.DataflowError && value.status === 409) { setStale(true); setPreview(null); }
      }
    } finally { if (!signal.aborted) { locked.current = false; setBusy(''); } }
  }
  useEffect(() => {
    const controller = new AbortController(); lifetime.current = controller; locked.current = false;
    void run('Đang đọc dữ liệu tuần…', async signal => { const value = await client.readOverview(scope, signal); if (!signal.aborted) acceptOverview(value); });
    return () => { controller.abort(); lifetime.current = null; onDirty(false); };
  }, [scope.caseId, scope.weekStart]);
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty && !confirmUncertain) return;
    const leave = (event: Event) => { if (!window.confirm('Đề xuất chưa xác nhận có thể mất khi rời DataFlow. Tiếp tục?')) event.preventDefault(); };
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('demand-before-leave', leave); window.addEventListener('beforeunload', unload);
    return () => { window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload); };
  }, [dirty, confirmUncertain]);
  function editPlan(value: Plan) {
    setPlan(value); planRef.current = value; setPreview(null); setSnapshot(null); setConfirmedReview(false); setConsent(false);
    setMessage('Chưa lưu — sẽ lưu khi xác nhận.');
  }
  const load = () => run('Đang làm mới dữ liệu…', async signal => {
    const value = await client.readOverview(scope, signal); if (signal.aborted) return;
    acceptOverview(value); setMessage('Đã đọc trạng thái hiện hành. Lựa chọn chưa xác nhận được giữ.');
  });
  const openDetail = (target: { evidenceId?: string; workId?: string }) => {
    drawerOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return run('Đang mở chi tiết…', async signal => {
    const value = await client.readEvidence(scope, signal); if (signal.aborted) return;
    acceptOverview(value);
    if (target.evidenceId && !value.results.some(item => item.resultId === target.evidenceId)
      || target.workId && !value.works.some(item => item.workId === target.workId)) throw Error('Mục đã thay đổi. Đọc lại danh sách.');
    setDrawer(target);
    });
  };
  const previewPlan = () => run('Đang tính bản xem trước…', async signal => {
    if (!base || stale || confirmUncertain) return;
    setPreview(null); setSnapshot(null); setConfirmedReview(false); setConsent(false);
    const result = await client.confirm({ ...scope, mode: 'PREVIEW', expected: base, proposal: plan }, null, signal);
    if (signal.aborted) return;
    setPreview(result.data); setSnapshot(null); setConfirmedReview(false); setTab('report');
    setMessage(result.data.reportReady ? 'Bản xem trước do máy chủ tính. Kiểm tra trước khi xác nhận.' : 'Bản xem trước chỉ lưu quyết định; chưa có nội dung chuyển báo cáo.');
  });
  const confirmPlan = () => run('Đang xác nhận…', async signal => {
    if (!base || !preview || !confirmedReview || stale || confirmUncertain) return;
    const body: ConfirmationRequest = { ...scope, mode: 'CONFIRM', expected: base, proposal: plan, expectedProjection: preview.projection };
    const intent = { body, key: crypto.randomUUID() }; confirmIntent.current = intent;
    let result;
    try { result = await client.confirm(body, intent.key, signal); }
    catch (error) {
      if (!signal.aborted && !(error instanceof client.DataflowError && [400, 401, 403, 404, 409, 422, 429].includes(error.status))) setConfirmUncertain(true);
      throw error;
    }
    if (signal.aborted) return;
    if (!result.data.snapshotId || !result.data.snapshotVersion) throw Error('Chưa nhận được định danh bản xác nhận.');
    setSnapshot({ snapshotId: result.data.snapshotId, snapshotVersion: result.data.snapshotVersion, snapshotKind: result.data.snapshotKind });
    setPreview(result.data); setPlan(emptyPlan()); planRef.current = emptyPlan(); setConfirmedReview(false); confirmIntent.current = null;
    const value = await client.readOverview(scope, signal); if (signal.aborted) return;
    acceptOverview(value); setStale(false); setMessage('Đã xác nhận. Bản xác nhận được lưu bất biến tại máy chủ.');
  });
  async function observe(signal: AbortSignal, chosen?: Command, beforeRevisionNo?: number) {
    const commandId = chosen?.commandId ?? intended?.commandId ?? delivered?.receipt.commandId;
    const result = await client.refresh({ ...scope, refreshId: crypto.randomUUID(), ...(commandId ? { commandId } : {}),
      ...(beforeRevisionNo ? { beforeRevisionNo } : {}) }, signal);
    if (!signal.aborted) acceptFeedback(result.data);
  }
  const refreshFeedback = (chosen?: Command, before?: number) => run('Đang đối soát phản hồi…', async signal => {
    await observe(signal, chosen ?? command, before); if (signal.aborted) return;
    const value = await client.readOverview(scope, signal); if (!signal.aborted) { acceptOverview(value); setMessage('Đã đọc kết quả đối soát. Thao tác này không ghi báo cáo native.'); }
  });
  const sendDraft = (action: 'CREATE' | 'UPDATE_DRAFT', existing?: Command) => run('Đang chuyển bản nháp…', async signal => {
    if (!existing && (!snapshot || snapshot.snapshotKind !== 'REPORT_READY' || stale || confirmUncertain)) return;
    if (!existing && pendingCommand) return;
    if (!existing && action === 'CREATE' && hasCreate) return;
    if (!existing && action === 'UPDATE_DRAFT' && (!canUpdate || !consent)) return;
    if (existing && !retryBinding(existing, feedback)) return;
    const body: HandoffRequest = existing ? { ...scope, commandId: existing.commandId, snapshotId: existing.snapshotId,
      snapshotVersion: existing.snapshotVersion, action: existing.action, targetReportId: existing.targetReportId, expectedReportVersion: existing.expectedReportVersion }
      : { ...scope, commandId: crypto.randomUUID(), snapshotId: snapshot!.snapshotId, snapshotVersion: snapshot!.snapshotVersion, action,
        targetReportId: action === 'CREATE' ? null : feedback!.current!.reportId,
        expectedReportVersion: action === 'CREATE' ? null : feedback!.current!.entityVersion };
    setIntended(body); setConsent(false);
    const result = await client.handoff(body, signal); if (signal.aborted) return;
    if (result.status === 202 || result.data.status === 'SYNC_PENDING') {
      setMessage(result.data.committed === true ? 'UTBridora đã nhận bản nháp. Đang cập nhật trạng thái tại DataFlow.' : 'Chưa xác định kết quả chuyển. Hãy đối soát lệnh cũ.');
    } else if (result.data.status === 'DELIVERED') {
      if (result.data.reportUrl !== '/thuc-tap/bao-cao-danh-gia') throw Error('Đường dẫn báo cáo chưa được xác minh.');
      setDelivered(result.data); setMessage('Đã chuyển bản nháp. Sinh viên nộp báo cáo tại UTBridora.');
    }
    const value = await client.readOverview(scope, signal); if (signal.aborted) return;
    acceptOverview(value); setSelectedCommand(body.commandId);
    await observe(signal, value.commands.find(item => item.commandId === body.commandId));
  });
  function reviewNewVector() {
    if (!overview || !window.confirm('Đã kiểm tra lại các mục bị thay đổi? Phiên bản kỳ vọng sẽ cập nhật theo dữ liệu đang hiển thị.')) return;
    const work = (id: string) => overview.works.find(item => item.workId === id);
    if (plan.links.some(item => !work(item.targetWorkId)) || plan.statusResolutions.some(item => !work(item.workId))) {
      setFailure(Error('Công việc trong đề xuất không còn hiện hành. Sửa lựa chọn hoặc bỏ đề xuất rồi xem lại.')); return;
    }
    editPlan({ ...plan, links: plan.links.map(item => ({ ...item, expectedWorkVersion: work(item.targetWorkId)!.workVersion })),
      statusResolutions: plan.statusResolutions.map(item => ({ ...item, expectedWorkVersion: work(item.workId)!.workVersion })),
      selectionDecisions: plan.selectionDecisions.map(item => ({ ...item, expectedDecisionVersion: overview.currentSelection.find(
        current => current.targetKind === item.targetKind && current.targetId === item.targetId)?.decisionVersion ?? item.expectedDecisionVersion })) });
    setBase(overview.versions); baseRef.current = overview.versions; setStale(false);
  }
  const selectedEvidence = drawer?.evidenceId ? overview?.results.find(item => item.resultId === drawer.evidenceId) ?? null : null;
  const selectedWork = drawer?.workId ? overview?.works.find(item => item.workId === drawer.workId) ?? null : null;
  const errors = failure instanceof client.DataflowError ? failure : null;
  function selectionLabel(kind: 'WORK' | 'EVIDENCE', id: string, stored?: 'INCLUDED' | 'EXCLUDED') {
    const proposed = plan.selectionDecisions.find(item => item.targetKind === kind && item.targetId === id);
    if (proposed) return proposed.decision === 'EXCLUDE' ? 'Đề xuất loại · chưa lưu' : 'Đề xuất khôi phục · chưa lưu';
    const current = overview?.currentSelection.find(item => item.targetKind === kind && item.targetId === id)?.selection ?? stored;
    return current === 'EXCLUDED' ? 'Đã loại khỏi báo cáo' : current === 'INCLUDED' ? 'Đang chọn' : 'Chưa xác minh lựa chọn';
  }
  return <>
    <section className="dataflow-notices" aria-label="Trạng thái và thao tác" aria-busy={!!busy}>
      <div className="dataflow-panel-head"><p className="dataflow-muted">Đối soát minh chứng, xem trước rồi chuyển bản nháp. Nộp báo cáo tại UTBridora.</p>
        <button type="button" className="secondary" onClick={load} disabled={!!busy}>Làm mới dữ liệu</button></div>
      {busy && <p role="status">{busy}</p>}{message && <p role="status" className="dataflow-status">{message}</p>}
      {failure && <div className="dataflow-error" role="alert"><p>{failure.message}</p>
        {errors?.retryAfterSeconds !== null && errors?.retryAfterSeconds !== undefined && <p>Chờ ít nhất {errors.retryAfterSeconds} giây; không có yêu cầu tự gửi lại.</p>}
        {!!errors?.fieldErrors.length && <ul>{errors.fieldErrors.map((field, index) => <li key={index}>{field.field}: {field.message}</li>)}</ul>}
        {(errors?.errorCode || errors?.requestId) && <details><summary>Thông tin lỗi</summary><p>{errors.errorCode} {errors.reason}</p><p>Mã đối chiếu: {errors.requestId ?? 'Chưa có'}</p></details>}</div>}
      {stale && <div className="dataflow-warning"><p>Dữ liệu đã thay đổi. Đề xuất được giữ; hãy làm mới rồi rà lại trước khi xem trước.</p>
        <button type="button" disabled={!!busy} onClick={reviewNewVector}>Đã rà lại lựa chọn với dữ liệu mới</button></div>}
      {confirmUncertain && <p role="alert">Chưa xác định kết quả xác nhận. Mã và nội dung yêu cầu được giữ trong phiên. Làm mới để đối chiếu lịch sử; không tự gửi lại hoặc tạo mã khác.</p>}
      {dirty && <p className="dataflow-unsaved">Chưa lưu — {planSize(plan)} lựa chọn/cảnh báo sẽ lưu khi xác nhận.
        <button type="button" className="secondary" disabled={!!busy || confirmUncertain} onClick={() => {
          if (window.confirm('Bỏ đề xuất chưa xác nhận?')) { editPlan(emptyPlan()); if (overview) setBase(overview.versions); setStale(false); }
        }}>Bỏ đề xuất</button></p>}
    </section>
    <nav className="dataflow-tabs" aria-label="Các vùng DataFlow">{([
      ['overview', 'Tổng quan tuần'], ['evidence', 'Đối soát minh chứng'], ['report', 'Báo cáo tuần'],
    ] as const).map(([key, title]) => <button key={key} type="button" aria-current={tab === key ? 'page' : undefined}
      onClick={() => setTab(key)}>{title}</button>)}</nav>
    {!overview ? busy ? <LoadingState label="Đang tải DataFlow…" /> : <EmptyState title="Chưa đọc được dữ liệu tuần" description="Kiểm tra thông báo rồi chọn Làm mới dữ liệu." /> : <>
      {tab === 'overview' && <section className="panel dataflow-panel" aria-label="Tổng quan tuần">
        <div className="dataflow-panel-head"><h3>Hai nguồn minh chứng</h3><span className="dataflow-muted">Giờ Việt Nam · UTC+07</span></div><div className="dataflow-sources">{(['JOURNAL', 'TASK'] as const).map(kind => {
          const source = overview.coverageDetails[kind];
          return <article className="dataflow-source" key={kind}><h4>{kind === 'JOURNAL' ? 'Nhật ký thực tập · CSV' : 'Nhiệm vụ thực tập · JSON'}</h4>
            <p className="dataflow-badge">{coverageLabel[source.coverage] ?? 'Chưa xác minh'}</p><dl>
              <div><dt>Tiếp nhận gần nhất</dt><dd><Timestamp value={source.lastReceivedAt} /></dd></div>
              <div><dt>Xử lý thành công gần nhất</dt><dd><Timestamp value={source.lastSuccessfulProcessingAt} /></dd></div>
              <div><dt>Đồng bộ phản hồi gần nhất</dt><dd><Timestamp value={feedback?.lastSuccessfulSyncAt ?? overview.lastSuccessfulSyncAt} /></dd></div>
            </dl>{source.empty && <p>Nguồn rỗng đã được xử lý.</p>}
            {source.warnings.map(warning => <p key={warning}>{warningLabel[warning] ?? warning}</p>)}</article>;
        })}</div><dl className="dataflow-counters">{Object.entries(counterNames).map(([key, label]) => <div key={key}><dt>{label}</dt>
          <dd>{overview.counters[key] ?? 'Chưa xác minh'}</dd></div>)}</dl>
        <p className="dataflow-muted">Số liệu thể hiện dữ liệu đã xử lý. Trạng thái nguồn và đồng bộ phản hồi được theo dõi riêng.</p>
        <button type="button" onClick={() => setTab('evidence')}>Đối soát minh chứng</button>
      </section>}
      {tab === 'evidence' && <section className="panel dataflow-panel" aria-label="Đối soát minh chứng">
        <div className="dataflow-panel-head"><h3>Công việc và minh chứng</h3><label>Lọc trên dữ liệu đã đọc<input type="search" value={filter}
          onChange={event => setFilter(event.target.value)} placeholder="Tìm theo mã hoặc tên công việc" /></label></div>
        <div className="dataflow-segments" aria-label="Loại danh sách"><button type="button" className="secondary" aria-pressed={table === 'works'} onClick={() => setTable('works')}>Công việc ({overview.works.length})</button>
          <button type="button" className="secondary" aria-pressed={table === 'evidence'} onClick={() => setTable('evidence')}>Minh chứng ({overview.results.length})</button></div>
        {table === 'works' && <div className="dataflow-table-region" role="region" aria-label="Công việc" tabIndex={0}><table><thead><tr><th scope="col">Công việc</th>
          <th scope="col">Trạng thái từ nguồn</th><th scope="col">Minh chứng</th><th scope="col">Quyết định</th></tr></thead><tbody>
          {overview.works.filter(work => (work.workRef + ' ' + work.title).toLocaleLowerCase('vi').includes(filter.toLocaleLowerCase('vi'))).map(work => <tr key={work.workId}>
            <th scope="row">{work.workRef}<span className="dataflow-cell-title">{work.title}</span><span className="dataflow-cell-state">{selectionLabel('WORK', work.workId)}</span></th><td>{work.statuses.map(status => statusLabel[status]).join(' / ') || 'Chưa có'}
              {work.statuses.length > 1 && <span className="dataflow-badge">Cần đối soát</span>}</td><td>{work.evidenceCount}</td>
            <td><button type="button" className="secondary" disabled={!!busy} onClick={() => openDetail({ workId: work.workId })}>Quyết định · {work.workRef}</button></td></tr>)}
        </tbody></table></div>}
        {table === 'evidence' && <div className="dataflow-table-region" role="region" aria-label="Danh sách minh chứng" tabIndex={0}><table><thead><tr><th scope="col">Minh chứng</th>
          <th scope="col">Nguồn</th><th scope="col">Lựa chọn hiện hành</th><th scope="col">Thao tác</th></tr></thead><tbody>
          {overview.results.filter(row => (row.title + ' ' + (row.workRef ?? '')).toLocaleLowerCase('vi').includes(filter.toLocaleLowerCase('vi'))).map(row => <tr key={row.resultId}>
            <td>{row.workRef ?? 'Chưa liên kết'}<span className="dataflow-cell-title">{row.title}</span></td><td>{row.originalLocator.kind === 'CSV' ? 'Nhật ký CSV' : 'Nhiệm vụ JSON'}</td>
            <td>{selectionLabel('EVIDENCE', row.resultId, row.selection.selection)}</td>
            <td><button type="button" className="secondary" disabled={!!busy} onClick={() => openDetail({ evidenceId: row.resultId })}>Xem chi tiết · {row.workRef ?? 'Minh chứng'}</button></td></tr>)}
          {!overview.results.length && <tr><td colSpan={4}>Chưa có minh chứng cho tuần này. Kiểm tra trạng thái hai nguồn.</td></tr>}
        </tbody></table></div>}
        {!!filter && !overview.results.some(row => (row.title + ' ' + (row.workRef ?? '')).toLocaleLowerCase('vi').includes(filter.toLocaleLowerCase('vi')))
          && <p role="status">Không có minh chứng khớp bộ lọc. Dữ liệu và bộ lọc được giữ.</p>}
        <button type="button" disabled={!!busy || stale || confirmUncertain} onClick={previewPlan}>Xem trước</button>
      </section>}
      {tab === 'report' && <section className="panel dataflow-panel" aria-label="Báo cáo tuần">
        <div className="dataflow-panel-head"><h3>Xem trước và chuyển báo cáo</h3><button type="button" className="secondary"
          disabled={!!busy || stale || confirmUncertain} onClick={previewPlan}>Xem trước</button></div>
        {preview ? <><p>{preview.selectedWorkCount} công việc · {preview.selectedEvidenceCount} minh chứng · {preview.reportReady ? 'Có nội dung báo cáo' : 'Chỉ lưu quyết định'}</p>
          {preview.projection && <ProjectionView projection={preview.projection} label="Nội dung máy chủ tính" />}
          {preview.warnings.map(warning => <label className="dataflow-check" key={warning}><input type="checkbox" disabled={!!busy || confirmUncertain}
            checked={plan.acknowledgedWarnings.includes(warning)} onChange={event => editPlan({ ...plan, acknowledgedWarnings: event.target.checked
              ? [...plan.acknowledgedWarnings, warning] : plan.acknowledgedWarnings.filter(item => item !== warning) })} />{warningLabel[warning] ?? warning}</label>)}
          {preview.blockingErrors.map(error => <p role="alert" key={error}>{error}</p>)}
          {!snapshot && <label className="dataflow-check"><input type="checkbox" checked={confirmedReview} disabled={!!busy || confirmUncertain}
            onChange={event => setConfirmedReview(event.target.checked)} />Tôi đã kiểm tra nội dung xem trước và muốn lưu bản xác nhận.</label>}
        </> : <EmptyState title="Chưa có bản xem trước" description="Đối soát lựa chọn rồi bấm Xem trước để máy chủ tính nội dung." />}
        <div className="dataflow-actions"><button type="button" disabled={!!busy || !preview || !!snapshot || !confirmedReview || stale || confirmUncertain || !!preview?.blockingErrors.length}
          className={snapshot ? 'secondary' : undefined} onClick={confirmPlan}>Xác nhận</button>
          <button type="button" className={!snapshot || hasCreate ? 'secondary' : undefined} disabled={!!busy || !snapshot || snapshot.snapshotKind !== 'REPORT_READY' || hasCreate || stale || confirmUncertain}
            onClick={() => sendDraft('CREATE')}>Chuyển bản nháp</button>
          {deliveryReportId || feedback?.current ? <a className="dataflow-native-link" href="/thuc-tap/bao-cao-danh-gia">Mở UTBridora</a>
            : <button type="button" disabled title="Cần có báo cáo đã được xác minh">Mở UTBridora</button>}</div>
        <p className="dataflow-muted">Chuyển bản nháp chưa phải nộp báo cáo. Mở UTBridora để kiểm tra, nộp và nhận xét.</p>
        {snapshot && <p role="status">Bản xác nhận {snapshot.snapshotVersion} · {snapshot.snapshotKind === 'REPORT_READY' ? 'Có thể chuyển khi đủ điều kiện' : 'Chỉ lưu quyết định, không chuyển báo cáo'}</p>}
        {pendingCommand && <p role="status">Chưa xác minh kết quả lệnh vừa gửi. Đối soát trước khi thực hiện lệnh tiếp theo.</p>}
        {delivered && <details><summary>Kết quả chuyển đã ghi nhận</summary><p>Đã nhận bản nháp {delivered.receipt.revisionNo}, phiên bản lưu {delivered.receipt.entityVersion}. Đây là kết quả tại thời điểm chuyển; xem trạng thái hiện tại bên dưới.</p></details>}
        <section className="dataflow-feedback"><div className="dataflow-panel-head"><h3>Phản hồi từ UTBridora</h3>
          <button type="button" className="secondary" disabled={!!busy} onClick={() => refreshFeedback()}>Cập nhật phản hồi</button></div>
          {feedback ? <><p>{feedback.syncState === 'SYNCED' ? 'Đã đồng bộ' : feedback.syncState === 'SYNC_PENDING' ? 'Đang đối soát kết quả' : 'Chưa xác minh'} · {
            feedback.comparison === 'SAME_CONTENT' ? 'Nội dung khớp bản chuyển' : feedback.comparison === 'MODIFIED_IN_UTBRIDORA' ? 'Đã sửa tại UTBridora — bảo vệ nội dung sửa tay' : 'Chưa đủ dữ liệu so nội dung'}</p>
            <p>Đồng bộ thành công gần nhất: <Timestamp value={feedback.lastSuccessfulSyncAt} /></p>
            {feedback.current && <article><h4>Bản {feedback.current.revisionNo} · {statusLabel[feedback.current.state]}</h4>
              {feedback.current.review ? <blockquote>Nhận xét bản {feedback.current.revisionNo}: {feedback.current.review.comment}<footer><Timestamp value={feedback.current.review.reviewedAt} /></footer></blockquote>
                : <p>Chưa có nhận xét cho bản hiện tại.</p>}
              <details><summary>Đọc nội dung báo cáo hiện tại</summary><ProjectionView projection={feedback.current.projection} label="Nội dung báo cáo hiện tại" /></details></article>}
            {feedback.current?.state === 'DRAFT' && <><label className="dataflow-check"><input type="checkbox" checked={consent}
              disabled={!!busy || !canUpdate || pendingCommand} onChange={event => setConsent(event.target.checked)} />Tôi đồng ý cập nhật đúng bản nháp đã liên kết bằng bản xác nhận mới.</label>
              <button type="button" disabled={!!busy || !consent || !canUpdate || !snapshot || stale || snapshot.snapshotKind !== 'REPORT_READY' || confirmUncertain || pendingCommand}
                onClick={() => sendDraft('UPDATE_DRAFT')}>Cập nhật bản nháp</button>
              {!canUpdate && <p>Chưa đủ bằng chứng bản nháp còn khớp nội dung và thứ tự tệp đã chuyển. Mở UTBridora hoặc đối soát lại.</p>}</>}
            <details><summary>Lịch sử các bản báo cáo</summary>{revisions.map(row => <article key={revisionKey(row)}>
              <h4>Bản {row.revisionNo} · {statusLabel[row.state]}</h4>
              <p>{row.review ? 'Nhận xét: ' + row.review.comment : 'Chưa có nhận xét ở phiên bản này.'}</p></article>)}
              {feedback.nextBeforeRevisionNo && <button type="button" disabled={!!busy} onClick={() => refreshFeedback(command, feedback.nextBeforeRevisionNo!)}>Đọc bản cũ hơn</button>}</details>
          </> : <p>Chưa đọc phản hồi hiện hành. Chọn Cập nhật phản hồi.</p>}
        </section>
        <details className="dataflow-feedback dataflow-recovery" open={pendingCommand || undefined}><summary>Đối soát kết quả chuyển</summary>
          {!!commands.length && <label>Lệnh tại máy chủ<select value={command?.commandId ?? ''} disabled={!!busy}
            onChange={event => { setSelectedCommand(event.target.value); setFeedback(null); setConsent(false); }}>
            {commands.map((item, index) => <option key={item.commandId} value={item.commandId}>Lệnh {index + 1} · {item.action === 'CREATE' ? 'Tạo bản nháp' : 'Cập nhật bản nháp'} · bản xác nhận {item.snapshotVersion} · lượt {item.dispatchAttempt}</option>)}
          </select></label>}
          {!commands.length && <p>Chưa đọc thấy lệnh bền vững. Khi mở lại trang, lệnh được tìm từ máy chủ, không từ bộ nhớ trình duyệt.</p>}
          <div className="dataflow-actions"><button type="button" className="secondary" disabled={!!busy || !command && !intended}
            onClick={() => refreshFeedback(command)}>Đối soát lệnh cũ</button>
            {command && <button type="button" disabled={!!busy || !retryBinding(command, feedback)} onClick={() => sendDraft(command.action, command)}>Gửi lại đúng lệnh đã đối soát</button>}</div>
          {feedback?.recovery && <p>{feedback.recovery.retryEligible ? 'Máy chủ cho phép thử lại đúng lệnh trong giới hạn còn lại.' : 'Chỉ đối soát và đọc trạng thái; chưa được gửi lại lệnh.'}</p>}
        </details>
        <details><summary>Lịch sử bản xác nhận</summary>{overview.history.map(item => <p key={item.snapshotId}>Bản {item.snapshotVersion} · {
          item.snapshotKind === 'REPORT_READY' ? 'Có nội dung báo cáo' : 'Chỉ lưu quyết định'} · <Timestamp value={item.confirmedAt} />
          <button type="button" className="secondary" disabled={!!busy || dirty || confirmUncertain} onClick={() => {
            setSnapshot(item); setPreview(null); setMessage('Đã chọn bản xác nhận từ máy chủ. Máy chủ sẽ kiểm tra lại độ mới và quyền trước chuyển.');
          }}>Chọn bản {item.snapshotVersion}</button></p>)}
          {overview.nextCursor && <button type="button" disabled={!!busy} onClick={() => run('Đang đọc lịch sử bản xác nhận…', async signal => {
            const value = await client.readOverview(scope, signal, overview.nextCursor!); if (!signal.aborted) setOverview({ ...overview,
              history: [...overview.history, ...value.history], nextCursor: value.nextCursor, hasMore: value.hasMore });
          })}>Bản xác nhận cũ hơn</button>}</details>
        <details><summary>Lịch sử đồng bộ</summary><button type="button" disabled={!!busy} onClick={() => run('Đang đọc lịch sử đồng bộ…', async signal => {
          const value = await client.readEventHistory(scope, signal); if (!signal.aborted) setEvents(value);
        })}>Đọc lịch sử đồng bộ</button>{events?.history.map((event, index) => <p key={index}>Sự kiện {index + 1} · {event.recordKind ?? 'Đồng bộ'} · {event.sourceState ?? 'Chưa xác minh'}
          {event.revisionNo ? ` · revision ${event.revisionNo}` : ''}</p>)}
          {events?.nextCursor && <button type="button" disabled={!!busy} onClick={() => run('Đang đọc trang đồng bộ…', async signal => {
            const value = await client.readEventHistory(scope, signal, events.nextCursor!); if (!signal.aborted) setEvents({ ...value, history: [...events.history, ...value.history] });
          })}>Sự kiện cũ hơn</button>}</details>
      </section>}
      {drawer && (selectedEvidence || selectedWork) && <EvidenceDrawer key={drawer.evidenceId ?? drawer.workId} evidence={selectedEvidence}
        work={selectedWork} overview={overview} plan={plan} onPlan={editPlan} onClose={() => setDrawer(null)} returnFocus={drawerOpener.current} disabled={!!busy || confirmUncertain} />}
    </>}
  </>;
}
