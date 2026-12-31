import {weeklyDraftPath,weeklyDraftError} from '../aiWeeklyDraft';
import {AiDraftPreview, AiDraftFeedback, useAiPreview} from '../AiDraftPreview';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../api';
import {Icon} from '../../../components';
import { DateInput } from '../../../ui/DateInput';
import { formatDateDMY, formatDateTimeDMY } from '../../../ui/dateFormat';
import { FileDropzone } from '../../../ui/FileDropzone';
import { canLeaveDemand } from '../../cooperation/navigation';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { DetailDialog } from '../../workspace-ui/DetailDialog';
import { WeeklyReportShare } from '../../collaboration/WeeklyReportShare';
import { accessLost, executeAttempt, newAttempt, workflowError, workflowPages, workflowRead } from '../workflow-api';
import { newIdempotencyKey } from '../../student/api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { mondayDate, textWithin, validVersion, type WeeklyReport, type ReportReview, type ReportFile } from '../workflow';
import { ReportEvidence } from './ReportEvidence';
import './student-weekly-reports.css';

const status=(s:string)=>({DRAFT:'Bản nháp',SUBMITTED:'Đã nộp',REVIEWED:'Đã nhận xét'}[s]||s);
type Boundary={dirty:boolean;busy:boolean};
const clean:Boundary={dirty:false,busy:false};
const validText=(work:string,issue:string,plan:string)=>textWithin(work,1,10000)&&textWithin(issue,0,5000)&&textWithin(plan,1,5000);
type Props={caseId:string;initialWeek?:string;contextId?:string;denied:()=>void;reviewerLabel:(id:string)=>string;onSharingChange:(busy:boolean)=>void;scopeBlocked:boolean};

type WeeklyDraftResponse = { caseId: string; suggestedWeekStart: string; taskCount: number; completedWork: string; difficulties: string; nextPlan: string; mode: string; notice?: string; dataComplete?: boolean; eventCount?: number; dueAt?:string };
const draftText=(value:unknown)=>typeof value==='string'?value:'';
const draftFields=(d:WeeklyDraftResponse)=>({work:draftText(d.completedWork),issue:draftText(d.difficulties),plan:draftText(d.nextPlan)});
const draftLabels={work:'Việc đã làm',issue:'Khó khăn',plan:'Kế hoạch tiếp theo'};
const draftValid=(field:string,value:string)=>textWithin(value,1,field==='work'?10000:5000);
const VN='Asia/Ho_Chi_Minh';
function weekLabel(week:string){if(!mondayDate(week))return 'Chọn thứ Hai bắt đầu tuần';const end=new Date(week+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+6);return formatDateDMY(week)+' – '+formatDateDMY(end.toISOString().slice(0,10));}
function draftNote(d?:WeeklyDraftResponse){if(!d)return null;const metadata=d.notice?.match(/Có (\d+) tệp minh chứng/);return <><p><strong>Tuần báo cáo: {weekLabel(d.suggestedWeekStart)}</strong></p>{d.dueAt&&<p>Hạn nộp: <time dateTime={d.dueAt} title={formatDateTimeDMY(d.dueAt,VN)}>{formatDateTimeDMY(d.dueAt,VN)}</time> (giờ Việt Nam)</p>}{d.eventCount===0&&<p>{d.notice?.split('. ')[0]}.</p>}<p>{metadata?`Có ${metadata[1]} tệp với metadata hợp lệ; hệ thống chưa đọc nội dung.`:'Chưa có tệp minh chứng hợp lệ được ghi nhận.'}</p>{d.dataComplete===false&&<p className="ai-data-warning">Dữ liệu chưa đầy đủ. Hãy đối chiếu hoạt động của bạn trước khi lưu.</p>}<details><summary>Lưu ý về dữ liệu</summary><p>{d.eventCount===0?d.notice?.split('. ').slice(1).join('. '):d.notice}</p></details></>;}
function checkDraft(d:WeeklyDraftResponse,caseId:string,week:string){if(d.caseId!==caseId||d.suggestedWeekStart!==week)throw new Error('Gợi ý không thuộc hồ sơ/tuần đang chọn. Hãy tạo lại.');return d;}

export function StudentWeeklyReports({caseId,initialWeek,contextId,denied,reviewerLabel,onSharingChange,scopeBlocked}:Props) {
  const [items,setItems]=useState<WeeklyReport[]>([]),[selected,setSelected]=useState(''),[creating,setCreating]=useState(false);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  const [week,setWeek]=useState(initialWeek||''),[work,setWork]=useState(''),[issue,setIssue]=useState(''),[plan,setPlan]=useState('');
  const [createUpload,setCreateUpload]=useState<File|null>(null),[createUploadReset,setCreateUploadReset]=useState(0),[uploadingCreate,setUploadingCreate]=useState(false);
  const [editor,setEditor]=useState(clean),[filter,setFilter]=useState('');
  const command=useWorkflowCommand(contextId,denied);
  const duplicateWeek=!!(week&&mondayDate(week)&&items.some(r=>r.weekStart===week));
  const busy=scopeBlocked||command.busy||command.pending||editor.busy||uploadingCreate;
  const createUploadValid=!createUpload||(createUpload.size>0&&createUpload.size<=10*1024*1024&&['application/pdf','image/png','image/jpeg'].includes(createUpload.type));
  const ai=useAiPreview<WeeklyDraftResponse>([caseId,contextId,week,scopeBlocked,creating,selected,refresh],denied,weeklyDraftError);
  const dirty=creating?!!(week||work||issue||plan||createUpload):editor.dirty;
  useEffect(()=>{
    const c=new AbortController();setLoading(true);setError('');
    void workflowPages<WeeklyReport>('/t3/reports?caseId='+caseId,contextId,c.signal).then(rows=>{
      if(c.signal.aborted)return;if(rows.some(r=>r.caseId!==caseId)){denied();return;}
      // The selected week opens in a dialog, so only an explicit deep link opens it on load.
      setItems(rows);if(initialWeek){const exact=rows.find(r=>r.weekStart===initialWeek);setSelected(exact?.reportId||'');setCreating(!exact);setWeek(initialWeek);}else setSelected(old=>rows.some(r=>r.reportId===old)?old:'');
    }).catch(e=>{if(!c.signal.aborted){setItems([]);if(accessLost(e))denied();else setError(workflowError(e));}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return()=>c.abort();
  },[caseId,contextId,refresh,initialWeek]);
  useEffect(()=>{
    const leave=(e:Event)=>{if(busy || dirty&&!window.confirm('Báo cáo có thay đổi chưa lưu. Bỏ các thay đổi này?'))e.preventDefault();};
    const unload=(e:BeforeUnloadEvent)=>{if(busy||dirty){e.preventDefault();e.returnValue='';}};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[busy,dirty]);
  useEffect(()=>{onSharingChange(command.busy||command.pending||editor.busy);return()=>onSharingChange(false);},[command.busy,command.pending,editor.busy,onSharingChange]);
  function clearCreate(){setWeek('');setWork('');setIssue('');setPlan('');setCreateUpload(null);setCreateUploadReset(n=>n+1);ai.cancel();}
  function newReport(){if(!busy&&canLeaveDemand()){clearCreate();setCreating(true);}}
  async function loadWeeklyAutoDraft() {
    if (busy || !mondayDate(week)) return;
    await ai.generate({work,issue,plan},async signal=>checkDraft(await api<WeeklyDraftResponse>(weeklyDraftPath(caseId,week),{signal}),caseId,week),draftFields);
  }
  const rows=items.filter(r=>!filter||r.state===filter);
  return <div className="swr-workspace">
    <div className="swr-toolbar"><div><strong>Báo cáo tuần</strong><span>Chọn tuần để viết, nộp và xem nhận xét.</span></div><button type="button" disabled={busy||loading} onClick={newReport}>+ Tạo báo cáo tuần</button></div>
    <div className="swr-layout">
      <aside className="swr-sidebar" aria-label="Danh sách tuần báo cáo"><header><strong>Danh sách tuần ({items.length})</strong><button type="button" className="secondary" disabled={busy||loading} onClick={()=>setRefresh(n=>n+1)}>Tải lại</button></header>
        <label className="swr-filter">Trạng thái tuần<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tất cả trạng thái</option>{['DRAFT','SUBMITTED','REVIEWED'].map(s=><option key={s} value={s}>{status(s)}</option>)}</select></label>
        {loading&&<p role="status">Đang tải báo cáo…</p>}{error&&<p role="alert">{error}</p>}
        <div className="swr-week-list" tabIndex={0} aria-label="Các tuần báo cáo">
          {rows.map(r=><button type="button" className="secondary student-report-card swr-week" data-active={!creating&&selected===r.reportId?'true':'false'} key={r.reportId} disabled={busy}
            onClick={()=>{if(canLeaveDemand()){setCreating(false);setSelected(r.reportId);clearCreate();}}}>
            <strong>Tuần {formatDateDMY(r.weekStart)}</strong><span className="swr-week-range" aria-hidden="true">{weekLabel(r.weekStart)}</span><span className="swr-badge" data-state={r.state}>{status(r.state)}</span><small>Bản {r.revisionNo}{r.lateFlag?' · Nộp trễ':''}</small>
            <span className="swr-week-cta" aria-hidden="true">{r.state==='DRAFT'?'Viết tiếp':'Xem báo cáo'}<Icon name="chevron-right" size={15}/></span>
          </button>)}
          {!loading&&!error&&!rows.length&&<p className="swr-empty">{items.length?'Không có tuần thuộc trạng thái này.':'Chưa có báo cáo. Bấm "Tạo báo cáo tuần" để viết bản nháp đầu tiên.'}</p>}
        </div>
      </aside>
      <DetailDialog className="swr-detail-dialog" label={creating?'Báo cáo tuần mới':'Chi tiết báo cáo tuần'} open={!error&&(creating||!!selected)} locked={busy}
        onClose={()=>{if(dirty&&!window.confirm('Báo cáo có thay đổi chưa lưu. Bỏ các thay đổi này?'))return;clearCreate();setCreating(false);setSelected('');}}>
      <div className="swr-main" role="region" aria-label="Không gian viết báo cáo">
        {creating&&!loading&&!error?<form className="swr-create" onSubmit={e=>{
          e.preventDefault();if(busy||!mondayDate(week)||!validText(work,issue,plan)||!createUploadValid)return;
          const fileToUpload=createUpload;
          command.run<WeeklyReport>('/t3/reports',{caseId,weekStart:week,completedWork:work.trim(),difficulties:issue.trim(),nextPlan:plan.trim(),evidenceFileIds:[]},value=>{
            if(value.caseId!==caseId){denied();return;}
            if(!fileToUpload){clearCreate();setCreating(false);setSelected(value.reportId);setRefresh(n=>n+1);return;}
            setUploadingCreate(true);
            void(async()=>{
              const c=new AbortController();
              try{
                const body=new FormData();
                body.set('file',fileToUpload);body.set('resourceType','WEEKLY_REPORT');body.set('resourceId',value.reportId);body.set('purpose','WEEKLY_REPORT');
                const uploaded=await executeAttempt<ReportFile>({path:'/files',method:'POST',body,key:newIdempotencyKey()},contextId,c.signal);
                if(uploaded.resource.resourceId!==value.reportId||uploaded.resource.resourceType!=='WEEKLY_REPORT'||uploaded.purpose!=='WEEKLY_REPORT'){denied();return;}
                await executeAttempt(newAttempt('/t3/reports/'+value.reportId,'PATCH',{expectedVersion:value.version,completedWork:value.completedWork,difficulties:value.difficulties,nextPlan:value.nextPlan,evidenceFileIds:[uploaded.fileId]}),contextId,c.signal);
              }catch(err){
                if(accessLost(err)){denied();return;}
                command.setMessage('Đã tạo bản nháp nhưng chưa gắn được tệp minh chứng ('+workflowError(err)+'). Bạn có thể tải lại ở tab Minh chứng.');
              }finally{
                setUploadingCreate(false);clearCreate();setCreating(false);setSelected(value.reportId);setRefresh(n=>n+1);
              }
            })();
          });
        }}><header className="swr-report-head"><div><span className="swr-eyebrow">BÁO CÁO TUẦN MỚI</span><h3>Viết bản nháp</h3><p>Chọn tuần trước khi tổng hợp. Bạn có thể đính kèm tệp minh chứng ngay hoặc bổ sung sau khi lưu nháp.</p></div><div className="swr-head-actions"><button type="button" className="secondary" aria-label="Gợi ý báo cáo tuần" disabled={busy||ai.session.busy||!mondayDate(week)} onClick={()=>void loadWeeklyAutoDraft()}><Icon name="sparkles" size={16}/>{ai.session.busy?'Đang tổng hợp…':'Gợi ý báo cáo tuần'}</button>{selected&&<button type="button" className="secondary" disabled={busy} onClick={()=>{if(canLeaveDemand()){clearCreate();setCreating(false);}}}>Hủy tạo mới</button>}</div></header>
          <AiDraftFeedback message={ai.session.error}/>
          <fieldset disabled={busy}><legend className="swr-visually-hidden">Tạo báo cáo tuần mới</legend>
            <div className="swr-week-strip">
              <label className="swr-week-input">Thứ Hai bắt đầu tuần<DateInput type="date" aria-label="Thứ Hai bắt đầu tuần" required value={week} onChange={e=>setWeek(e.target.value)}/></label>
              <p className="swr-ai-context">Tuần {weekLabel(week)}. Tổng hợp từ nhiệm vụ, bài nộp và nhận xét được ghi nhận trong tuần bạn chọn.</p>
              {week&&!mondayDate(week)&&<p role="alert" className="swr-week-alert">Chọn ngày thứ Hai. Tuần phải giao với thời gian thực tập.</p>}
              {duplicateWeek&&<p role="alert" className="swr-week-alert">Tuần {formatDateDMY(week)} đã có báo cáo tuần. Vui lòng chọn tuần khác hoặc mở báo cáo đã tạo trong danh sách để chỉnh sửa.</p>}
            </div>
            <StudentReportFields work={work} issue={issue} plan={plan} setWork={setWork} setIssue={setIssue} setPlan={setPlan}/>
            <div className="swr-create-evidence">
              <FileDropzone key={createUploadReset} label="Minh chứng đính kèm (tùy chọn)" hint="PDF, PNG hoặc JPEG · Tối đa 10 MiB · Tự động gắn khi tạo bản nháp" maxBytes={10*1024*1024} accept=".pdf,.png,.jpg,.jpeg" file={createUpload} disabled={busy} state={uploadingCreate?'uploading':'selected'} onChange={e=>setCreateUpload(e.target.files?.[0]||null)} onRemove={()=>setCreateUpload(null)}/>
              {createUpload&&!createUploadValid&&<p role="alert" className="swr-week-alert">Tệp phải đúng định dạng PDF/PNG/JPEG, không rỗng và không vượt quá 10 MiB.</p>}
            </div>
            <AiDraftPreview showGenerationError={false} draft={ai} values={{work,issue,plan}} labels={draftLabels} validField={draftValid} sourceLabel="Nguồn: AI UTBridora" emptyMessage="Chưa có hoạt động được ghi nhận trong tuần này." onGoToForm={()=>document.getElementById('swr-input-work')?.focus()} authorize={async()=>{const original=ai.session.preview?.result;if(!original)return false;const now=checkDraft(await api<WeeklyDraftResponse>(weeklyDraftPath(caseId,week)),caseId,week);if(JSON.stringify(draftFields(original))!==JSON.stringify(draftFields(now)))throw Error("Changed evidence");return true;}} apply={(field,value)=>{if(field==='work')setWork(value);else if(field==='issue')setIssue(value);else if(field==='plan')setPlan(value);}} regenerate={()=>void loadWeeklyAutoDraft()} note={draftNote(ai.session.preview?.result)}/>
            {command.failureStatus===409&&<div role="alert" className="swr-create-alert"><strong>Không thể tạo báo cáo tuần mới.</strong> Hồ sơ thực tập đã kết thúc/hoàn thành hoặc tuần bạn chọn đã có sẵn báo cáo tuần.</div>}
            <footer className="swr-action-bar"><span>{uploadingCreate?'Đang tải lên minh chứng…':dirty?'Có thay đổi chưa lưu':'Chưa lưu bản nháp'}</span><button disabled={!mondayDate(week)||duplicateWeek||!validText(work,issue,plan)||!createUploadValid}>{uploadingCreate?'Đang tải tệp…':'Tạo bản nháp báo cáo'}</button></footer>
          </fieldset>{command.failureStatus!==409&&<CommandFeedback command={command}/>}
        </form>:selected&&!error?<StudentReportEditor key={selected} reportId={selected} listedVersion={items.find(r=>r.reportId===selected)?.version} caseId={caseId} contextId={contextId} denied={denied} reviewerLabel={reviewerLabel} scopeBlocked={scopeBlocked||loading} boundary={setEditor} changed={()=>setRefresh(n=>n+1)}/>:null}
      </div>
      </DetailDialog>
    </div>
  </div>;
}

function StudentReportEditor({reportId,listedVersion,caseId,contextId,denied,reviewerLabel,scopeBlocked,boundary,changed}:Omit<Props,'onSharingChange'>&{reportId:string;listedVersion?:number;boundary:(b:Boundary)=>void;changed:()=>void}) {
  const [current,setCurrent]=useState<WeeklyReport|null>(null),[view,setView]=useState<WeeklyReport|null>(null),[revision,setRevision]=useState('');
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[tab,setTab]=useState('content');
  const [work,setWork]=useState(''),[issue,setIssue]=useState(''),[plan,setPlan]=useState(''),[dirty,setDirty]=useState(false);
  const [evidence,setEvidence]=useState<string[]>([]),[upload,setUpload]=useState<File|null>(null),[reset,setReset]=useState(0);
  const [review,setReview]=useState<ReportReview|null>(null),[reviewError,setReviewError]=useState(''),[sharing,setSharing]=useState(false);
  const [reasonOpen,setReasonOpen]=useState(false),[reason,setReason]=useState('UPDATE_PROGRESS');
  const heading=useRef<HTMLHeadingElement>(null),command=useWorkflowCommand(contextId,denied);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
  useEffect(()=>{
    const c=new AbortController();setLoading(true);setError('');setView(null);setReview(null);setReviewError('');
    void(async()=>{
      const latest=await workflowRead<WeeklyReport>('/t3/reports/'+reportId,contextId,c.signal);
      const selected=revision?await workflowRead<WeeklyReport>('/t3/reports/'+reportId+'?revisionNo='+revision,contextId,c.signal):latest;
      if(c.signal.aborted)return;
      if([latest,selected].some(r=>r.reportId!==reportId||r.caseId!==caseId)||revision&&selected.revisionNo!==Number(revision)){denied();return;}
      if(listedVersion!==undefined&&latest.version<listedVersion){setCurrent(null);setError('Chưa đồng bộ được phiên bản báo cáo hiện tại. Vui lòng tải lại.');return;}
      setCurrent(latest);setView(selected);
      if(!dirty){setWork(latest.completedWork);setIssue(latest.difficulties);setPlan(latest.nextPlan);setEvidence(latest.evidenceFileIds);}
      if(selected.state==='REVIEWED'){
        try{const r=await workflowRead<ReportReview>('/t3/reports/'+reportId+'/reviews?revisionNo='+selected.revisionNo,contextId,c.signal);
          if(c.signal.aborted)return;if(r.reportId!==reportId||r.revisionNo!==selected.revisionNo){denied();return;}setReview(r);
        }catch(e){if(!c.signal.aborted){if(accessLost(e))denied();else setReviewError(workflowError(e));}}
      }
    })().catch(e=>{if(!c.signal.aborted){setCurrent(null);if(accessLost(e))denied();else setError(workflowError(e));}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return()=>c.abort();
  },[reportId,listedVersion,caseId,contextId,revision,refresh]);
  const busy=command.busy||command.pending||sharing;
  useEffect(()=>{boundary({dirty:dirty||!!upload,busy});return()=>boundary(clean);},[dirty,upload,busy,boundary]);
  const sourceBlocked=scopeBlocked||loading||command.busy||command.pending||!current||!validVersion(current.version)||(listedVersion!==undefined&&current.version<listedVersion);
  const blocked=sourceBlocked||sharing;
  const isCurrent=!!view&&!!current&&!revision&&view.revisionNo===current.revisionNo;
  const editable=isCurrent&&view?.state==='DRAFT';
  const ai=useAiPreview<WeeklyDraftResponse>([caseId,reportId,contextId,view?.weekStart,view?.revisionNo,current?.version,revision,refresh,scopeBlocked,editable,loading],denied,weeklyDraftError);
  const uploadValid=!!upload&&upload.size>0&&upload.size<=10*1024*1024&&['application/pdf','image/png','image/jpeg'].includes(upload.type);
  function done(){setDirty(false);setUpload(null);setReasonOpen(false);setRevision('');setRefresh(n=>n+1);changed();}
  function save(){if(blocked||!editable||!current||!validText(work,issue,plan))return;command.run('/t3/reports/'+reportId,{expectedVersion:current.version,completedWork:work.trim(),difficulties:issue.trim(),nextPlan:plan.trim(),evidenceFileIds:evidence},done,'PATCH');}
  async function fillFromTasks() {
    if (blocked || !editable || !view) return;
    await ai.generate({work,issue,plan},async signal=>checkDraft(await api<WeeklyDraftResponse>(weeklyDraftPath(caseId,view.weekStart),{signal}),caseId,view.weekStart),draftFields);
  }
  const tabs=[['content','Nội dung'],['evidence','Minh chứng'],['review','Nhận xét Mentor'],['history','Lịch sử']];
  return <section className="swr-editor" aria-label="Chi tiết báo cáo">
    <header className="swr-report-head"><div><span className="swr-eyebrow">BÁO CÁO TUẦN</span><h3 ref={heading} tabIndex={-1}>Chi tiết báo cáo tuần {view&&formatDateDMY(view.weekStart)}</h3><p>{view&&<>Bản {view.revisionNo} · <span className="swr-badge" data-state={view.state}>{status(view.state)}</span></>}</p></div><div className="swr-head-actions">
      <button type="button" className="secondary" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Tải lại</button>
      {view&&isCurrent&&['SUBMITTED','REVIEWED'].includes(view.state)&&<button type="button" className="secondary" disabled={blocked} onClick={()=>setReasonOpen(true)}>Tạo bản sửa</button>}
    </div></header>
    {loading&&<p role="status">Đang tải phiên bản báo cáo…</p>}{error&&<p role="alert">{error}</p>}<CommandFeedback command={command}/>
    {view&&<>
      <div className="swr-meta"><span>Hạn nộp <strong>{formatDateTimeDMY(view.dueAt,VN)}</strong></span>{view.state!=='DRAFT'&&<span>{view.lateFlag?'Nộp trễ':'Đúng hạn'}</span>}{view.submittedAt&&<span>Đã nộp {formatDateTimeDMY(view.submittedAt,VN)}</span>}</div>
      {isCurrent&&!loading&&<div className="swr-share"><WeeklyReportShare reportId={reportId} caseId={caseId} weekStart={view.weekStart} contextId={contextId} disabled={sourceBlocked||dirty||!!upload} onBusyChange={setSharing} onAccessLost={denied}/></div>}
      {!isCurrent&&<div className="swr-historical">Đang xem bản lịch sử, chỉ đọc. <button type="button" className="secondary" disabled={busy} onClick={()=>{setRevision('');setTab('content');}}>Về bản hiện tại</button></div>}
      <div className="swr-tabs" role="tablist" aria-label="Chi tiết tuần báo cáo">{tabs.map(([id,label],i)=><button type="button" role="tab" id={'swr-tab-'+id} aria-controls={'swr-panel-'+id} aria-selected={tab===id} tabIndex={tab===id?0:-1} key={id} onClick={()=>setTab(id)} onKeyDown={e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?3:(i+(e.key==='ArrowRight'?1:3))%4;setTab(tabs[n][0]);document.getElementById('swr-tab-'+tabs[n][0])?.focus();
      }}>{label}{id==='evidence'&&<small>{editable?evidence.length:view.evidenceFileIds.length}</small>}</button>)}</div>
      <div className="swr-tab-content">
        <section role="tabpanel" id="swr-panel-content" aria-labelledby="swr-tab-content" hidden={tab!=='content'}>
          {editable?<form onSubmit={e=>{e.preventDefault();save();}}><fieldset disabled={blocked}><legend className="swr-visually-hidden">Sửa bản nháp hiện tại</legend>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <button type="button" className="secondary" aria-label="Gợi ý báo cáo tuần" disabled={blocked||ai.session.busy} onClick={()=>void fillFromTasks()}><Icon name="sparkles" size={16}/>{ai.session.busy?'Đang tổng hợp…':'Gợi ý báo cáo tuần'}</button><span>Tuần {view&&weekLabel(view.weekStart)}</span>
            </div>
            <AiDraftFeedback message={ai.session.error}/>
            <StudentReportFields work={work} issue={issue} plan={plan} setWork={v=>{setWork(v);setDirty(true);}} setIssue={v=>{setIssue(v);setDirty(true);}} setPlan={v=>{setPlan(v);setDirty(true);}}/>
            <AiDraftPreview showGenerationError={false} draft={ai} values={{work,issue,plan}} labels={draftLabels} validField={draftValid} sourceLabel="Nguồn: AI UTBridora" emptyMessage="Chưa có hoạt động được ghi nhận trong tuần này." onGoToForm={()=>document.getElementById('swr-input-work')?.focus()} authorize={async()=>{if(!current||!view)return false;const saved=await workflowRead<WeeklyReport>("/t3/reports/"+reportId,contextId,AbortSignal.timeout(20000));if(saved.caseId!==caseId||saved.version!==current.version||saved.revisionNo!==current.revisionNo||saved.state!=="DRAFT")throw Error("Changed report");const now=checkDraft(await api<WeeklyDraftResponse>(weeklyDraftPath(caseId,view.weekStart)),caseId,view.weekStart);if(JSON.stringify(draftFields(ai.session.preview!.result))!==JSON.stringify(draftFields(now)))throw Error("Changed evidence");return true;}} apply={(field,value)=>{if(field==='work')setWork(value);else if(field==='issue')setIssue(value);else if(field==='plan')setPlan(value);setDirty(true);}} regenerate={()=>void fillFromTasks()} note={draftNote(ai.session.preview?.result)}/>
          </fieldset></form>:<div className="swr-read-content">{[['Việc đã làm',view.completedWork],['Khó khăn',view.difficulties||'Chưa có nội dung được sinh viên ghi nhận.'],['Kế hoạch tiếp theo',view.nextPlan]].map(([label,text])=><section key={label}><h4>{label}</h4><p>{text}</p></section>)}</div>}
        </section>
        <section role="tabpanel" id="swr-panel-evidence" aria-labelledby="swr-tab-evidence" hidden={tab!=='evidence'}>
          <ReportEvidence compact reportId={reportId} contextId={contextId} fileIds={editable?evidence:view.evidenceFileIds} editable={!!editable} disabled={!!blocked} changed={ids=>{setEvidence(ids);setDirty(true);}} denied={denied}/>
          {editable&&<form className="swr-upload" onSubmit={e=>{e.preventDefault();if(blocked||!uploadValid||!upload||evidence.length>=20)return;
            command.upload<ReportFile>(reportId,upload,file=>{
              if(file.resource.resourceId!==reportId||file.resource.resourceType!=='WEEKLY_REPORT'||file.purpose!=='WEEKLY_REPORT'){denied();return;}
              setEvidence(old=>[...new Set([...old,file.fileId])]);setDirty(true);setUpload(null);setReset(n=>n+1);
            });
          }}><fieldset disabled={!!blocked||evidence.length>=20}><legend>Thêm minh chứng vào bản nháp</legend>
            <FileDropzone key={reset} label="Chọn tệp minh chứng" hint="PDF, PNG hoặc JPEG · Tối đa 10 MiB" maxBytes={10*1024*1024} accept=".pdf,.png,.jpg,.jpeg" file={upload} disabled={!!blocked||evidence.length>=20} state={command.busy?'processing':'selected'} onChange={e=>setUpload(e.target.files?.[0]||null)}/>
            <p>Tối đa 20 tệp. Tải lên, lưu nháp để gắn minh chứng, chờ kiểm tra an toàn trước khi nộp.</p>{upload&&!uploadValid&&<p role="alert">Tệp phải đúng định dạng, không rỗng và không vượt quá 10 MiB.</p>}
            <button disabled={!uploadValid}>Tải lên minh chứng</button>
          </fieldset></form>}
        </section>
        <section role="tabpanel" id="swr-panel-review" aria-labelledby="swr-tab-review" hidden={tab!=='review'}>
          {reviewError?<p role="alert">Không tải được nhận xét đã lưu. {reviewError}</p>:review?<section aria-label="Nhận xét báo cáo đã lưu" className="swr-review"><h4>Nhận xét của Mentor · Bản {review.revisionNo}</h4><small>{reviewerLabel(review.reviewerUserId)} · {formatDateTimeDMY(review.reviewedAt,VN)}</small><p>{review.comment}</p></section>:<div className="swr-empty">{view.state==='DRAFT'?'Lưu và nộp báo cáo để Mentor nhận xét.':'Báo cáo này chưa có nhận xét của Mentor.'}</div>}
        </section>
        <section role="tabpanel" id="swr-panel-history" aria-labelledby="swr-tab-history" hidden={tab!=='history'}><h4>Lịch sử báo cáo tuần</h4><p>Mỗi bản đã nộp được giữ nguyên. Chọn bản để xem nội dung và nhận xét tương ứng.</p>
          <label>Phiên bản báo cáo<select value={revision} disabled={busy} onChange={e=>{if(canLeaveDemand()){setDirty(false);setUpload(null);setRevision(e.target.value);setTab('content');}}}><option value="">Bản hiện tại</option>{Array.from({length:current?.revisionNo||0},(_,i)=>i+1).map(n=><option key={n} value={n}>Bản {n} (chỉ đọc)</option>)}</select></label>
        </section>
      </div>
      {editable&&<footer className="swr-action-bar"><span aria-live="polite">{dirty?'Có thay đổi chưa lưu':upload?'Tệp đã chọn chưa được tải lên':'Đã lưu bản nháp'}</span><button type="button" className="secondary" disabled={blocked||!dirty||!validText(work,issue,plan)} onClick={save}>Lưu bản nháp</button>
        <button type="button" disabled={blocked||dirty||!!upload} onClick={()=>{if(current)command.run('/t3/reports/'+reportId+'/submit',{expectedVersion:current.version},done);}}>Nộp báo cáo tuần</button></footer>}
    </>}
    {reasonOpen&&<WorkflowDetailDialog label="Tạo bản sửa báo cáo" compact blocked={busy} onClose={()=>setReasonOpen(false)}><header className="swr-report-head"><h3>Tạo bản sửa báo cáo</h3><button type="button" className="secondary" disabled={busy} onClick={()=>setReasonOpen(false)}>Đóng</button></header><p>Bản đã nộp vẫn được lưu trong lịch sử. Bạn sẽ viết tiếp ở bản nháp mới.</p>
      <form onSubmit={e=>{e.preventDefault();if(current&&!blocked&&/^[A-Z0-9_]{3,64}$/.test(reason))command.run('/t3/reports/'+reportId+'/revisions',{expectedVersion:current.version,reasonCode:reason},()=>{setTab('content');done();});}}>
        <fieldset disabled={!!blocked}><label>Lý do sửa báo cáo<select value={reason} onChange={e=>setReason(e.target.value)}><option value="UPDATE_PROGRESS">Bổ sung tiến độ và nội dung</option><option value="ADD_EVIDENCE">Bổ sung minh chứng</option><option value="CORRECT_CONTENT">Điều chỉnh thông tin đã nhập</option></select></label><button>Tạo bản sửa báo cáo</button></fieldset>
      </form><CommandFeedback command={command}/>
    </WorkflowDetailDialog>}
  </section>;
}

function StudentReportFields({work,issue,plan,setWork,setIssue,setPlan}:{work:string;issue:string;plan:string;setWork:(s:string)=>void;setIssue:(s:string)=>void;setPlan:(s:string)=>void}) {
  return <div className="swr-fields">{[['work','Việc đã làm',work,setWork,10000,'Ghi việc đã thực hiện và kết quả cụ thể.'],['issue','Khó khăn',issue,setIssue,5000,'Nêu vướng mắc cần Mentor hỗ trợ (nếu có).'],['plan','Kế hoạch tiếp theo',plan,setPlan,5000,'Ghi công việc dự kiến và kết quả mong muốn.']].map(([id,label,text,change,max,hint])=><div key={String(id)} className={'swr-field swr-field-'+id}>
    <label htmlFor={'swr-input-'+id}>{String(label)}</label><small id={'swr-hint-'+id}>{String(hint)}</small><textarea id={'swr-input-'+id} required={id!=='issue'} aria-describedby={'swr-hint-'+id} rows={id==='work'?5:4} value={String(text)} onChange={e=>(change as (s:string)=>void)(e.target.value)}/><small className="swr-counter" aria-live="off">{[...String(text)].length.toLocaleString('vi-VN')} / {Number(max).toLocaleString('vi-VN')} ký tự</small>
  </div>)}</div>;
}
