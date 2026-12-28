import {academicTermScopeLabel} from '../../../ui/academicTerms';
import {useEffect,useRef,useState} from 'react';
import {useBrowserRouting} from '../../../routing/BrowserRouting';
import {readRoute} from '../../../routing/routes';
import {formatDateTimeDMY} from '../../../ui/dateFormat';
import {accessLost,workflowPages,workflowRead} from '../workflow-api';
import {assignmentStateLabel} from '../displayLabels';
import './student-assist.css';
export type NextAction={key:string;title:string;reason:string;handler:string;missing:string;state:string;dueAt:string|null;assignedAt?:string|null;kind:string;taskId:string|null;assignmentId:string|null;submissionId:string|null;reportId:string|null;weekStart:string|null;enabled:boolean;version:number};
type Advice={caseId:string;source:string;version:string;actions:NextAction[];coverage:string};
type Case={caseId:string;enterpriseName:string;termCode:string};
const VN='Asia/Ho_Chi_Minh';
function deadline(dueAt:string|null,now:number){
  const at=dueAt?Date.parse(dueAt):NaN;if(!Number.isFinite(at))return {text:'Chưa có thời hạn',tone:'neutral'};
  const diff=at-now,hours=Math.ceil(Math.abs(diff)/3600000),days=Math.floor(Math.abs(diff)/86400000);
  if(diff<0)return {text:days>=1?`Quá hạn ${days} ngày`:Math.abs(diff)<3600000?'Quá hạn dưới 1 giờ':`Quá hạn ${hours} giờ`,tone:'overdue'};
  const today=formatDateTimeDMY(now,VN).split(' · ')[0]===formatDateTimeDMY(at,VN).split(' · ')[0];
  return {text:today?`Hết hạn hôm nay · ${diff<3600000?'Còn dưới 1 giờ':`Còn ${hours} giờ`}`:diff<86400000?`Còn ${hours} giờ`:`Còn ${Math.ceil(diff/86400000)} ngày`,tone:diff<=172800000?'soon':'neutral'};
}
export function InternshipNextActions({caseId,contextId,weekStart,refresh=0,blocked=false,onTask,denied}:{caseId?:string;contextId?:string;weekStart?:string;refresh?:number;blocked?:boolean;onTask?:(task:string,assignment:string)=>void;denied:()=>void}) {
  const [cases,setCases]=useState<Case[]>([]),[selected,setSelected]=useState(caseId||''),[advice,setAdvice]=useState<Advice>(),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false),[collapsed,setCollapsed]=useState(false),[expanded,setExpanded]=useState(false),[waitingExpanded,setWaitingExpanded]=useState(false);
  const router=useBrowserRouting(),epoch=useRef(0),locked=useRef(blocked);locked.current=blocked;
  useEffect(()=>{if(caseId){setSelected(caseId);return;}const c=new AbortController();setSelected('');setCases([]);
    void workflowPages<Case>('/t3/me/cases',undefined,c.signal).then(rows=>{if(!c.signal.aborted){setCases(rows);if(rows.length===1)setSelected(rows[0].caseId);}}).catch(e=>{if(!c.signal.aborted&&accessLost(e))denied();});return()=>c.abort();
  },[caseId,contextId]);
  const current=caseId||selected;
  useEffect(()=>{setExpanded(false);setWaitingExpanded(false);},[current,contextId,weekStart]);
  const session=useRef({scope:current+contextId,since:Date.now()});if(session.current.scope!==current+contextId)session.current={scope:current+contextId,since:Date.now()};
  useEffect(()=>{const c=new AbortController();epoch.current++;setAdvice(undefined);setError('');setBusy(false);if(!current)return()=>c.abort();
    void workflowRead<Advice>('/t3/cases/'+current+'/next-actions'+(weekStart?'?weekStart='+weekStart:''),contextId,c.signal).then(data=>{if(!c.signal.aborted){if(data.caseId!==current)throw Error('Scope mismatch');setAdvice(data);}}).catch(e=>{if(!c.signal.aborted){if(accessLost(e))denied();setError('Chưa tải được gợi ý. Hãy kiểm tra lại quyền và hồ sơ.');}});return()=>{c.abort();epoch.current++;};
  },[current,contextId,weekStart,refresh,attempt]);
  async function open(action:NextAction){if(!advice||blocked||busy)return;const ticket=epoch.current;setBusy(true);setError('');try{
    const q=new URLSearchParams({key:action.key,version:advice.version});if(weekStart)q.set('weekStart',weekStart);
    const target=await workflowRead<NextAction>('/t3/cases/'+current+'/next-actions/resolve?'+q,contextId,AbortSignal.timeout(20000));
    if(ticket!==epoch.current||locked.current)return;
    if(target.key!==action.key||!target.enabled)throw Error('Changed target');
    if(target.kind==='REPORT'){
      const href='/thuc-tap/bao-cao-danh-gia#case='+current+'&weekStart='+target.weekStart;
      if(router)router.go(readRoute('/thuc-tap/bao-cao-danh-gia','',href.split('#')[1]?'#'+href.split('#')[1]:''));
      else {history.pushState(null,'',href);window.dispatchEvent(new PopStateEvent('popstate'));}
    }else if(target.taskId&&target.assignmentId)onTask?.(target.taskId,target.assignmentId);
  }catch(e){if(ticket===epoch.current){setAdvice(undefined);setError('Quyền hoặc dữ liệu đã thay đổi. Tải lại gợi ý trước khi tiếp tục.');if(accessLost(e))denied();}}finally{if(ticket===epoch.current)setBusy(false);}}
  const waiting=advice?.actions.filter(a=>a.kind==='TASK'&&a.state==='SUBMITTED')||[],active=advice?.actions.filter(a=>a.kind!=='TASK'||a.state!=='SUBMITTED')||[];
  function row(a:NextAction){const pending=a.state==='SUBMITTED',due=deadline(a.dueAt,Date.now()),isNew=a.kind==='TASK'&&a.state==='NEW'&&!!a.assignedAt&&Date.parse(a.assignedAt)>=session.current.since;
    return <li key={a.key} data-state={a.state} data-urgency={pending?'waiting':due.tone}><div className="student-next-content"><div className="student-next-title"><strong>{a.title}</strong><span className={'t3-state t3-state-'+a.state}>{pending?'Chờ Mentor nhận xét':a.kind==='REPORT'?({MISSING:'Chưa có báo cáo',DRAFT:'Bản nháp',REVIEWED:'Đã nhận xét'}[a.state]||a.state):a.state==='REVISION_REQUIRED'?'Cần chỉnh sửa':assignmentStateLabel(a.state)}</span>{isNew&&<span className="t3-new-badge">Mới giao</span>}{!pending&&a.kind==='TASK'&&due.tone!=='neutral'&&<span className={'student-due-badge is-'+due.tone}>{due.text}</span>}</div><p>{a.reason}</p><div className="student-next-meta"><span>Người xử lý: {a.handler}</span>{a.dueAt?<time dateTime={a.dueAt} title={formatDateTimeDMY(a.dueAt,VN)+' (giờ Việt Nam)'}>Hạn hoàn thành: {formatDateTimeDMY(a.dueAt,VN)}</time>:<span>Chưa có thời hạn</span>}{!pending&&due.tone==='neutral'&&a.dueAt&&<span>{due.text}</span>}{a.missing&&a.missing!==(pending?'Chờ Mentor nhận xét':'')&&<span>{a.missing}</span>}</div></div><button type="button" className="secondary" disabled={busy||blocked||!a.enabled||a.kind!=='REPORT'&&!onTask} onClick={()=>void open(a)}>{a.kind==='REPORT'?'Mở báo cáo':a.kind==='SUBMISSION'?'Mở bài nộp hiện hành':a.state==='REVISION_REQUIRED'?'Xem nhận xét và chỉnh sửa':'Mở nhiệm vụ'}</button></li>;
  }
  return <section className="student-assist" aria-label="Việc bạn nên làm tiếp theo"><div className="student-assist-heading"><h3>Việc bạn nên làm tiếp theo</h3><div className="actions"><button className="secondary" type="button" onClick={()=>setAttempt(v=>v+1)} disabled={busy}>Tải lại gợi ý</button><button className="secondary" type="button" onClick={()=>setCollapsed(v=>!v)} aria-expanded={!collapsed}>{collapsed?'Xem gợi ý':'Thu gọn gợi ý'}</button></div></div>
    {!caseId&&cases.length>1&&<label>Hồ sơ thực tập<select value={selected} disabled={busy||blocked} onChange={e=>setSelected(e.target.value)}><option value="">Chọn hồ sơ</option>{cases.map(c=><option key={c.caseId} value={c.caseId}>{c.enterpriseName} · {academicTermScopeLabel(c.termCode)}</option>)}</select></label>}
    {error&&<p role="alert">{error}</p>}<div hidden={collapsed}>{advice?<><small>Bộ xử lý nội bộ · {advice.coverage}</small>{active.length>0&&<><p className="student-next-count">Hiển thị {expanded?active.length:Math.min(3,active.length)} trong {active.length} gợi ý cần chú ý được trả về.</p><ul className="student-next-actions" aria-label="Công việc cần chú ý">{(expanded?active:active.slice(0,3)).map(row)}</ul>{active.length>3&&<button type="button" className="secondary" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Thu gọn công việc':'Xem thêm công việc'}</button>}</>}{waiting.length>0&&<section className="student-waiting" aria-label="Đang chờ phản hồi"><h4>Đang chờ phản hồi ({waiting.length})</h4><ul className="student-next-actions">{(waitingExpanded?waiting:waiting.slice(0,3)).map(row)}</ul>{waiting.length>3&&<button type="button" className="secondary" aria-expanded={waitingExpanded} onClick={()=>setWaitingExpanded(v=>!v)}>{waitingExpanded?'Thu gọn phản hồi':'Xem thêm phản hồi'}</button>}</section>}{!advice.actions.length&&<p>Chưa có công việc cần bạn xử lý trong hồ sơ này.</p>}</>:!error&&<p>{current?'Đang kiểm tra công việc được phép…':'Chọn hồ sơ để xem gợi ý đúng phạm vi.'}</p>}</div>
  </section>;
}
