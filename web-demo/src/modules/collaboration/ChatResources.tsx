import {Icon} from '../workspace-ui';
import { useEffect, useState } from 'react';
import { api,ApiError } from '../../api';
import { contextHeaders } from '../internship/workflow-api';
import type { InternshipTask } from '../internship/workflow';
import type { ContextAssignment } from '../internship/types';

export type ChatResource = { resourceType: 'TASK_ASSIGNMENT' | 'WEEKLY_REPORT' | 'FREELANCE_DELIVERY'; resourceId: string };
type TaskPage = { content: InternshipTask[]; totalPages: number };

// Standalone chat has no workspace selection. Resolve only a current Mentor
// assignment for this exact group; the owner API still checks every read.
async function resourceContext(groupId: string, contextId: string | undefined, signal: AbortSignal) {
  if (contextId) return contextId;
  const assignments = await api<ContextAssignment[]>('/t3/context-assignments/me', { signal });
  const now = Date.now();
  return assignments.find(a => a.kind === 'MENTOR' && a.scope.groupId === groupId && !a.scope.caseId
    && a.active && Date.parse(a.validFrom) <= now && now < Date.parse(a.validUntil))?.id;
}

export function ChatTaskPicker({ groupId, contextId, locked, value, changed }: { groupId: string; contextId?: string; locked: boolean; value: ChatResource | null; changed: (value: ChatResource | null) => void }) {
  const [tasks, setTasks] = useState<InternshipTask[]>([]), [page, setPage] = useState(0), [total, setTotal] = useState(0), [open, setOpen] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!open) return; const controller = new AbortController(); setError('');
    void resourceContext(groupId, contextId, controller.signal).then(id => api<TaskPage>('/t3/tasks?' + new URLSearchParams({ groupId, page: String(page), size: '25' }), { headers: contextHeaders(id), signal: controller.signal })).then(result => {
      if (!controller.signal.aborted) { setTasks(old => page === 0 ? result.content : [...new Map([...old, ...result.content].map(task => [task.taskId, task])).values()]); setTotal(result.totalPages); }
    }).catch(() => { if (!controller.signal.aborted) { setTasks([]); setError('Chưa tải được công việc trong phạm vi hiện tại.'); } });
    return () => controller.abort();
  }, [groupId, contextId, open, page]);
  return <div className="chat-resource-picker"><button type="button" className="secondary" aria-expanded={open} disabled={locked} onClick={() => setOpen(v => !v)}><Icon name="briefcase" size={16}/>{open ? 'Đóng chọn công việc' : 'Liên kết công việc'}</button>
    {value && <span> Đã chọn một nhiệm vụ <button type="button" className="secondary" disabled={locked} onClick={() => changed(null)}>Bỏ liên kết</button></span>}
    {open && <div><label>Công việc liên quan<select aria-label="Công việc liên quan" disabled={locked} value={value?.resourceId || ''} onChange={e => changed(e.target.value ? { resourceType: 'TASK_ASSIGNMENT', resourceId: e.target.value } : null)}><option value="">Chọn nhiệm vụ…</option>{tasks.filter(task => task.groupId === groupId).flatMap(task => task.assignments.map(assignment => <option key={assignment.assignmentId} value={assignment.assignmentId}>{task.title} · Hồ sơ …{assignment.caseId.slice(-6)}</option>))}</select></label>
      {page + 1 < total && <button type="button" className="secondary" disabled={locked} onClick={() => setPage(v => v + 1)}>Xem thêm công việc</button>}{error && <p role="alert">{error}</p>}
    </div>}
  </div>;
}

export function ChatResourceLink({ resource, groupId, contextId }: { resource: ChatResource; groupId: string; contextId?: string }) {
  const [open, setOpen] = useState(false), [view, setView] = useState<{ title: string; description: string } | null>(null), [error, setError] = useState('');
  useEffect(() => {
    if (!open) return; const controller = new AbortController(); setView(null); setError('');
    void (async () => {
      const id = resource.resourceType === 'FREELANCE_DELIVERY' ? contextId : await resourceContext(groupId, contextId, controller.signal);
      const init = { headers: contextHeaders(id), signal: controller.signal };
      if(resource.resourceType==='FREELANCE_DELIVERY'){
        const d=await api<{agreementId:string;versionNo:number;artifact:{kind:string;note:string|null}}>(`/freelance/deliveries/${resource.resourceId}`,init);
        if(d.agreementId!==groupId)throw new Error('Target access changed');
        if(!controller.signal.aborted)setView({title:'Bàn giao phiên bản '+d.versionNo,description:d.artifact.note||'Xem sản phẩm và tệp trong mục Bàn giao và nghiệm thu của thỏa thuận.'});return;
      }
      if (resource.resourceType === 'WEEKLY_REPORT') {
        const report = await api<{ weekStart: string; completedWork: string }>(`/t3/reports/${resource.resourceId}`, init);
        if (!controller.signal.aborted) setView({ title: 'Báo cáo tuần ' + report.weekStart, description: report.completedWork }); return;
      }
      for (let page = 0, total = 1; page < total; page++) {
        const result = await api<TaskPage>('/t3/tasks?' + new URLSearchParams({ groupId, page: String(page), size: '100' }), init); total = result.totalPages;
        const match = result.content.find(task => task.groupId === groupId && task.assignments.some(a => a.assignmentId === resource.resourceId));
        if (match) {
          const task = await api<InternshipTask>(`/t3/tasks/${match.taskId}`, init);
          if (task.groupId !== groupId || !task.assignments.some(a => a.assignmentId === resource.resourceId)) throw new Error('Target access changed');
          if (!controller.signal.aborted) setView({ title: task.title, description: task.description }); return;
        }
      }
      throw new Error('Target is unavailable');
    })().catch(error => { if (!controller.signal.aborted) setError(error instanceof ApiError && [401,403,404].includes(error.status)
      ? 'Không còn quyền xem hoặc nội dung đã chuyển phạm vi.'
      : error instanceof ApiError ? 'Chưa tải được nội dung liên kết. Vui lòng đóng và mở lại để thử lại.'
      : 'Không còn quyền xem hoặc nội dung đã chuyển phạm vi.'); });
    return () => controller.abort();
  }, [open, resource.resourceId, resource.resourceType, groupId, contextId]);
  return <div className="chat-resource"><button type="button" className="secondary" onClick={() => setOpen(v => !v)}><Icon name="file" size={15}/>{open ? 'Đóng nội dung liên kết' : resource.resourceType === 'TASK_ASSIGNMENT' ? 'Xem công việc liên quan' : resource.resourceType==='FREELANCE_DELIVERY'?'Xem bàn giao liên quan':'Xem báo cáo liên quan'}</button>
    {open && <div aria-live="polite">{view ? <><strong>{view.title}</strong><p>{view.description}</p></> : error ? <small role="alert">{error}</small> : <small>Đang kiểm tra quyền và tải nội dung…</small>}</div>}
  </div>;
}

export function ChatDeliveryPicker({agreementId,locked,value,changed}:{agreementId:string;locked:boolean;value:ChatResource|null;changed:(v:ChatResource|null)=>void}){
 const [open,setOpen]=useState(false),[rows,setRows]=useState<{id:string;versionNo:number}[]>([]),[cursor,setCursor]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(next?:string){setBusy(true);setError('');try{const p=await api<{content:typeof rows;nextCursor:string|null}>(`/freelance/agreements/${agreementId}/deliveries`+(next?'?cursor='+encodeURIComponent(next):''));setRows(old=>next?[...old,...p.content]:p.content);setCursor(p.nextCursor);}catch(e){if(e instanceof ApiError&&e.status===410){setRows([]);setCursor(null);setError('Danh sách đã hết hạn. Đóng và mở lại để chọn phiên bản hiện tại.');}else{setRows([]);setError('Không tải được bàn giao trong phạm vi hiện tại.');}}finally{setBusy(false);}}
 useEffect(()=>{if(open)void load();},[open,agreementId]);
 return <div className="chat-resource-picker"><button className="secondary" type="button" disabled={locked||busy} onClick={()=>setOpen(v=>!v)}>{open?'Đóng chọn bàn giao':'Liên kết bàn giao'}</button>{value?.resourceType==='FREELANCE_DELIVERY'&&<button className="secondary" type="button" disabled={locked} onClick={()=>changed(null)}>Bỏ liên kết bàn giao</button>}{open&&<div><label>Phiên bản bàn giao<select aria-label="Phiên bản bàn giao" disabled={locked||busy} value={value?.resourceId||''} onChange={e=>changed(e.target.value?{resourceType:'FREELANCE_DELIVERY',resourceId:e.target.value}:null)}><option value="">Chọn phiên bản…</option>{rows.map(d=><option key={d.id} value={d.id}>Phiên bản {d.versionNo}</option>)}</select></label>{!rows.length&&!busy&&!error&&<small>Chưa có phiên bản bàn giao.</small>}{cursor&&<button className="secondary" type="button" disabled={locked||busy} onClick={()=>void load(cursor)}>Xem thêm phiên bản</button>}{error&&<p role="alert">{error}</p>}</div>}</div>;
}
