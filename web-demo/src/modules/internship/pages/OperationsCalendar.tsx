import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { DateInput } from '../../../ui/DateInput';
import { formatDateDMY } from '../../../ui/dateFormat';
import { workflowPages, workflowError } from '../workflow-api';
import type { CalendarEvent, OperationsScope } from '../operations-types';
const lost=(e:unknown)=>e instanceof ApiError && [401,403,404].includes(e.status) && e.errorCode!=='CSRF_INVALID';
const stateLabels:Record<string,string>={NEW:'Mới giao',IN_PROGRESS:'Đang thực hiện',SUBMITTED:'Chờ nhận xét',REVISION_REQUIRED:'Cần bổ sung',COMPLETED:'Hoàn thành'};
const inputDate=(date:Date)=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
export function OperationsCalendar({scope,denied,caseId}:{scope:OperationsScope;denied:()=>void;caseId?:string}) {
  const [from,setFrom]=useState(()=>inputDate(new Date(Date.now()-7*86400000))),[until,setUntil]=useState(()=>inputDate(new Date(Date.now()+14*86400000))),[range,setRange]=useState({from:new Date(Date.now()-7*86400000).toISOString(),until:new Date(Date.now()+14*86400000).toISOString()});
  const [rows,setRows]=useState<CalendarEvent[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  useEffect(()=>{const c=new AbortController();setRows([]);setError('');setLoading(true);
    void workflowPages<CalendarEvent>('/t3/calendar?'+new URLSearchParams({...range,...(caseId?{caseId}:{})}),scope.contextId,c.signal).then(v=>{if(!c.signal.aborted)setRows(v);})
      .catch(e=>{if(!c.signal.aborted){if(lost(e))denied();else setError(workflowError(e));}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return ()=>c.abort();},[scope,range,caseId]);
  return <section className="panel stack operations-calendar"><header className="operations-panel-heading"><h2>Lịch hạn nhiệm vụ</h2></header><form className="t3-inline-form operations-calendar-filter" onSubmit={e=>{e.preventDefault();const a=new Date(from),b=new Date(until);if(!Number.isFinite(a.getTime()) || !Number.isFinite(b.getTime()) || a>=b || b.getTime()-a.getTime()>62*86400000){setError('Chọn khoảng thời gian tăng dần, tối đa 62 ngày.');return;}setRange({from:a.toISOString(),until:b.toISOString()});}}>
    <label>Từ thời điểm<DateInput type="datetime-local" aria-label="Từ thời điểm" value={from} required onChange={e=>setFrom(e.target.value)}/></label><label>Đến thời điểm<DateInput type="datetime-local" aria-label="Đến thời điểm" value={until} required onChange={e=>setUntil(e.target.value)}/></label><button>Xem lịch nhiệm vụ</button></form>
    {error && <p role="alert">{error}</p>}{loading && <p role="status">Đang tải lịch…</p>}{!loading && !error && rows.length===0 && <p>Không có nhiệm vụ trong khoảng này.</p>}
    {!!rows.length && <ul className="operations-calendar-list" aria-label="Hạn nhiệm vụ" tabIndex={0}>
      {rows.map(row=><li key={row.taskId+':'+(row.assignmentId || '')}>
        <div><strong>{row.title}</strong><time dateTime={row.dueAt}>{formatDateDMY(row.dueAt)} · {new Date(row.dueAt).toLocaleTimeString('vi-VN', {hour:'2-digit',minute:'2-digit'})}</time></div>
        {row.state && <span className={'t3-state t3-state-'+row.state}>{stateLabels[row.state] || row.state}</span>}
      </li>)}
    </ul>}
  </section>;
}
