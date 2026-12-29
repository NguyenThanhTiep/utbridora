import {useEffect,useRef,useState} from 'react';
import { GuideSummary } from '../../ui/GuideSummary';
import {api,ApiError} from '../../api';
export type ScreeningAction={key:string;label:string;reason:string;owner:string;missing:string[];allowed:boolean;target:'CREATE'|'PLAN'|'CASE'|'INVITE'|'TEMPLATES'|null;targetId:string|null};
type Advice={source:'java';version:string;actions:ScreeningAction[];coverage:string};
export function ScreeningNextActions({cooperationId,planId,disabled,revision,onOpen,denied}:{cooperationId:string;planId?:string;disabled:boolean;revision:number;onOpen:(action:ScreeningAction)=>void;denied:(e:unknown)=>boolean}){
  const context=JSON.stringify([cooperationId,planId,revision]),live=useRef({context,disabled,onOpen});live.current={context,disabled,onOpen};
  const [advice,setAdvice]=useState<Advice|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0);const epoch=useRef(0);
  const query=new URLSearchParams({cooperationId,...(planId?{planId}:{})}).toString();
  useEffect(()=>{const n=++epoch.current,controller=new AbortController();setAdvice(null);setError('');setBusy(false);api<Advice>('/screening/next-actions?'+query,{signal:controller.signal}).then(r=>{if(r.source!=='java'||typeof r.version!=='string'||!Array.isArray(r.actions))throw new Error('Invalid Java advice contract');if(n===epoch.current&&!controller.signal.aborted)setAdvice(r);}).catch(e=>{if(n===epoch.current&&!controller.signal.aborted&&!denied(e))setError('Chưa đọc được bước tiếp theo. Nội dung đang sửa được giữ nguyên.');});return()=>{epoch.current++;controller.abort();};},[context,reload]);
  async function open(action:ScreeningAction){if(!advice||disabled||busy)return;const key=context,n=++epoch.current;setBusy(true);setError('');try{
    const target=await api<ScreeningAction>('/screening/next-actions/resolve?'+query+'&'+new URLSearchParams({key:action.key,version:advice.version}));
    if(n!==epoch.current||key!==live.current.context||live.current.disabled)return;
    if(!target.allowed||!target.target||!target.targetId)throw new Error('Unavailable target');live.current.onOpen(target);
  }catch(e){if(n===epoch.current&&key===live.current.context&&!denied(e)){setAdvice(null);setError(e instanceof ApiError&&e.status===409?'Gợi ý đã thay đổi. Hãy kiểm tra lại quyền, đồng ý và trạng thái trước khi mở.':'Chưa kiểm chứng được thao tác; chưa điều hướng. Nội dung đang sửa được giữ nguyên.');}}finally{if(n===epoch.current)setBusy(false);}}
  return <details className="screening-next-actions guide-toggle" open><summary><GuideSummary icon="sparkles" title="Gợi ý bước tiếp theo" hint="Theo trạng thái và quyền hiện hành, chỉ điều hướng" /></summary>{error&&<p role="alert">{error}</p>}{!advice&&!error&&<p role="status">Đang kiểm tra trạng thái và quyền…</p>}{advice&&<><p className="ws-field-note">{screeningAdviceText(advice.coverage)} Chỉ điều hướng; không tự thực hiện nghiệp vụ.</p><ul>{advice.actions.map(a=><li key={a.key}><div><strong>{screeningAdviceText(a.label)}</strong><p>{screeningAdviceText(a.reason)}</p><small>Người xử lý: {screeningAdviceText(a.owner)}</small><small>{a.missing.length?'Còn thiếu: '+a.missing.map(screeningAdviceText).join('; '):'Đã đáp ứng các điều kiện ở lần kiểm tra này; sẽ kiểm tra lại khi mở.'}</small></div><button type="button" className="secondary" disabled={disabled||busy||!a.allowed} aria-label={'Mở gợi ý: '+a.label} onClick={()=>void open(a)}>{busy?'Đang kiểm tra…':a.allowed?screeningActionLabel(a.target):'Chưa đủ điều kiện'}</button></li>)}</ul></>}<button type="button" className="secondary" disabled={busy} onClick={()=>setReload(n=>n+1)}>Kiểm tra lại gợi ý</button>{disabled&&<p className="ws-field-note">Lưu hoặc bỏ nội dung đang sửa, đối chiếu thao tác đang chờ trước khi điều hướng.</p>}</details>;
}

export function screeningAdviceText(text:string):string {
  return text.replace(/\bJava rules\b/g,'Quy tắc nghiệp vụ của hệ thống').replace(/\bAPPROVED\b/g,'đã phê duyệt').replace(/\bACTIVE\b/g,'đang hoạt động')
    .replace(/\bSHARED\b/g,'đã được chia sẻ').replace(/\bconsent\b/gi,'sự đồng ý').replace(/\breservation\b/gi,'thời hạn giữ chỗ')
    .replace(/\bMANAGE\b/g,'quản lý kế hoạch').replace(/\bASSESS\b/g,'đánh giá').replace(/\bINTERVIEW\b/g,'phỏng vấn');
}
function screeningActionLabel(target:ScreeningAction['target']):string {
  switch(target){case 'CREATE':return 'Lập kế hoạch tuyển chọn';case 'PLAN':return 'Tiếp tục kế hoạch';case 'TEMPLATES':return 'Quản lý mẫu đề';case 'INVITE':return 'Mở form mời ứng viên';case 'CASE':return 'Xem bài chờ đánh giá';default:return 'Xem hướng dẫn';}
}
