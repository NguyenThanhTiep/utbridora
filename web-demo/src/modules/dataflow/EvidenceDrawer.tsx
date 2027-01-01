import { useEffect, useId, useRef, useState } from 'react';
import type { Evidence, Overview, Plan, Selection, Work, WorkStatus } from './contracts';
import { codepoints, reasonError, statusLabel } from './model';

type Props = { evidence: Evidence | null; work: Work | null; overview: Overview; plan: Plan;
  onPlan: (plan: Plan) => void; onClose: () => void; disabled: boolean; returnFocus: HTMLElement | null };
export function EvidenceDrawer({ evidence, work, overview, plan, onPlan, onClose, disabled, returnFocus }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), id = useId();
  const [reason, setReason] = useState(''), [error, setError] = useState('');
  const [target, setTarget] = useState(evidence?.workId ?? ''), [status, setStatus] = useState<WorkStatus>('DONE');
  const kind: Selection['targetKind'] = evidence ? 'EVIDENCE' : 'WORK';
  const targetId = evidence?.resultId ?? work!.workId;
  const selection = overview.currentSelection.find(item => item.targetKind === kind && item.targetId === targetId);
  const pending = plan.selectionDecisions.find(item => item.targetKind === kind && item.targetId === targetId);
  const excluded = pending ? pending.decision === 'EXCLUDE' : selection?.selection === 'EXCLUDED';
  useEffect(() => {
    const opener = returnFocus;
    dialog.current?.showModal();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);
  function apply(action: 'selection' | 'link' | 'resolve') {
    const failure = reasonError(reason);
    if (failure) { setError(failure); document.getElementById(id + '-reason')?.focus(); return; }
    const normalized = reason.trim().normalize('NFC');
    if (action === 'selection') {
      const decisions = plan.selectionDecisions.filter(item => item.targetKind !== kind || item.targetId !== targetId);
      // Returning an unsaved proposal to the stored selection cancels that proposal.
      if (!excluded !== (selection?.selection === 'EXCLUDED')) decisions.push({ targetKind: kind, targetId,
        decision: excluded ? 'RESTORE' : 'EXCLUDE', expectedDecisionVersion: selection?.decisionVersion ?? 0, reason: normalized });
      onPlan({ ...plan, selectionDecisions: decisions });
    } else if (action === 'link' && evidence) {
      const item = overview.works.find(item => item.workId === target);
      if (!item) { setError('Chọn công việc trong cùng hồ sơ.'); return; }
      onPlan({ ...plan, links: [...plan.links.filter(link => link.resultId !== evidence.resultId),
        { resultId: evidence.resultId, targetWorkId: item.workId, expectedWorkVersion: item.workVersion, reason: normalized }] });
    } else if (action === 'resolve' && work) {
      onPlan({ ...plan, statusResolutions: [...plan.statusResolutions.filter(item => item.workId !== work.workId),
        { workId: work.workId, expectedWorkVersion: work.workVersion, selectedStatus: status, reason: normalized }] });
    }
    setError('');
  }
  return <dialog className="dataflow-drawer" ref={dialog} aria-labelledby={id + '-title'}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')]
        .filter(control => control.getClientRects().length > 0 && control.tabIndex >= 0);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}
    onCancel={event => { event.preventDefault(); onClose(); }} onClose={onClose}>
    <header className="dataflow-panel-head"><h2 id={id + '-title'}>Chi tiết {evidence ? 'minh chứng' : 'công việc'}</h2>
      <button type="button" className="secondary" aria-label="Đóng chi tiết" onClick={onClose}>Đóng</button></header>
    <h3>{evidence?.title ?? work?.title}</h3>
    <p>{evidence?.workRef ?? work?.workRef ?? 'Chưa liên kết công việc'}</p>
    {evidence && <dl className="dataflow-detail-list"><div><dt>Nguồn</dt><dd>{evidence.originalLocator.kind === 'CSV' ? 'Nhật ký CSV' : 'Nhiệm vụ JSON'}</dd></div>
      <div><dt>Vị trí nguồn</dt><dd>{evidence.originalLocator.kind === 'CSV' ? `Dòng ${evidence.originalLocator.physicalStartLine}` : `Mục ${evidence.originalLocator.jsonPointer}`}</dd></div>
      <div><dt>Trạng thái</dt><dd>{statusLabel[evidence.status] ?? 'Chưa xác minh'}</dd></div>
      <div><dt>Phân loại</dt><dd>{evidence.primaryStatus}</dd></div></dl>}
    {work && <p>Các trạng thái từ nguồn: {work.statuses.map(item => statusLabel[item]).join(', ') || 'Chưa có minh chứng'}.</p>}
    <p className="dataflow-muted">Chưa có tên tệp gốc, trích đoạn và lịch sử quyết định đầy đủ cho mục này. Bạn có thể đối chiếu vị trí nguồn ở trên.</p>
    <p>Hiện tại: {excluded ? 'Loại khỏi báo cáo' : 'Trong lựa chọn báo cáo'} · Phiên bản quyết định {selection?.decisionVersion ?? 0}</p>
    {selection?.reason && <blockquote>{selection.reason}</blockquote>}
    <label htmlFor={id + '-reason'}>Lý do quyết định</label>
    <textarea id={id + '-reason'} value={reason} onChange={event => setReason(event.target.value)}
      disabled={disabled} aria-invalid={!!error} aria-describedby={id + '-reason-help'} rows={3} />
    <p id={id + '-reason-help'} className="dataflow-muted">{codepoints(reason.trim().normalize('NFC'))}/500 ký tự. {error}</p>
    {error && <p role="alert">{error}</p>}
    <div className="dataflow-actions"><button type="button" className="secondary" disabled={disabled} onClick={() => apply('selection')}>
      {excluded ? 'Khôi phục lựa chọn' : 'Loại khỏi báo cáo'}</button></div>
    {evidence && <section className="dataflow-decision"><h3>Link thủ công</h3><label>Công việc đích
      <select value={target} onChange={event => setTarget(event.target.value)} disabled={disabled}>
        <option value="">Chọn công việc</option>{overview.works.map(item => <option key={item.workId} value={item.workId}>{item.workRef} · {item.title}</option>)}
      </select></label><button type="button" disabled={disabled || !target} onClick={() => apply('link')}>Link thủ công</button></section>}
    {work && <section className="dataflow-decision"><h3>Giải quyết mâu thuẫn</h3><label>Trạng thái được chọn
      <select value={status} onChange={event => setStatus(event.target.value as WorkStatus)} disabled={disabled}>
        {(['OPEN', 'IN_PROGRESS', 'DONE'] as const).map(item => <option key={item} value={item}>{statusLabel[item]}</option>)}
      </select></label><button type="button" disabled={disabled} onClick={() => apply('resolve')}>Giải quyết mâu thuẫn</button></section>}
    <p className="dataflow-unsaved" role="status">Lựa chọn chỉ lưu vào đề xuất — sẽ ghi khi xác nhận.</p>
  </dialog>;
}
