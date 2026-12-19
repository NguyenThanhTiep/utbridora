import { useEffect, useRef, useState } from 'react';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { accessLost, executeAttempt, uncertainOutcome, workflowError, type WorkflowAttempt } from '../workflow-api';
import './case-directory.css';

export type BulkJob = { id: string; label: string; prepare: (signal: AbortSignal) => Promise<{ attempt?: WorkflowAttempt; note: string }>; refreshBeforeExecute?: (signal: AbortSignal) => Promise<WorkflowAttempt>; validate?: (value: unknown) => boolean };
type Row = BulkJob & { state: 'waiting'|'ready'|'skipped'|'success'|'failed'|'uncertain'; note: string; attempt?: WorkflowAttempt };
/** Each command retains its serialized body and key. A failed row never rolls back successful rows. */
export function BulkReview({ title, jobs, contextId, organizationId, close, denied }: {
  title: string; jobs: BulkJob[]; contextId?: string; organizationId?: string; close: () => void; denied: () => void;
}) {
  const [rows,setRows]=useState<Row[]>(()=>jobs.map(j=>({...j,state:'waiting',note:'Chưa kiểm tra'})));
  const [busy,setBusy]=useState(false),[checked,setChecked]=useState(false),[ack,setAck]=useState(false),[stopped,setStopped]=useState(false);
  const controller=useRef(new AbortController()),stop=useRef(false),running=useRef(false);
  const setRow=(id:string,patch:Partial<Row>)=>setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));
  const unresolved=rows.some(r=>r.state==='uncertain');
  useEffect(()=>{const c=new AbortController();controller.current=c;const expired=()=>{stop.current=true;c.abort();setRows([]);denied();};window.addEventListener('session-expired',expired);
    return()=>{c.abort();window.removeEventListener('session-expired',expired);};},[]);
  useEffect(()=>{if(!busy&&!unresolved)return;
    const guard=(e:Event)=>{e.preventDefault();};const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('demand-before-leave',guard);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',guard);window.removeEventListener('beforeunload',unload);};},[busy,unresolved]);
  async function run(prepare:boolean) {
    if(running.current)return;running.current=true;setBusy(true);stop.current=false;setStopped(false);
    try {
      for(const row of rows) {
        if(stop.current || controller.current.signal.aborted){setStopped(true);break;}
        if(prepare ? row.state!=='waiting' : !['ready','uncertain'].includes(row.state))continue;
        let dispatched=false;
        try {
          if(prepare) {
            const plan=await row.prepare(controller.current.signal);
            if(controller.current.signal.aborted)return;
            setRow(row.id,{...plan,state:plan.attempt||row.refreshBeforeExecute?'ready':'skipped'});
          } else {
            const attempt=row.attempt||await row.refreshBeforeExecute?.(controller.current.signal);
            if(!attempt)continue;
            setRow(row.id,{attempt});dispatched=true;
            const result=await executeAttempt(attempt,contextId,controller.current.signal,organizationId?{'X-Organization-Id':organizationId}:{});
            if(controller.current.signal.aborted)return;
            if(row.validate && !row.validate(result)){stop.current=true;controller.current.abort();setRows([]);denied();return;}
            setRow(row.id,{state:'success',note:'Thành công',attempt:undefined});
          }
        } catch(e) {
          if(controller.current.signal.aborted)return;
          if(accessLost(e)){stop.current=true;controller.current.abort();setRows([]);denied();return;}
          const uncertain=dispatched&&uncertainOutcome(e);
          setRow(row.id,{state:uncertain?'uncertain':'failed',note:workflowError(e),...(uncertain?{}:{attempt:undefined})});
          // An uncertain result must be resolved with the original key before continuing.
          if(uncertain){setStopped(true);break;}
        }
      }
      if(prepare)setChecked(true);
    } finally {running.current=false;if(!controller.current.signal.aborted)setBusy(false);}
  }
  const ready=rows.filter(r=>r.state==='ready'||r.state==='uncertain').length;
  return <WorkflowDetailDialog label={title} className="case-bulk-dialog" blocked={busy} onClose={close} compact>
    <header className="case-directory-heading"><div><h2>{title}</h2><p>{rows.length} hồ sơ · {rows.filter(r=>r.state==='success').length} thành công · {ready} chờ xử lý</p></div>
      <button type="button" className="secondary" disabled={busy} onClick={close}>Đóng và tải lại danh sách</button></header>
    <p>Kiểm tra chỉ đọc dữ liệu. Mỗi hồ sơ được máy chủ kiểm lại quyền, phiên bản và điều kiện khi thực hiện.</p>
    <div className="case-directory-scroll" role="region" aria-label="Kết quả từng hồ sơ" tabIndex={0}><table><thead><tr><th>Hồ sơ</th><th>Kết quả / điều kiện</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><th>{r.label}</th><td data-state={r.state}>{r.note}</td></tr>)}</tbody></table></div>
    {stopped&&<p role="status">Đã dừng hàng đợi. Các hồ sơ đã thành công được giữ nguyên.</p>}
    {unresolved&&<p role="alert">Có thao tác chưa rõ kết quả. “Tiếp tục / thử lại” gửi lại đúng mã yêu cầu cũ. Nếu đóng, hãy đối chiếu trạng thái máy chủ trước khi tạo thao tác khác.</p>}
    <footer className="case-bulk-footer">
      {(!checked||rows.some(r=>r.state==='waiting'))&&<button type="button" disabled={busy} onClick={()=>void run(true)}>Kiểm tra {rows.filter(r=>r.state==='waiting').length} hồ sơ</button>}{checked&&<>
        <label><input type="checkbox" checked={ack} disabled={busy} onChange={e=>setAck(e.target.checked)}/>Tôi đã kiểm tra nội dung và xác nhận xử lý các hồ sơ đủ điều kiện</label>
        <button type="button" disabled={busy||!ack||!ready} onClick={()=>void run(false)}>Tiếp tục / thử lại {ready} hồ sơ</button></>}
      {busy&&<button type="button" className="secondary" onClick={()=>{stop.current=true;setStopped(true);}}>Dừng sau hồ sơ hiện tại</button>}
    </footer>
  </WorkflowDetailDialog>;
}
