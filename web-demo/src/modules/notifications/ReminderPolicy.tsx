import {useEffect,useState} from 'react';
import { GuideSummary } from '../../ui/GuideSummary';
import {api,ApiError} from '../../api';
import {useNotificationCenter} from './NotificationHub';
type Policy={beforeMinutes:number[];overdueMinutes:number;version:number;inherited:boolean};
export function ReminderPolicy({groupId,termId,contextId}:{groupId?:string;termId?:string;contextId?:string}){
  const center=useNotificationCenter(contextId||'term-policy');
  const [policy,setPolicy]=useState<Policy|null>(null),[offsets,setOffsets]=useState(''),[overdue,setOverdue]=useState('0'),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const path='/notification-center/policies/'+(termId?'TERM/'+termId:'GROUP/'+groupId),headers:Record<string,string>=contextId?{'X-Context-Assignment-Id':contextId}:{};
  useEffect(()=>{if(!center?.enabled)return;const c=new AbortController();setPolicy(null);setError('');void api<Policy>(path,{signal:c.signal,headers}).then(p=>{if(!c.signal.aborted){setPolicy(p);setOffsets(p.beforeMinutes.join(', '));setOverdue(String(p.overdueMinutes));}}).catch(()=>{});return()=>c.abort();},[center?.enabled,groupId,termId,contextId]);
  if(!policy)return null;
  const minutes=offsets.split(',').map(s=>Number(s.trim())),valid=minutes.length>0&&minutes.length<=8&&minutes.every(n=>Number.isInteger(n)&&n>=1&&n<=10080)&&/^\d+$/.test(overdue)&&Number(overdue)<=10080;
  return <details className="notification-reminder-policy guide-toggle"><summary><GuideSummary icon="clock" title={termId?'Nhắc hạn nhiệm vụ trong kỳ':'Nhắc hạn nhiệm vụ của nhóm'} hint="Lịch nhắc trước hạn nộp nhiệm vụ" /></summary><p>{policy.inherited?'Đang dùng lịch nhắc của kỳ hoặc lịch mặc định.':'Đang dùng lịch nhắc riêng trong phạm vi này.'} Mặc định: trước 24 giờ, trước 1 giờ và khi quá hạn.</p><form onSubmit={event=>{event.preventDefault();if(!valid||busy)return;setBusy(true);setError('');void api<Policy>(path,{method:'POST',headers,body:JSON.stringify({expectedVersion:policy.version,beforeMinutes:minutes,overdueMinutes:Number(overdue)})}).then(p=>{setPolicy(p);setError('Đã lưu lịch nhắc.');}).catch(e=>setError(e instanceof ApiError&&e.status===409?'Lịch nhắc đã thay đổi. Tải lại trang để xem bản mới.':'Chưa lưu được lịch nhắc. Kiểm tra phân công hiện hành.')).finally(()=>setBusy(false));}}><fieldset disabled={busy}><label>Nhắc trước hạn (phút, cách nhau bằng dấu phẩy)<input value={offsets} onChange={e=>setOffsets(e.target.value)} placeholder="1440, 60"/></label><label>Nhắc quá hạn sau (phút)<input type="number" min="0" max="10080" value={overdue} onChange={e=>setOverdue(e.target.value)}/></label><button disabled={!valid}>Lưu lịch nhắc</button></fieldset>{error&&<p role="status">{error}</p>}</form></details>;
}
