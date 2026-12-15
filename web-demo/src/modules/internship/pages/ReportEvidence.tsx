import { useEffect, useRef, useState } from 'react';
import { apiBlob } from '../../../api';
import { accessLost, contextHeaders, workflowError, workflowRead } from '../workflow-api';
import type { ReportFile } from '../workflow';
import { ApiError } from '../../../api';

export function ReportEvidence({ reportId, fileIds, contextId, editable, disabled, changed, denied, evaluation = false, studentView = false, compact=false }: {
  reportId: string; fileIds: string[]; contextId?: string; editable: boolean; disabled: boolean;
  changed: (ids: string[]) => void; denied: () => void;
  evaluation?: boolean; studentView?: boolean; compact?:boolean;
}) {
  const [files, setFiles] = useState<ReportFile[]>([]), [message, setMessage] = useState(''), [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false), life = useRef<AbortController | null>(null);
  useEffect(() => { const c = new AbortController(); life.current = c; return () => c.abort(); }, []);
  const idsKey = fileIds.join(',');
  useEffect(() => {
    const c = new AbortController(); setMessage(''); setFiles([]);
    void Promise.all(fileIds.map(id => workflowRead<ReportFile>('/files/' + encodeURIComponent(id) + '/metadata', contextId, c.signal)))
      .then(values => {
        if (c.signal.aborted) return;
        if (values.some((v, i) => v.fileId !== fileIds[i] || v.resource.resourceId !== reportId
          || v.resource.resourceType !== (evaluation ? 'EVALUATION' : 'WEEKLY_REPORT') || v.purpose !== (evaluation ? 'EVIDENCE' : 'WEEKLY_REPORT') || v.deletedAt)) { denied(); return; }
        setFiles(values);
      }).catch(error => { if (!c.signal.aborted) { if (accessLost(error) || evaluation && error instanceof ApiError && error.status === 404) denied(); else setMessage(studentView ? 'Chưa tải được minh chứng.' : workflowError(error)); } });
    return () => c.abort();
  }, [idsKey, contextId, reportId, refresh, studentView]);
  const download = async (file: ReportFile) => {
    const signal = life.current?.signal; if (!signal || busy) return;
    setBusy(true); setMessage('');
    try {
      const blob = await apiBlob('/files/' + encodeURIComponent(file.fileId) + '/content',
        { headers: contextHeaders(contextId), signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
      if (signal.aborted) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a');
      anchor.href = url; anchor.download = file.originalName; document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch (error) { if (!signal.aborted) { setFiles([]); if (accessLost(error) || evaluation && error instanceof ApiError && error.status === 404) denied(); else setMessage(studentView ? 'Chưa tải được tệp. Vui lòng thử lại.' : workflowError(error)); } }
    finally { if (!signal.aborted) setBusy(false); }
  };
  if (studentView) return <details className="student-evaluation-evidence">
    <summary>Minh chứng đính kèm ({fileIds.length})</summary>
    {message && <p role="alert">{message}</p>}
    {files.map(file => <p key={file.fileId}>{file.originalName}{file.scanStatus === 'CLEAN'
      ? <button type="button" className="secondary" disabled={busy} onClick={() => void download(file)}>Tải tệp</button>
      : ' · Tệp chưa sẵn sàng để tải'}</p>)}
    {files.length === 0 && <button type="button" className="secondary" onClick={() => setRefresh(n => n + 1)}>Tải lại minh chứng</button>}
  </details>;
  if(compact) return <section className="swr-evidence" aria-label="Minh chứng báo cáo"><header><h4>Minh chứng đính kèm ({fileIds.length}/20)</h4>{fileIds.length>0&&<button type="button" className="secondary" disabled={busy||disabled} onClick={()=>setRefresh(n=>n+1)}>Kiểm tra trạng thái minh chứng</button>}</header>
    {message&&<p role="alert">{message}</p>}{!fileIds.length&&<p className="swr-empty">Chưa có minh chứng đính kèm.</p>}
    {fileIds.map((id,i)=>{const file=files.find(f=>f.fileId===id);const raw=file?.originalName||'';const name=/^[0-9a-f]{8}-[0-9a-f-]{27}\./i.test(raw)?'Minh chứng '+(i+1)+raw.slice(raw.lastIndexOf('.')):raw||'Minh chứng '+(i+1);
      return <div className="swr-file" key={id}><span aria-hidden="true">▤</span><div><strong>{name}</strong><small>{file?({PENDING:'Đang chờ quét',CLEAN:'Đã kiểm tra',REJECTED:'Bị từ chối'}[file.scanStatus]):'Chưa xác nhận trạng thái'}</small></div>
        <button type="button" className="secondary" disabled={busy||!file||file.scanStatus!=='CLEAN'} onClick={()=>file&&void download(file)}>Tải minh chứng …{id.slice(-6)}</button>
        {editable&&<button type="button" className="secondary" disabled={disabled||busy} onClick={()=>changed(fileIds.filter(x=>x!==id))}>Gỡ minh chứng …{id.slice(-6)}</button>}
      </div>;})}{files.some(f=>f.scanStatus!=='CLEAN')&&<p>Tệp cần được máy chủ xác nhận sạch trước khi nộp. Có thể lưu bản nháp khi đang chờ quét.</p>}
  </section>;
  return <section aria-label={evaluation ? 'Minh chứng đánh giá' : 'Minh chứng báo cáo'} className="stack"><h5>Minh chứng đính kèm ({fileIds.length}/20)</h5>
    {message && <p role="alert">{message}</p>}
    {fileIds.length > 0 && <button type="button" className="secondary" disabled={busy || disabled} onClick={() => setRefresh(n => n + 1)}>Kiểm tra trạng thái minh chứng</button>}
    {fileIds.map(id => { const file = files.find(value => value.fileId === id); return <div key={id}>
      <p>{file ? file.originalName + ' · ' + ({ PENDING: 'Đang chờ quét', CLEAN: 'Đã kiểm tra', REJECTED: 'Bị từ chối' }[file.scanStatus]) : 'Tệp …' + id.slice(-6) + ' · Chưa xác nhận trạng thái'}</p>
      <button type="button" disabled={busy || !file || file.scanStatus !== 'CLEAN'} onClick={() => file && void download(file)}>Tải minh chứng …{id.slice(-6)}</button>
      {editable && <button type="button" className="secondary" disabled={disabled || busy} onClick={() => changed(fileIds.filter(value => value !== id))}>Gỡ minh chứng …{id.slice(-6)}</button>}
    </div>; })}
    {files.some(file => file.scanStatus !== 'CLEAN') && <p>Tệp cần được máy chủ xác nhận sạch trước khi nộp. Có thể lưu bản nháp khi đang chờ quét.</p>}
  </section>;
}
