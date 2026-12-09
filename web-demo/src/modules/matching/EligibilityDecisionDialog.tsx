import { useEffect, useState } from 'react';
import { Notice } from '../../components';
import { scopedRead, workflowError } from '../cooperation/proposals/api';
import { useWorkflowCommand } from '../cooperation/proposals/useWorkflowCommand';
import { WorkflowDetailDialog } from '../cooperation/ui/WorkflowDetailDialog';

type Eligibility = { studentUserId: string; termId: string; version: number; schoolApproved: boolean };

export function EligibilityDecisionDialog({ school, term, student, name, onClose, onSaved }: {
  school: string; term: string; student: string; name: string; onClose: () => void; onSaved: () => void;
}) {
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [reference, setReference] = useState(''), [error, setError] = useState('');
  const command = useWorkflowCommand<unknown>(school, onSaved, failure => {
    setEligibility(null); setError(workflowError(failure));
  });
  useEffect(() => {
    const controller = new AbortController();
    void scopedRead<{ eligibility: Eligibility }>(school,
      `/school/student-eligibilities/${encodeURIComponent(student)}?${new URLSearchParams({ termId: term })}`, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        if (value.eligibility.studentUserId !== student || value.eligibility.termId !== term) {
          setError('Thông tin sinh viên không thuộc kỳ đang chọn. Đóng và tải lại kết quả.'); return;
        }
        setEligibility(value.eligibility);
      })
      .catch(failure => { if (!controller.signal.aborted) setError(workflowError(failure)); });
    return () => controller.abort();
  }, [school, term, student]);
  return <WorkflowDetailDialog label="Xác nhận điều kiện thực tập" compact blocked={command.blocked} onClose={onClose} className="matching-eligibility-dialog">
    <div className="matching-editor-heading"><div><h3>Xác nhận điều kiện thực tập</h3><p>{name}</p></div>
      <button type="button" className="secondary" disabled={command.blocked} onClick={onClose}>Đóng</button></div>
    <Notice message={error || command.message} tone="error" />
    {!eligibility && !error && !command.message && <p role="status">Đang tải điều kiện thực tập…</p>}
    {eligibility?.schoolApproved ? <><p>Sinh viên đã được xác nhận đủ điều kiện thực tập.</p><button type="button" onClick={onSaved}>Cập nhật kết quả đối chiếu</button></>
      : eligibility && <form onSubmit={event => {
        event.preventDefault();
        if (command.blocked || !reference.trim()) return;
        void command.submit('/school/student-eligibilities/decisions', 'POST', {
          studentUserId: student, termId: term, expectedVersion: eligibility.version,
          schoolApproved: true, reasonCode: 'SCHOOL_ELIGIBLE', decisionRef: reference.trim(),
        });
      }}>
        <p>Chỉ xác nhận sau khi đã kiểm tra điều kiện học vụ của sinh viên.</p>
        <label>Căn cứ xác nhận điều kiện<input required maxLength={120} value={reference} disabled={command.blocked} onChange={event => setReference(event.target.value)} /></label>
        <div className="button-row"><button disabled={command.blocked || !reference.trim()}>Xác nhận sinh viên đủ điều kiện</button></div>
      </form>}
    {command.retryable && <button type="button" disabled={command.busy} onClick={() => void command.retry()}>Thử lại xác nhận đã gửi</button>}
  </WorkflowDetailDialog>;
}
