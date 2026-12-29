import {useEffect,useRef,useState} from 'react';
import { GuideSummary } from '../../../ui/GuideSummary';
import {BulkReview,type BulkJob} from '../../internship/pages/BulkReview';
import {newAttempt,workflowError,accessLost} from '../../internship/workflow-api';
import {scopedRead} from './api';
type Item={placementId:string;schoolOrgId:string;enterpriseOrgId:string;cooperationId:string;state:string;version:number;effectiveAt:string;startDate:string;endDate:string};
/** Explicit school decisions only. Never batches cancellation or changes a student's consent. */
export function PlacementBatchActions({org,cooperationId,demandId,termId,schoolId,filter,search,locked,changed}:{org:string;cooperationId:string;demandId:string;termId:string;schoolId:string;filter:string;search:string;locked:boolean;changed:()=>void}) {
 const [items,setItems]=useState<Item[]>([]),[ids,setIds]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[action,setAction]=useState('approve'),[ref,setRef]=useState(''),[jobs,setJobs]=useState<BulkJob[]|null>(null),[closed,setClosed]=useState(false);
 const life=useRef(new AbortController());
 useEffect(()=>{const c=new AbortController();life.current=c;const expired=()=>{c.abort();setItems([]);setIds([]);setClosed(true);};window.addEventListener('session-expired',expired);return()=>{c.abort();window.removeEventListener('session-expired',expired);};},[]);
 async function load(){if(busy||locked)return;setBusy(true);setError('');setItems([]);setIds([]);
  try{const all:Item[]=[];for(let page=0,total=1;page<total;page++){
   const q=new URLSearchParams({cooperationId,demandId,termId,schoolOrgId:schoolId,page:String(page),size:'100',...(filter?{state:filter}:{}),...(search?{q:search}:{})});
   const result=await scopedRead<{content:Item[];page:number;totalPages:number;totalElements:number}>(org,'/school/placements?'+q,life.current.signal);
   if(life.current.signal.aborted)return;
   if(result.page!==page||!Array.isArray(result.content)||!Number.isInteger(result.totalPages)||result.totalPages<0||result.totalPages>50||result.content.some(i=>i.schoolOrgId!==schoolId||i.cooperationId!==cooperationId))throw new Error('Danh sách vượt phạm vi hoặc quá 5.000 hồ sơ. Hãy thu hẹp bộ lọc.');
   all.push(...result.content);total=result.totalPages;
  }if(new Set(all.map(i=>i.placementId)).size!==all.length)throw new Error('Danh sách thay đổi trong khi tải. Hãy tải lại.');setItems(all);
  }catch(e){if(!life.current.signal.aborted){if(accessLost(e)){setClosed(true);setItems([]);}else setError(e instanceof Error?e.message:workflowError(e));}}finally{if(!life.current.signal.aborted)setBusy(false);}}
 function preview(){setJobs(items.filter(i=>ids.includes(i.placementId)).map(i=>({id:i.placementId,label:'Tiếp nhận #'+i.placementId.slice(-8).toUpperCase(),prepare:async()=>{
   const eligible=action==='approve'?i.state==='PENDING_APPROVAL':i.state==='APPROVED'&&Date.parse(i.effectiveAt)<=Date.now();
   return eligible?{note:(action==='approve'?'Phê duyệt':'Kích hoạt')+' · '+i.startDate+' – '+i.endDate,attempt:newAttempt('/placements/'+i.placementId+'/'+action,'POST',{expectedVersion:i.version,decisionRef:ref.trim(),reasonCode:action==='approve'?'SCHOOL_APPROVED':'START_REQUESTED'})}:{note:'Bỏ qua: trạng thái hoặc thời điểm chưa cho phép'};
  },validate:v=>!!v&&typeof v==='object'&&'placementId'in v&&v.placementId===i.placementId})));}
 if(closed)return <p role="alert">Quyền tiếp nhận đã thay đổi. Hãy xác nhận lại phạm vi.</p>;
 return <details className="case-directory-actions guide-toggle"><summary><GuideSummary icon="check-circle" title="Phê duyệt / kích hoạt nhiều hồ sơ tiếp nhận" hint="Áp dụng bộ lọc hiện tại, xem trước rồi mới xác nhận" /></summary><div className="stack"><p>Áp dụng bộ lọc hiện tại. Chỉ xử lý sau khi bạn chọn hồ sơ, xem trước và xác nhận.</p><button type="button" className="secondary" disabled={busy||locked} onClick={()=>void load()}>{busy?'Đang tải danh sách…':'Tải toàn bộ kết quả tiếp nhận để chọn'}</button>{error&&<p role="alert">{error}</p>}
 {!!items.length&&<><div className="button-row"><button type="button" className="secondary" onClick={()=>setIds(items.filter(i=>action==='approve'?i.state==='PENDING_APPROVAL':i.state==='APPROVED'&&Date.parse(i.effectiveAt)<=Date.now()).map(i=>i.placementId))}>Chọn tất cả hồ sơ đúng trạng thái</button><button type="button" className="secondary" onClick={()=>setIds([])}>Bỏ chọn</button><strong>Đã chọn {ids.length}/{items.length}</strong></div>
 <label>Thao tác tiếp nhận hàng loạt<select aria-label="Thao tác tiếp nhận hàng loạt" value={action} onChange={e=>{setAction(e.target.value);setIds([]);}}><option value="approve">Phê duyệt tiếp nhận</option><option value="activate">Kích hoạt thực tập</option></select></label>
 <div className="case-directory-scroll">{items.map(i=><label key={i.placementId}><input type="checkbox" checked={ids.includes(i.placementId)} onChange={e=>setIds(old=>e.target.checked?[...old,i.placementId]:old.filter(id=>id!==i.placementId))}/>Hồ sơ #{i.placementId.slice(-8).toUpperCase()} · {i.startDate} – {i.endDate} · {i.state==='PENDING_APPROVAL'?'Chờ phê duyệt':i.state==='APPROVED'?'Đã duyệt':i.state==='ACTIVE'?'Đang thực tập':'Đã kết thúc'}</label>)}</div>
 <label>Căn cứ quyết định tiếp nhận hàng loạt<input value={ref} maxLength={120} onChange={e=>setRef(e.target.value)}/></label><button type="button" disabled={locked||!ids.length||!ref.trim()} onClick={preview}>Xem trước {ids.length} hồ sơ tiếp nhận</button></>}
 {jobs&&<BulkReview title={action==='approve'?'Phê duyệt nhiều hồ sơ tiếp nhận':'Kích hoạt nhiều hồ sơ thực tập'} jobs={jobs} organizationId={org} denied={()=>{setJobs(null);setItems([]);setIds([]);setClosed(true);}} close={()=>{setJobs(null);setItems([]);setIds([]);changed();}}/>}
 </div></details>;
}
