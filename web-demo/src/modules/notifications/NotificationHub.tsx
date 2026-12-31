import {useCallback,useEffect,useRef,useState} from 'react';
import {api,ApiError} from '../../api';
import {Icon} from '../../components';
import {readRoute} from '../../routing/routes';
import {useBrowserRouting} from '../../routing/BrowserRouting';
import {academicTermScopeLabel} from '../../ui/academicTerms';
import './notifications.css';

type Status={enabled:boolean;automaticEmail:boolean;digestMinutes:number};
type Notice={id:string;category:string;title:string;message:string;createdAt:string;readAt:string|null;version:number;available:boolean;schoolOrgId:string|null;enterpriseOrgId:string|null;termId:string|null;emailState?:string};
type Page={content:Notice[];nextCursor:string|null;unreadCount:number};
type Scopes={organizations:{id:string;name:string}[];terms:{id:string;name:string}[]};
const labels:Record<string,string>={verification:'Xác minh',cooperation:'Hợp tác',proposal:'Ứng viên',placement:'Tiếp nhận thực tập',tasks:'Nhiệm vụ',reports:'Báo cáo',grades:'Đánh giá và điểm',operations:'Phối hợp',organization:'Tổ chức và quyền',network:'Mạng lưới',chat:'Trao đổi',meetings:'Lịch họp',freelance:'Freelance',deadlines:'Nhắc hạn'};
const deliveryLabels:Record<string,string>={IN_APP_ONLY:'Chỉ trong ứng dụng',SENT:'Đã gửi email',QUEUED:'Email đang chờ gửi',PENDING:'Email đang chờ gửi',RETRY_WAIT:'Email đang chờ gửi lại',LEASED:'Đang gửi email',DISPATCHING:'Đang gửi email',FAILED:'Chưa gửi được email',SUPPRESSED:'Email không còn cần gửi',CANCELLED:'Email đã ngừng gửi',HISTORY:'Thông báo lịch sử'};
// The bell, the menu and the notification page read the same delivery policy; reuse it briefly instead of asking per component.
const statusReads=new Map<string,{at:number;value:Promise<Status>}>();
function readStatus(userId:string){
  const cached=statusReads.get(userId);if(cached&&Date.now()-cached.at<60000)return cached.value;
  const value=api<Status>('/notification-center/status').catch(e=>{statusReads.delete(userId);throw e;});
  statusReads.set(userId,{at:Date.now(),value});return value;
}
export function useNotificationCenter(userId:string){
  const [status,setStatus]=useState<Status|null>(null);
  useEffect(()=>{let live=true;setStatus(null);void readStatus(userId).then(value=>{if(live)setStatus(value);}).catch(()=>{if(live)setStatus({enabled:false,automaticEmail:false,digestMinutes:15});});return()=>{live=false;};},[userId]);
  return status;
}
export function NotificationHub({userId,disabled=false,embedded=false,initialCategory=''}:{userId:string;disabled?:boolean;embedded?:boolean;initialCategory?:string}){
  const status=useNotificationCenter(userId);
  const router=useBrowserRouting(),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(embedded),[count,setCount]=useState<number|null>(null),[revision,setRevision]=useState(0);
  const latest=useRef<{open:boolean;count:number|null}>({open:embedded,count:null});latest.current.open=open;
  const [page,setPage]=useState<Page>({content:[],nextCursor:null,unreadCount:0}),[scopes,setScopes]=useState<Scopes>({organizations:[],terms:[]});
  const [state,setState]=useState('all'),[category,setCategory]=useState(initialCategory),[org,setOrg]=useState(''),[term,setTerm]=useState(''),[search,setSearch]=useState(''),[query,setQuery]=useState('');
  const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const epoch=useRef(0),readGeneration=useRef(0),countGeneration=useRef(0),active=useRef(true),paused=useRef(false);
  const updateCount=useCallback((value:number)=>{latest.current.count=value;setCount(value);window.dispatchEvent(new CustomEvent('bridora:notification-center-count',{detail:value}));},[]);
  useEffect(()=>{active.current=true;epoch.current++;setPage({content:[],nextCursor:null,unreadCount:0});setCount(null);return()=>{active.current=false;epoch.current++;};},[userId]);
  const refreshCount=useCallback(async()=>{const current=epoch.current,request=++countGeneration.current;try{const value=await api<{unreadCount:number}>('/notification-center/count');if(active.current&&current===epoch.current&&request===countGeneration.current){const previous=latest.current.count;updateCount(value.unreadCount);if(latest.current.open&&previous!==null&&previous!==value.unreadCount)setRevision(v=>v+1);}}catch(e){if(active.current&&current===epoch.current&&request===countGeneration.current){setCount(null);if(e instanceof ApiError&&[401,403].includes(e.status))setPage({content:[],nextCursor:null,unreadCount:0});}}},[userId,updateCount]);
  useEffect(()=>{
    const expired=()=>{paused.current=true;epoch.current++;readGeneration.current++;countGeneration.current++;setPage({content:[],nextCursor:null,unreadCount:0});setScopes({organizations:[],terms:[]});setCount(null);setBusy(false);setLoading(false);setError('Đăng nhập lại để tải thông báo của bạn.');if(!embedded)setOpen(false);};
    // Sign-out also resumes the session flag; only a session that expired here needs a reload.
    const restored=()=>{if(!paused.current)return;paused.current=false;setRevision(v=>v+1);void refreshCount();};
    window.addEventListener('session-expired',expired);window.addEventListener('session-restored',restored);
    return()=>{window.removeEventListener('session-expired',expired);window.removeEventListener('session-restored',restored);};
  },[userId,embedded,refreshCount]);
  useEffect(()=>{void refreshCount();const timer=setInterval(()=>void refreshCount(),15000),focus=()=>void refreshCount();window.addEventListener('focus',focus);window.addEventListener('collaboration-updated',focus);return()=>{clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('collaboration-updated',focus);};},[refreshCount]);
  useEffect(()=>{const timer=setTimeout(()=>setQuery(search.trim()),250);return()=>clearTimeout(timer);},[search]);
  useEffect(()=>{if(embedded)return;if(open){dialog.current?.showModal();}else dialog.current?.close();},[open,embedded]);
  useEffect(()=>{if(!open)return;const c=new AbortController();void api<Scopes>('/notification-center/scopes',{signal:c.signal}).then(value=>{if(!c.signal.aborted)setScopes(value);}).catch(()=>{});return()=>c.abort();},[open,userId]);
  const params=()=>{const p=new URLSearchParams({state,limit:'25'});if(category)p.set('category',category);if(org)p.set('organizationId',org);if(term)p.set('termId',term);if(query)p.set('search',query);return p;};
  useEffect(()=>{if(!open)return;const c=new AbortController(),request=++readGeneration.current;setLoading(true);setError('');setPage({content:[],nextCursor:null,unreadCount:0});void api<Page>('/notification-center?'+params(),{signal:c.signal}).then(value=>{if(!c.signal.aborted&&request===readGeneration.current){setPage(value);updateCount(value.unreadCount);}}).catch(e=>{if(!c.signal.aborted&&request===readGeneration.current)setError(e instanceof ApiError&&[401,403].includes(e.status)?'Phiên hoặc quyền truy cập đã thay đổi.':'Chưa tải được thông báo. Hãy thử lại.');}).finally(()=>{if(!c.signal.aborted&&request===readGeneration.current)setLoading(false);});return()=>c.abort();},[open,userId,state,category,org,term,query,revision,updateCount]);
  async function older(){if(!page.nextCursor||loading)return;const current=epoch.current,request=++readGeneration.current;setLoading(true);setError('');try{const p=params();p.set('cursor',page.nextCursor);const value=await api<Page>('/notification-center?'+p);if(active.current&&current===epoch.current&&request===readGeneration.current){setPage(old=>({...value,content:[...new Map([...old.content,...value.content].map(item=>[item.id,item])).values()]}));updateCount(value.unreadCount);}}catch{if(active.current&&current===epoch.current)setError('Chưa tải được thông báo cũ hơn.');}finally{if(active.current&&current===epoch.current)setLoading(false);}}
  async function mark(item?:Notice){if(busy||disabled)return;const current=epoch.current;setBusy(true);setError('');try{await api(item?'/notification-center/'+item.id+'/read':'/notification-center/read-all',{method:'POST',...(item?{body:JSON.stringify({expectedVersion:item.version})}:{})});if(active.current&&current===epoch.current){setRevision(v=>v+1);void refreshCount();}}catch(e){if(active.current&&current===epoch.current)setError(e instanceof ApiError&&e.status===409?'Thông báo vừa thay đổi. Tải lại trước khi đánh dấu.':'Chưa xác nhận được trạng thái đã đọc. Tải lại để kiểm tra trước khi thử tiếp.');}finally{if(active.current&&current===epoch.current)setBusy(false);}}
  async function follow(item:Notice){if(busy||disabled)return;const current=epoch.current;setBusy(true);setError('');try{const value=await api<{href:string}>('/notification-center/'+item.id+'/open',{method:'POST'});if(!active.current||current!==epoch.current)return;const url=new URL(value.href,location.origin);if(url.origin!==location.origin||!value.href.startsWith('/')||value.href.startsWith('//'))throw new Error('Invalid target');const target=readRoute(url.pathname,url.search,url.hash);if(target.kind==='not-found')throw new Error('Unknown target');
      if(router){if(router.go(target))setOpen(false);}else location.assign(value.href);
      // Opening an item does not silently mark it read or replay business actions.
    }catch(e){if(active.current&&current===epoch.current){setError(e instanceof ApiError&&e.status===404?'Nội dung không còn được phép xem. Thông báo vẫn được giữ trong lịch sử.':'Chưa mở được nội dung liên quan.');setRevision(v=>v+1);}}finally{if(active.current&&current===epoch.current)setBusy(false);}}
  const termOptions = scopes.terms.map(item => ({ value: item.id, label: academicTermScopeLabel(item.name) }));
  const selectedTermLabel = termOptions.find(item => item.value === term)?.label || 'Tất cả kỳ';
  const content=<section className="unified-notification-center" aria-label="Trung tâm thông báo">
    <header><div><h2>Thông báo</h2><p aria-live="polite">{count===null?'Đang kiểm tra số thông báo':`${count} thông báo chưa đọc`}</p></div>
      <div className="notification-hub-actions"><button className="secondary" disabled={loading||busy} onClick={()=>{setRevision(v=>v+1);void refreshCount();}}>Làm mới</button><button className="secondary" disabled={busy||loading||!count} onClick={()=>void mark()}>Đánh dấu tất cả đã đọc</button></div>
      {!embedded&&<button className="secondary" onClick={()=>setOpen(false)} aria-label="Đóng trung tâm thông báo"><Icon name="close" size={18}/></button>}</header>
    <p className="notification-auto-policy">{status?.automaticEmail?'Email công việc được gửi tự động đến người liên quan. Tin nhắn chưa đọc được tổng hợp mỗi 15 phút.':'Thông báo được lưu trong ứng dụng. Hiện chưa gửi email tự động.'}</p>
    <div className="notification-hub-filters"><label>Trạng thái<select value={state} onChange={e=>setState(e.target.value)}><option value="all">Tất cả</option><option value="unread">Chưa đọc</option><option value="read">Đã đọc</option></select></label>
      <label>Loại thông báo<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Tất cả loại</option>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>Tổ chức<select value={org} onChange={e=>setOrg(e.target.value)}><option value="">Tất cả tổ chức</option>{scopes.organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <label className="notification-hub-term-filter">Kỳ thực tập
        <select value={term} title={selectedTermLabel} onChange={e=>setTerm(e.target.value)}>
          <option value="">Tất cả kỳ</option>
          {termOptions.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="notification-hub-search"><input type="search" aria-label="Tìm thông báo" value={search} maxLength={120} placeholder="Tìm thông báo…" onChange={e=>setSearch(e.target.value)}/></label>
    </div>
    {error&&<p className="notification-hub-error" role="alert">{error}</p>}{loading&&<p role="status">Đang tải thông báo…</p>}
    {!loading&&!error&&!page.content.length&&<p className="notification-hub-empty">Chưa có thông báo phù hợp với bộ lọc.</p>}
    <div className="notification-hub-scroll" role="region" aria-label="Danh sách thông báo" aria-busy={loading} tabIndex={page.content.length?0:undefined}>
    <ul className="notification-hub-list">{page.content.map(item=><li key={item.id} className={item.readAt?'is-read':'is-unread'}><div className="notification-hub-meta"><span>{labels[item.category]||'Công việc'}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('vi-VN')}</time><span>{item.readAt?'Đã đọc':'Chưa đọc'}</span></div><h3>{item.title}</h3><p>{item.message}</p>{item.emailState&&<small className="notification-email-state">{deliveryLabels[item.emailState]||deliveryLabels.QUEUED}</small>}<div className="notification-hub-actions">{item.available?<button disabled={busy||disabled} onClick={()=>void follow(item)}>Mở nội dung</button>:<span>Nội dung không còn được phép mở.</span>}{!item.readAt&&<button className="secondary" disabled={busy||disabled} onClick={()=>void mark(item)}>Đánh dấu đã đọc</button>}</div></li>)}</ul>
    {page.nextCursor&&<button className="secondary" disabled={loading||busy} onClick={()=>void older()}>Xem thông báo cũ hơn</button>}
    </div>
  </section>;
  return <>{!embedded&&<button ref={trigger} type="button" className="navigation-notifications" aria-label="Mở trung tâm thông báo" disabled={disabled} onClick={()=>setOpen(true)}><Icon name="bell" size={18}/><span className="navigation-notifications-label">Thông báo</span>{count!==null&&count>0&&<span className="notification-hub-count" aria-label={`${count} thông báo chưa đọc`}>{count>99?'99+':count}</span>}</button>}{embedded?content:<dialog ref={dialog} className="notification-hub-dialog" aria-label="Trung tâm thông báo" onClose={()=>{setOpen(false);trigger.current?.focus();}} onCancel={()=>setOpen(false)}>{content}</dialog>}</>;
}
