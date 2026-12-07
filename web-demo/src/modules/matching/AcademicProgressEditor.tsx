import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Notice } from '../../components';
import { WorkflowDetailDialog } from '../cooperation/ui/WorkflowDetailDialog';

type AcademicRecord = {
  eligibility: { studentUserId: string; termId: string; version: number; schoolApproved: boolean };
  academicProgress: { studyYear: number | null; accumulatedCredits: number | null };
};

export function AcademicProgressEditor({ school, term, student, name, onClose, onSaved }: {
  school: string; term: string; student: string; name: string; onClose: () => void; onSaved: () => void;
}) {
  const [record, setRecord] = useState<AcademicRecord | null>(null);
  const [year, setYear] = useState(''), [credits, setCredits] = useState(''), [reference, setReference] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void api<AcademicRecord>(`/school/student-eligibilities/${encodeURIComponent(student)}?${new URLSearchParams({ termId: term })}`, {
      signal: controller.signal, headers: { 'X-Organization-Id': school },
    }).then(value => { if (!controller.signal.aborted) { setRecord(value); setYear(value.academicProgress.studyYear?.toString() || ''); setCredits(value.academicProgress.accumulatedCredits?.toString() || ''); } })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được thông tin học vụ trong phạm vi được phân công.'); });
    return () => controller.abort();
  }, [school, term, student]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!record || busy) return;
    setBusy(true); setError('');
    try {
      await api('/school/student-eligibilities/decisions', { method: 'POST', headers: { 'X-Organization-Id': school, 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ studentUserId: student, termId: term, expectedVersion: record.eligibility.version,
          schoolApproved: record.eligibility.schoolApproved, reasonCode: 'ACADEMIC_DATA_CONFIRMED', decisionRef: reference.trim(),
          academicProgress: { studyYear: year === '' ? null : Number(year), accumulatedCredits: credits === '' ? null : Number(credits) } }),
      });
      onSaved();
    } catch { setError('Chưa lưu được thông tin học vụ. Nếu dữ liệu vừa thay đổi, đóng và mở lại để cập nhật.'); }
    finally { setBusy(false); }
  };
  return <WorkflowDetailDialog label="Thông tin học vụ" compact onClose={onClose} blocked={busy} className="matching-academic-dialog">
    <div className="matching-editor-heading"><div><h3>Thông tin học vụ</h3><p>{name}</p></div><button type="button" className="secondary" disabled={busy} onClick={onClose}>Đóng</button></div>
    <Notice message={error} tone="error" />
    {!record ? !error && <p role="status">Đang tải thông tin học vụ…</p> : <form onSubmit={event => void save(event)}>
      <p className="muted">Dùng dữ liệu do trường xác nhận cho kỳ đang chọn. Để trống nếu chưa có thông tin.</p>
      <div className="matching-academic-grid"><label>Sinh viên năm thứ<input type="number" min="1" max="12" step="1" value={year} onChange={event => setYear(event.target.value)} disabled={busy} /></label>
        <label>Tín chỉ đã tích lũy<input type="number" min="0" max="1000" step="0.01" value={credits} onChange={event => setCredits(event.target.value)} disabled={busy} /></label></div>
      <label>Căn cứ xác nhận<input required maxLength={120} value={reference} onChange={event => setReference(event.target.value)} disabled={busy} placeholder="Ví dụ: bảng điểm đã được kiểm tra" /></label>
      <p className="muted">Lưu thông tin học vụ giữ nguyên trạng thái xác nhận điều kiện thực tập. Cần chạy lại Matching sau khi lưu.</p>
      <div className="button-row"><button disabled={busy || !reference.trim()}>{busy ? 'Đang lưu…' : 'Lưu thông tin học vụ'}</button></div>
    </form>}
  </WorkflowDetailDialog>;
}
