import {useEffect,useRef,useState} from 'react';
import {api,ApiError} from '../../api';
import {Icon} from '../../components';
import {useBrowserRouting} from '../../routing/BrowserRouting';
import {readRoute} from '../../routing/routes';
import './demand/demand-ai.css';
import {nextAdvice,type NextAdvice as Advice} from './nextSteps';

export function CooperationNextSteps({organizationId,id,version,side='enterprise',kind='cooperations',onEdit}:{organizationId:string;id:string;version:number;side?:'enterprise'|'school';kind?:'demands'|'cooperations';onEdit?:()=>void}) {
  const [packet,setPacket]=useState<{scope:string;value:Advice}|null>(null),[failure,setFailure]=useState<{scope:string;message:string}|null>(null),[busy,setBusy]=useState(false),[reload,setReload]=useState(0),epoch=useRef(0),router=useBrowserRouting();
  const path=`/${side}/${kind}/${encodeURIComponent(id)}/next-steps?version=${version}`;
  const key=organizationId+path,active=useRef(key);active.current=key;
  const advice=packet?.scope===key?packet.value:null,error=failure?.scope===key?failure.message:'';
  useEffect(()=>{let live=true;epoch.current++;setPacket(null);setFailure(null);setBusy(false);const controller=new AbortController();
    void api<unknown>(path,{signal:controller.signal,headers:{'X-Organization-Id':organizationId}}).then(nextAdvice).then(value=>{if(live&&active.current===key)setPacket({scope:key,value});}).catch(e=>{if(live&&active.current===key)setFailure({scope:key,message:adviceFailure(e)});});
    return()=>{live=false;epoch.current++;controller.abort();};
  },[path,organizationId,key,reload]);
  async function go(action:Advice['actions'][number]) {
    if(busy)return;const current=epoch.current;setBusy(true);setFailure(null);
    try{const fresh=nextAdvice(await api<unknown>(path,{headers:{'X-Organization-Id':organizationId}}));if(epoch.current!==current||active.current!==key)return;setPacket({scope:key,value:fresh});
      if(!fresh.actions.some(a=>a.code===action.code&&a.targetId===action.targetId&&a.href===action.href))return;
      if(action.code==='EDIT_DEMAND')onEdit?.();
      else if(action.href&&router){const url=new URL(action.href,location.origin);router.go(readRoute(url.pathname,url.search,''));}
    }catch(e){if(epoch.current===current&&active.current===key){setPacket(null);setFailure({scope:key,message:adviceFailure(e)});}}
    finally{if(epoch.current===current&&active.current===key)setBusy(false);}
  }
  return <aside className="cooperation-next-steps" aria-label="Gợi ý bước tiếp theo"><strong><Icon name="sparkles" size={16}/> Gợi ý bước tiếp theo</strong><p role={error?'alert':'status'}>{error||advice?.summary||'Đang kiểm tra trạng thái và quyền…'}</p>
    <div className="button-row">{advice?.actions.filter(a=>a.code!=='EDIT_DEMAND'||!!onEdit).map(a=><button type="button" className="secondary" key={a.code+a.targetId} disabled={busy} onClick={()=>void go(a)}>{a.label}</button>)}</div>
    {error&&<button type="button" className="secondary" disabled={busy} onClick={()=>setReload(n=>n+1)}>Kiểm tra lại gợi ý</button>}
  </aside>;
}

function adviceFailure(error:unknown):string {
  if(error instanceof ApiError){
    if(error.status===401)return 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.';
    if(error.status===403||error.status===404)return 'Quyền, phiên bản hoặc trạng thái đã thay đổi. Bạn không còn quyền xem hồ sơ này hoặc hồ sơ không còn trong phạm vi được phép.';
    if(error.status===409)return 'Hồ sơ đã thay đổi. Hãy mở lại phiên bản mới trước khi tiếp tục.';
  }
  return 'Chưa tải được gợi ý. Bạn có thể kiểm tra lại; thông tin đang xem được giữ nguyên.';
}
