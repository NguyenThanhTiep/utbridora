import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../../api';
import { canLeaveDemand } from '../../cooperation/navigation';
import { caseStateLabel, formatEntityShort } from '../displayLabels';
import type { OperationsScope, HiringInterest } from '../operations-types';
import type { Evaluation } from '../evaluation';
import { scoresValid, toDraft } from '../evaluation';
import { validVersion, type WeeklyReport } from '../workflow';
import { newAttempt, workflowError, workflowPages, workflowRead } from '../workflow-api';
import { BulkReview, type BulkJob } from './BulkReview';
import { DateInput } from '../../../ui/DateInput';
import { formatDateDMY } from '../../../ui/dateFormat';
import './case-directory.css';

export type DirectoryCase={caseId:string;schoolOrgId:string;termId:string;enterpriseOrgId:string;displayName:string|null;studentCode:string|null;enterpriseName:string;state:string;version:number;startDate:string;endDate:string};
export type CloseReadiness={caseId:string;version:number;active:boolean;endDateReached:boolean;allTasksCompleted:boolean;allReportsReviewed:boolean;evaluationPublished:boolean;ready:boolean;endDate:string;requiredReportWeeks?:number;reviewedReportWeeks?:number};
export const directoryLabel=(r:DirectoryCase)=>r.displayName||r.studentCode||'Hồ sơ '+formatEntityShort(r.caseId);
const normalize=(v:string)=>v.normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').toLowerCase();
export function reportProgressText(r:CloseReadiness) {
  const {requiredReportWeeks:required,reviewedReportWeeks:reviewed}=r;
  if(typeof required==='number'&&typeof reviewed==='number'&&Number.isSafeInteger(required)&&Number.isSafeInteger(reviewed)&&required>=0&&reviewed>=0&&reviewed<=required)
    return `Báo cáo toàn đợt: ${reviewed}/${required} tuần đã nhận xét`;
  return r.allReportsReviewed?'Báo cáo toàn đợt: đã nhận xét đủ các tuần':'Báo cáo toàn đợt: chưa đủ tuần đã nhận xét';
}
export const readinessText=(r:CloseReadiness)=>[
  !r.active?'Chưa ở trạng thái thực tập có hiệu lực':null,!r.endDateReached?'Đợt thực tập chưa kết thúc (ngày kết thúc: '+formatDateDMY(r.endDate)+')':null,
  !r.allTasksCompleted?'Còn nhiệm vụ chưa hoàn thành':null,!r.allReportsReviewed?reportProgressText(r):null,
  !r.evaluationPublished?'Đánh giá hiện hành chưa công bố':null].filter(Boolean).join(' · ')||'Đủ điều kiện hoàn thành bình thường';

/** Shared directory: selection belongs to the current user, authority, filters and loaded result set. */
export function CaseDirectory({scope,denied,onOpen}:{scope:OperationsScope;denied:()=>void;onOpen?:(row:DirectoryCase)=>void}) {
  const [rows,setRows]=useState<DirectoryCase[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  const [query,setQuery]=useState(''),[state,setState]=useState(''),[page,setPage]=useState(0),[selected,setSelected]=useState<string[]>([]),[closed,setClosed]=useState(false);
  const [total,setTotal]=useState(0);
  const [loadedScope,setLoadedScope]=useState('');
  const scopeKey=[scope.userId,scope.schoolId,scope.termId,scope.contextId,scope.mode,scope.permissions.join(',')].join(':');
  useEffect(()=>{const expired=()=>{setRows([]);setSelected([]);setClosed(true);};window.addEventListener('session-expired',expired);return()=>window.removeEventListener('session-expired',expired);},[]);
  useEffect(()=>{
    const c=new AbortController();setRows([]);setSelected([]);setLoading(true);setError('');setPage(0);
    void(async()=>{try {
      const all:DirectoryCase[]=[];let count=0;
      for(let p=0;p<100;p++) {
        const result=await workflowRead<{content:DirectoryCase[];page:number;totalPages:number;totalElements:number}>('/t3/case-directory?mode='+scope.mode+'&termId='+scope.termId+'&size=50&page='+p,scope.contextId,c.signal);
        if(c.signal.aborted)return;
        if(result.page!==p||!Array.isArray(result.content)||!Number.isInteger(result.totalPages)||result.totalPages<0||!Number.isSafeInteger(result.totalElements)||result.totalElements<0
          ||result.content.some(r=>r.schoolOrgId!==scope.schoolId||r.termId!==scope.termId||scope.enterpriseId&&r.enterpriseOrgId!==scope.enterpriseId||!validVersion(r.version)))throw new Error('Invalid directory scope');
        all.push(...result.content);count=result.totalElements;
        if(p+1>=result.totalPages)break;
      }
      if(new Set(all.map(r=>r.caseId)).size!==all.length)throw new Error('Directory changed while loading');
      if(!c.signal.aborted){setRows(all);setTotal(count);setLoadedScope(scopeKey);}
    }catch(e){if(!c.signal.aborted){setRows([]);if(e instanceof ApiError&&[401,403,404].includes(e.status)){setClosed(true);denied();}else setError(workflowError(e));}}
    finally{if(!c.signal.aborted)setLoading(false);}})();return()=>c.abort();
  },[scopeKey,revision]);
  const filtered=useMemo(()=>(loadedScope===scopeKey?rows:[]).filter(r=>(!state||r.state===state)&&normalize([r.displayName,r.studentCode,r.enterpriseName,r.caseId].join(' ')).includes(normalize(query))),[rows,state,query,loadedScope,scopeKey]);
  const pages=Math.max(1,Math.ceil(filtered.length/25)),shown=filtered.slice(page*25,page*25+25);
  const changeFilter=(apply:()=>void)=>{apply();setSelected([]);setPage(0);};
  const reload=()=>{setSelected([]);setRevision(n=>n+1);};
  const open=(r:DirectoryCase)=>{if(canLeaveDemand())onOpen?.(r);};
  if(closed)return <p className="panel" role="alert">Quyền truy cập đã thay đổi. Hãy xác nhận lại phạm vi.</p>;
  return <section className="panel stack case-directory" aria-label="Danh sách hồ sơ thực tập">
    <header className="case-directory-heading"><div><h2>Hồ sơ thực tập</h2><p>Chọn hồ sơ để theo dõi hoặc xử lý nhiều hồ sơ cùng lúc.</p></div><button type="button" className="secondary" disabled={loading} onClick={reload}>Tải lại danh sách hồ sơ</button></header>
    <div className="case-directory-toolbar"><label>Tìm sinh viên, MSSV hoặc doanh nghiệp<input value={query} onChange={e=>changeFilter(()=>setQuery(e.target.value))} placeholder="Tìm trong danh sách đã tải…"/></label>
      <label>Trạng thái hồ sơ<select value={state} onChange={e=>changeFilter(()=>setState(e.target.value))}><option value="">Tất cả trạng thái</option>{['WAITING_START','IN_PROGRESS','COMPLETED','TERMINATED','CANCELLED'].map(s=><option key={s} value={s}>{caseStateLabel(s)}</option>)}</select></label></div>
    {loading&&<p role="status">Đang tải hồ sơ trong phạm vi được giao…</p>}{error&&<p role="alert">{error}</p>}
    {!loading&&!error&&<><p>{filtered.length} kết quả · đã tải {rows.length}/{total} hồ sơ. Họ tên và MSSV chỉ hiện trong phạm vi được phép.</p>
      {total>rows.length&&<p role="alert">Danh sách vượt 5.000 hồ sơ. Tìm kiếm và chọn tất cả chỉ áp dụng cho {rows.length} hồ sơ đã tải; hãy chọn kỳ hoặc phân công hẹp hơn.</p>}
      {!!filtered.length&&<><div className="case-directory-selection"><strong>Đã chọn {selected.length} hồ sơ</strong><button type="button" className="secondary" onClick={()=>setSelected(old=>[...new Set([...old,...shown.map(r=>r.caseId)])])}>Chọn trang này ({shown.length})</button>
        <button type="button" className="secondary" onClick={()=>setSelected(filtered.map(r=>r.caseId))}>Chọn tất cả {filtered.length} kết quả</button><button type="button" className="secondary" onClick={()=>setSelected([])}>Bỏ chọn</button></div>
        {!!selected.length&&<DirectoryActions key={selected.join(',')} scope={scope} rows={filtered.filter(r=>selected.includes(r.caseId))} done={reload} denied={()=>{setRows([]);setSelected([]);setClosed(true);denied();}}/>}
        <div className="case-directory-scroll" role="region" aria-label="Bảng hồ sơ thực tập" tabIndex={0}><table><thead><tr><th>Chọn</th><th>Sinh viên</th><th>Doanh nghiệp / thời gian</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{shown.map(r=><tr key={r.caseId}>
          <td><input type="checkbox" aria-label={'Chọn '+directoryLabel(r)} checked={selected.includes(r.caseId)} onChange={e=>setSelected(old=>e.target.checked?[...old,r.caseId]:old.filter(id=>id!==r.caseId))}/></td>
          <th scope="row">{directoryLabel(r)}{r.displayName&&r.studentCode&&<small>MSSV: {r.studentCode}</small>}{(r.displayName||r.studentCode)&&<small>Hồ sơ {formatEntityShort(r.caseId)}</small>}</th>
          <td>{r.enterpriseName}<small>{formatDateDMY(r.startDate)} – {formatDateDMY(r.endDate)}</small></td><td><span className="case-directory-state" data-state={r.state}>{caseStateLabel(r.state)}</span></td><td>{onOpen?<button type="button" className="secondary" onClick={()=>open(r)}>Mở hồ sơ</button>:<a className="button secondary" href={'/workspace/cases/'+r.caseId} onClick={e=>{if(!canLeaveDemand())e.preventDefault();}}>Mở hồ sơ</a>}</td>
        </tr>)}</tbody></table></div><div className="case-directory-pages"><button type="button" className="secondary" disabled={!page} onClick={()=>setPage(n=>n-1)}>Trang trước</button><span>Trang {page+1}/{pages}</span><button type="button" className="secondary" disabled={page+1>=pages} onClick={()=>setPage(n=>n+1)}>Trang sau</button></div></>}
      {!filtered.length&&<p className="case-directory-empty">{rows.length?'Không có hồ sơ phù hợp bộ lọc.':'Chưa có hồ sơ thực tập trong phạm vi này. Hồ sơ mới sẽ xuất hiện sau khi được bàn giao.'}</p>}
    </>}
  </section>;
}

function DirectoryActions({scope,rows,done,denied}:{scope:OperationsScope;rows:DirectoryCase[];done:()=>void;denied:()=>void}) {
  const [action,setAction]=useState(''),[ref,setRef]=useState(''),[reason,setReason]=useState('NORMAL_COMPLETION'),[note,setNote]=useState(''),[week,setWeek]=useState(''),[jobs,setJobs]=useState<BulkJob[]|null>(null);
  const actions=[
    ...(scope.mode==='school'&&scope.permissions.includes('t3:cases:close')?[['close','Kiểm tra điều kiện và hoàn thành bình thường']]:[]),
    ...(scope.mode==='hr'&&scope.permissions.includes('t3:hiring_interest:manage')?[['interest','Ghi nhận quan tâm tuyển dụng']]:[]),
    ...(scope.mode==='mentor'?[['submit','Nộp các đánh giá đã lưu nháp'],['review','Nhận xét báo cáo cùng tuần']]:[]),
  ];
  if(!actions.length)return <p>Mở từng hồ sơ để xem các thao tác theo quyền hiện hành.</p>;
  function preview() {
    const prepared=rows.map(r=>({id:r.caseId,label:directoryLabel(r)+' · '+formatEntityShort(r.caseId),validate:(v:unknown)=>!!v&&typeof v==='object'&&'caseId'in v&&v.caseId===r.caseId,
      prepare:async(signal:AbortSignal)=>{
        const read=<T,>(path:string)=>workflowRead<T>(path,scope.contextId,signal);
        if(['COMPLETED','TERMINATED','CANCELLED'].includes(r.state))return {note:'Bỏ qua: hồ sơ đã kết thúc'};
        if(action==='close') {
          const g=await read<CloseReadiness>('/t3/cases/'+r.caseId+'/close/readiness');
          if(g.caseId!==r.caseId)throw new Error('Mismatched case');
          return {note:readinessText(g),...(g.ready?{attempt:newAttempt('/t3/cases/'+r.caseId+'/close','POST',{expectedVersion:g.version,decision:'NORMAL_COMPLETION',decisionRef:ref.trim(),reasonCode:reason})}:{})};
        }
        if(action==='interest') {
          const h=await read<HiringInterest>('/t3/cases/'+r.caseId+'/hiring-interest');if(h.caseId!==r.caseId)throw new Error('Mismatched case');
          return {note:'Ghi nhận quan tâm tuyển dụng · '+(note.trim()||'Không có ghi chú'),attempt:newAttempt('/t3/cases/'+r.caseId+'/hiring-interest','PUT',{expectedVersion:h.version,expectedCaseVersion:r.version,interested:true,note:note.trim()||null})};
        }
        if(action==='submit') {
          const e=await read<Evaluation|undefined>('/t3/evaluations?caseId='+r.caseId);
          if(!e)return {note:'Bỏ qua: chưa có đánh giá'};if(e.caseId!==r.caseId)throw new Error('Mismatched evaluation');
          if(e.state!=='DRAFT'||!scoresValid(e.template,toDraft(e)))return {note:'Bỏ qua: cần bản nháp đã lưu đủ điểm từng tiêu chí'};
          return {note:'Nộp đánh giá đã lưu · '+e.total100.toFixed(2)+'/100 · phiên bản '+e.version,attempt:newAttempt('/t3/evaluations/'+e.evaluationId+'/submit','POST',{expectedVersion:e.version})};
        }
        const list=await workflowPages<WeeklyReport>('/t3/reports?caseId='+r.caseId,scope.contextId,signal);
        if(list.some(v=>v.caseId!==r.caseId))throw new Error('Mismatched report');
        const report=list.find(v=>v.weekStart===week);
        if(!report||report.state!=='SUBMITTED')return {note:'Bỏ qua: không có báo cáo đã nộp cho tuần '+week};
        const latest=await read<WeeklyReport>('/t3/reports/'+report.reportId);
        if(latest.caseId!==r.caseId||latest.state!=='SUBMITTED')return {note:'Bỏ qua: báo cáo đã thay đổi'};
        return {note:'Tuần '+week+' · '+latest.completedWork+' · Khó khăn: '+latest.difficulties+' · Kế hoạch: '+latest.nextPlan+' · Nhận xét sẽ ghi: '+note.trim(),attempt:newAttempt('/t3/reports/'+latest.reportId+'/reviews','POST',{expectedVersion:latest.version,comment:note.trim()})};
      }}));setJobs(prepared);
  }
  const valid=!!action&&(action!=='close'||ref.trim().length>0&&ref.trim().length<=120&&/^[A-Z0-9_]{3,64}$/.test(reason))&&(action!=='review'||!!week&&!!note.trim()&&note.length<=2000);
  return <div className="case-directory-actions"><h3>Xử lý {rows.length} hồ sơ đã chọn</h3><label>Thao tác<select aria-label="Thao tác" value={action} onChange={e=>setAction(e.target.value)}><option value="">Chọn thao tác…</option>{actions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    {action==='close'&&<><label>Căn cứ quyết định<input maxLength={120} value={ref} onChange={e=>setRef(e.target.value)}/></label><label>Mã lý do<input maxLength={64} value={reason} onChange={e=>setReason(e.target.value)}/></label><p>Chỉ hoàn thành hồ sơ đủ mọi điều kiện. Hồ sơ chưa đủ sẽ được bỏ qua. Kết thúc sớm cần xem xét riêng từng hồ sơ.</p></>}
    {['review','interest'].includes(action)&&<label>{action==='review'?'Nhận xét chung (chỉ dùng nếu phù hợp từng báo cáo)':'Ghi chú quan tâm tuyển dụng'}<textarea value={note} maxLength={2000} onChange={e=>setNote(e.target.value)}/></label>}
    {action==='review'&&<label>Tuần báo cáo (Thứ Hai)<DateInput type="date" value={week} onChange={e=>setWeek(e.target.value)}/></label>}
    {action==='submit'&&<p>Chỉ nộp điểm đã được Mentor nhập và lưu trước đó. Bản đang sửa chưa lưu không được đưa vào hàng đợi.</p>}
    <button type="button" disabled={!valid} onClick={preview}>Xem trước xử lý nhiều hồ sơ</button>
    {jobs&&<BulkReview title={actions.find(a=>a[0]===action)?.[1]||'Xử lý hồ sơ'} jobs={jobs} contextId={scope.contextId} denied={denied} close={()=>{setJobs(null);done();}}/>}
  </div>;
}
