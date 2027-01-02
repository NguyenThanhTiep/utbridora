import {useEffect,useRef,useState} from 'react';
import { GuideSummary } from '../../../ui/GuideSummary';
import {api,ApiError} from '../../../api';
import {Icon} from '../../../components';
import type {Cohort,InternshipGroup,WorkspaceAssignment} from '../types';
import {CommandFeedback,useWorkflowCommand} from '../useWorkflowCommand';
import {workflowPages,workflowError} from '../workflow-api';
import {invitationStateLabel} from '../displayLabels';
import {MentorInvitationForm} from './MentorInvitations';
import {groupingError,matchesPreparation,preparationDate,preparationMessage,type PreparationAction,type PreparationContext,type PreparationDraft,type PreparationPlan} from './hrPreparationModel';
import './hr-preparation.css';

export function HrPreparation({assignment,cohort,changed,denied,lockChanged,onIntake,onOpenSentInvitations}:{assignment:WorkspaceAssignment;cohort:Cohort;changed:()=>void;denied:()=>void;lockChanged?:(value:boolean)=>void;onIntake?:()=>void;onOpenSentInvitations?:()=>void}){
  const [open,setOpen]=useState(false),[context,setContext]=useState<PreparationContext>(),[draft,setDraft]=useState<PreparationDraft>(),[plan,setPlan]=useState<PreparationPlan>();
  const [selected,setSelected]=useState<string[]>([]),[mode,setMode]=useState<'count'|'size'>('count'),[amount,setAmount]=useState('4');
  const [names,setNames]=useState<Record<number,string>>({}),[mentorChoices,setMentorChoices]=useState<Record<number,string>>({});
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[stale,setStale]=useState(false),[confirmed,setConfirmed]=useState(false);
  const [openedGroup,setOpenedGroup]=useState<InternshipGroup>(),[allGroups,setAllGroups]=useState<InternshipGroup[]>([]),[showInvites,setShowInvites]=useState(false),[showGroups,setShowGroups]=useState(false);
  const life=useRef<AbortController|null>(null),revision=useRef(0),contextKey=assignment.id+':'+cohort.cohortId+':'+cohort.version,currentKey=useRef(contextKey);currentKey.current=contextKey;
  const command=useWorkflowCommand(assignment.id,denied),blocked=busy||command.busy||command.pending;
  const base='/t3/cohorts/'+encodeURIComponent(cohort.cohortId)+'/preparation',headers={'X-Context-Assignment-Id':assignment.id};
  useEffect(()=>{const controller=new AbortController();life.current=controller;revision.current++;setContext(undefined);setDraft(undefined);setPlan(undefined);setOpenedGroup(undefined);return()=>{controller.abort();};},[contextKey]);
  useEffect(()=>{lockChanged?.(command.busy||command.pending);return()=>lockChanged?.(false);},[command.busy,command.pending,lockChanged]);
  useEffect(()=>{if(!command.pending)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[command.pending]);
  useEffect(()=>{if(!plan)return;const timer=window.setTimeout(()=>{setStale(true);setMessage('Phương án đã hết hạn. Hãy cập nhật và xem lại trước khi xác nhận.');},Math.min(Math.max(0,Date.parse(plan.expiresAt)-Date.now()+1),2147483647));return()=>clearTimeout(timer);},[plan]);
  const validCount=context?.students.filter(s=>s.caseId&&selected.includes(s.caseId)&&s.status==='VALID').length||0;
  const error=groupingError(amount,validCount,mode),count=mode==='size'?Math.ceil(validCount/Number(amount)):Number(amount);
  function fail(error:unknown){if(error instanceof ApiError&&[401,403,404].includes(error.status)&&error.errorCode!=='CSRF_INVALID'){setContext(undefined);setDraft(undefined);setPlan(undefined);denied();}else{setMessage(preparationMessage(workflowError(error)));if(error instanceof ApiError&&[409,422].includes(error.status))setStale(true);}}
  function edit(work:()=>void){revision.current++;work();setDraft(undefined);setPlan(undefined);setStale(false);setConfirmed(false);setMessage('');}
  async function load(keepSelection=false){
    const key=currentKey.current,seq=++revision.current;setBusy(true);setMessage('');
    try{const value=await api<PreparationContext>(base,{headers,signal:life.current?.signal});if(key!==currentKey.current||seq!==revision.current)return;
      if(value.cohort.cohortId!==cohort.cohortId||!Array.isArray(value.students)||value.source!=='internal')throw Error('Thông tin đợt không khớp.');
      setContext(value);if(!keepSelection)setSelected(value.students.flatMap(s=>s.caseId?[s.caseId]:[]));setStale(false);
    }catch(e){if(key===currentKey.current&&seq===revision.current)fail(e);}finally{if(key===currentKey.current)setBusy(false);}
  }
  const selection=(value:PreparationDraft)=>({caseIds:selected,expectedCohortVersion:value.context.cohort.version,groupCount:count,reviewVersion:value.version});
  async function check(){
    if(!context||error||blocked)return;const seq=revision.current,key=currentKey.current;setBusy(true);setMessage('');
    try{const value=await api<PreparationDraft>(base+'/check',{method:'POST',headers,signal:life.current?.signal,body:JSON.stringify({caseIds:selected,expectedCohortVersion:context.cohort.version,groupCount:count,reviewVersion:null})});
      if(key!==currentKey.current||seq!==revision.current){if(key===currentKey.current)setMessage('Nội dung đang chọn đã đổi; hãy kiểm tra lại với lựa chọn hiện tại.');return;}
      if(value.context.cohort.cohortId!==cohort.cohortId)throw Error('Phương án không khớp đợt.');setDraft(value);setPlan(undefined);setContext(value.context);setMentorChoices(Object.fromEntries(value.mentorIds.map((id,i)=>[i+1,id])));setNames({});setStale(false);
    }catch(e){if(key===currentKey.current&&seq===revision.current)fail(e);}finally{if(key===currentKey.current)setBusy(false);}
  }
  async function apply(){
    if(!draft||blocked||stale||!draft.groups.length)return;const seq=revision.current,key=currentKey.current;setBusy(true);setMessage('');
    try{await api(base+'/validate',{method:'POST',headers,body:JSON.stringify(selection(draft)),signal:life.current?.signal});if(key!==currentKey.current||seq!==revision.current)return;
      command.run<PreparationPlan>('/t3/cohorts/'+cohort.cohortId+'/groups:auto',{mode:'PREVIEW',caseIds:draft.groups.flat(),groupCount:draft.groups.length,expectedCohortVersion:draft.context.cohort.version},value=>{
        if(key!==currentKey.current||seq!==revision.current)return;if(!matchesPreparation(value,draft)){setStale(true);setMessage('Phương án máy chủ khác bản đã xem. Chưa cho phép xác nhận; hãy cập nhật dữ liệu.');return;}
        setPlan(value);setMessage('Đã áp dụng vào bản xem trước có thời hạn. Chưa tạo nhóm hoặc phân công Mentor.');void refreshAdvice(value.planId);
      });
    }catch(e){if(key===currentKey.current&&seq===revision.current)fail(e);}finally{if(key===currentKey.current)setBusy(false);}
  }
  async function refreshAdvice(planId?:string){const key=currentKey.current,seq=revision.current;try{const value=await api<PreparationContext>(base+(planId?'?planId='+encodeURIComponent(planId):''),{headers,signal:life.current?.signal});if(key===currentKey.current&&seq===revision.current)setContext(value);}catch(e){if(key===currentKey.current&&seq===revision.current)fail(e);}}
  async function confirm(){
    if(!draft||!plan||blocked||stale)return;const seq=revision.current,key=currentKey.current;
    if(Date.parse(plan.expiresAt)<=Date.now()){setStale(true);return;}setBusy(true);setMessage('');
    try{await api(base+'/validate',{method:'POST',headers,body:JSON.stringify(selection(draft)),signal:life.current?.signal});if(key!==currentKey.current||seq!==revision.current)return;
      const groupNames=plan.groups.map(g=>({ordinal:g.ordinal,name:(names[g.ordinal]||'').trim()})).filter(g=>g.name);
      command.run<InternshipGroup[]>('/t3/cohorts/'+cohort.cohortId+'/groups:auto',{mode:'CONFIRM',planId:plan.planId,expectedCohortVersion:plan.cohortVersion,...(groupNames.length?{groupNames}:{})},value=>{
        if(key!==currentKey.current||seq!==revision.current)return;
        if(!Array.isArray(value)||value.length!==plan.groups.length||value.some((g,i)=>g.cohortId!==cohort.cohortId||JSON.stringify(g.caseIds)!==JSON.stringify(plan.groups[i].caseIds))){setStale(true);setMessage('Chưa đối chiếu được kết quả; giữ bản xem trước và liên hệ hỗ trợ trước khi thao tác khác.');return;}
        setConfirmed(true);setPlan(undefined);setDraft(undefined);setMessage('Đã xác nhận tạo '+value.length+' nhóm. Mentor và lịch dự kiến chưa được lưu hoặc gửi lời mời.');void refreshAdvice();
      });
    }catch(e){if(key===currentKey.current&&seq===revision.current)fail(e);}finally{if(key===currentKey.current)setBusy(false);}
  }
  async function next(action:PreparationAction,openManager=false){
    if(!context||blocked||!action.allowed)return;const seq=revision.current,key=currentKey.current;setBusy(true);setMessage('');
    try{const query=new URLSearchParams({key:action.key,version:context.version,...(plan?{planId:plan.planId}:{})});const resolved=await api<PreparationAction>(base+'/resolve?'+query,{headers,signal:life.current?.signal});
      if(key!==currentKey.current||seq!==revision.current)return;if(!resolved.allowed||resolved.key!==action.key||resolved.target!==action.target||resolved.targetId!==action.targetId)throw Error('Gợi ý đã thay đổi.');
      if(resolved.target==='GROUP_DETAIL'){
        const groups=await workflowPages<InternshipGroup>('/t3/cohorts/'+cohort.cohortId+'/groups',assignment.id,life.current!.signal);
        if(key!==currentKey.current||seq!==revision.current)return;const group=groups.find(g=>g.groupId===resolved.targetId&&g.cohortId===cohort.cohortId);if(!group)throw Error('Nhóm không còn khả dụng.');setAllGroups(groups);setOpenedGroup(group);
      }else if(resolved.target==='INVITATIONS'){if(openManager)onOpenSentInvitations?.();else setShowInvites(true);}
      else if(resolved.target==='INTAKE'){onIntake?.();}
      else if(resolved.target==='GROUPS'){setShowGroups(true);}
      else if(resolved.target==='REFRESH'){setDraft(undefined);setPlan(undefined);await load();}
      else{document.getElementById(resolved.target==='REVIEW'?'hr-prep-review':'hr-prep-selection')?.scrollIntoView({block:'center'});}
    }catch(e){if(key===currentKey.current&&seq===revision.current)fail(e);}finally{if(key===currentKey.current)setBusy(false);}
  }
  const label=(id:string)=>context?.students.find(s=>s.caseId===id)?.label||'Hồ sơ đã chọn';
  return <section className="hr-preparation" aria-label="AI hỗ trợ chuẩn bị đợt thực tập">
    <button type="button" className="hr-preparation-toggle" aria-expanded={open} disabled={command.busy||command.pending} onClick={()=>{setOpen(!open);if(!open&&!context)void load();}}><Icon name="sparkles" size={18}/>AI hỗ trợ chuẩn bị đợt thực tập</button>
    <div hidden={!open} className="stack"><p>Nguồn: AI UTBridora · Kiểm tra theo phân công HR, trường, kỳ và đợt đang chọn. Chỉ xác nhận cuối mới tạo nhóm.</p>
      {context&&<>
        <details open={!draft&&!plan&&!confirmed} id="hr-prep-selection" className="guide-toggle"><summary><GuideSummary icon="users" title="Chọn hồ sơ và cách chia nhóm · giữ dữ liệu khi thu gọn" /></summary>
          <p>Đã kiểm tra {context.students.length}/{context.totalStudents} hồ sơ đã tiếp nhận vào đợt.{!context.complete?' Danh sách chưa đầy đủ; chỉ xử lý tập đã kiểm tra.':''}</p>
          <div className="button-row"><button type="button" className="secondary" disabled={blocked} onClick={()=>edit(()=>setSelected(context.students.filter(s=>s.status==='VALID').flatMap(s=>s.caseId?[s.caseId]:[])))}>Chọn hồ sơ hợp lệ</button><button type="button" className="secondary" disabled={blocked} onClick={()=>edit(()=>setSelected([]))}>Bỏ chọn hồ sơ</button></div>
          <div className="hr-preparation-students">{context.students.map(s=><label key={s.caseId||s.position}><input type="checkbox" checked={!!s.caseId&&selected.includes(s.caseId)} disabled={command.busy||command.pending||!!plan} onChange={e=>edit(()=>setSelected(old=>e.target.checked&&s.caseId?[...old,s.caseId]:old.filter(id=>id!==s.caseId)))}/><span>{s.label}<small>{s.reason}</small></span></label>)}</div>
          <div className="hr-preparation-settings"><label>Cách chia<select aria-label="Cách chia" value={mode} disabled={command.busy||command.pending||!!plan} onChange={e=>edit(()=>setMode(e.target.value as 'count'|'size'))}><option value="count">Theo số nhóm</option><option value="size">Theo sĩ số tối đa</option></select></label>
            <label>{mode==='count'?'Số nhóm dự kiến':'Sĩ số tối đa mỗi nhóm'}<input type="number" min={1} max={1000} step={1} value={amount} aria-invalid={!!error} aria-describedby="hr-prep-count-error" disabled={command.busy||command.pending||!!plan} onChange={e=>edit(()=>setAmount(e.target.value))}/><small id="hr-prep-count-error" className={error?'hr-preparation-error':''}>{error||'Cân bằng sĩ số; không tự suy đoán kỹ năng.'}</small></label></div>
          <button type="button" disabled={blocked||!!error||!!plan} onClick={()=>void check()}>{draft?'Tạo lại phương án':'Kiểm tra và đề xuất phương án'}</button>
        </details>
        {context.warnings.map((w,i)=><p className="muted" key={i}>{w}</p>)}
        {draft&&<div id="hr-prep-review">
          <h4>Kết quả kiểm tra hồ sơ</h4><p role="status">Đã chọn {draft.summary.selected} · Hợp lệ {draft.summary.valid} · Bị loại {draft.summary.excluded} · Trùng {draft.summary.duplicate} · Đã thuộc nhóm {draft.summary.alreadyGrouped} · Có thể tạo {draft.summary.groups} nhóm.</p>
          {!!draft.summary.excluded&&<details className="guide-toggle"><summary><GuideSummary icon="alert" title="Hồ sơ bị loại và lý do" /></summary><ul>{draft.students.filter(s=>s.status!=='VALID').map(s=><li key={s.position}>{s.label}: {s.reason}</li>)}</ul></details>}
          <h4>Phương án phân nhóm · chưa lưu</h4><p>Mỗi hồ sơ hợp lệ xuất hiện một lần; thứ tự ổn định và chênh lệch sĩ số tối đa một người. Không đổi nhóm đã có.</p>
          {draft.groups.map((members,i)=>{const ordinal=i+1,mentor=context.mentors.find(m=>m.userId===mentorChoices[ordinal]);return <details key={ordinal} className="hr-preparation-group"><summary>{plan?.groups[i]?.defaultName||'Nhóm dự kiến '+ordinal} · {members.length} sinh viên · {mentor?.label||'Chưa có Mentor đề xuất'}</summary>
            {plan&&<label>Tên riêng nhóm {ordinal}<input maxLength={100} value={names[ordinal]||''} disabled={blocked} placeholder={plan.groups[i]?.defaultName} onChange={e=>setNames(old=>({...old,[ordinal]:e.target.value}))}/><small>Chỉ lưu tên khi xác nhận tạo nhóm.</small></label>}
            <ul>{members.map(id=><li key={id}>{label(id)}</li>)}</ul>
            <label>Mentor tham khảo nhóm {ordinal}<select value={mentorChoices[ordinal]||''} disabled={blocked} onChange={e=>setMentorChoices(old=>({...old,[ordinal]:e.target.value}))}><option value="">Chưa chọn Mentor</option>{context.mentors.map(m=><option key={m.userId} value={m.userId}>{m.label} · {m.currentGroups} nhóm · {m.pending} lời mời chờ</option>)}</select><small>Chỉ tham khảo trong phiên, chưa gửi lời mời hoặc phân công. Sau khi tạo nhóm, mở luồng mời chuẩn.</small></label>{mentor&&<p>{mentor.note}</p>}
          </details>;})}
          {draft.warnings.map((w,i)=><p className="hr-preparation-warning" key={i}>{w}</p>)}
          <details className="guide-toggle"><summary><GuideSummary icon="calendar" title="Lịch thực tập dự kiến · chỉ tham khảo" /></summary>{draft.schedule.length?<table><caption>Lịch theo ngày thực tập chung và kỳ, giờ Việt Nam</caption><thead><tr><th>Mốc</th><th>Ngày</th><th>Lưu ý</th></tr></thead><tbody>{draft.schedule.map((m,i)=><tr key={i}><td>{m.label}</td><td>{preparationDate(m.date)}</td><td>{m.note}</td></tr>)}</tbody></table>:<p>Thiếu ngày hợp lệ; cần kiểm tra dữ liệu tiếp nhận.</p>}</details>
          <div className="button-row">{!plan?<button type="button" disabled={blocked||stale||!draft.groups.length} onClick={()=>void apply()}>Áp dụng vào bản xem trước</button>:<button type="button" disabled={blocked||stale||Date.parse(plan.expiresAt)<=Date.now()} onClick={()=>void confirm()}>Xác nhận tạo {plan.groups.length} nhóm</button>}
            <button type="button" className="secondary" disabled={blocked} onClick={()=>{setDraft(undefined);setPlan(undefined);setStale(false);revision.current++;}}>Hủy phương án</button></div>
          {plan&&<p>Đã áp dụng, chưa tạo nhóm. Bản xem trước hết hạn lúc {preparationDate(plan.expiresAt)} {new Date(plan.expiresAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}. Mentor và lịch chỉ tham khảo.</p>}
          {(stale||!draft.groups.length)&&<p role="alert">Chưa thể xác nhận: {stale?'dữ liệu đã đổi hoặc phương án hết hạn; hãy cập nhật và xem lại.':'chưa có nhóm hợp lệ.'}</p>}
        </div>}
        <details open className="hr-preparation-next guide-toggle"><summary><GuideSummary icon="sparkles" title="Gợi ý bước tiếp theo" hint="Theo trạng thái và quyền hiện hành, chỉ điều hướng" /></summary>{context.actions.map(a=><div className="hr-preparation-action" key={a.key}><div><strong>{a.label}</strong><p>{a.reason}</p><small>Người xử lý: {a.owner}</small>{a.missing.length>0&&<p>Còn thiếu: {a.missing.join('; ')}</p>}</div><button type="button" className="secondary" disabled={blocked||!a.allowed||((!!draft||!!plan)&&!['GROUP','REVIEW','REFRESH'].includes(a.target||''))} onClick={()=>void next(a)}>{a.allowed?a.label:'Chưa đủ điều kiện'}</button></div>)}
          {(draft||plan)&&<p>Hoàn tất hoặc hủy bản đang soạn trước khi chuyển sang hồ sơ hay lời mời khác.</p>}
          <small>Phạm vi: {context.students.length}/{context.totalStudents} hồ sơ của đợt đang chọn; lời mời được kiểm tra theo quyền HR.</small></details>
        {openedGroup&&<section><MentorInvitationForm assignment={assignment} group={openedGroup} groups={allGroups} onOpenSentInvitations={onOpenSentInvitations}/><button type="button" className="secondary" onClick={()=>{setOpenedGroup(undefined);void refreshAdvice();}}>Đóng và cập nhật gợi ý</button></section>}
        {showGroups&&<section><h4>Các nhóm trong đợt đã kiểm tra</h4><ul>{context.groups.map(g=><li key={g.groupId}>{g.label} · {g.members} sinh viên · {g.mentorIds.length} Mentor còn hiệu lực</li>)}</ul></section>}
        {showInvites&&<section><h4>Lời mời trong phạm vi đã kiểm tra</h4><ul>{context.invitations.map(i=><li key={i.id}>{invitationStateLabel(i.state)}{i.expiresAt?' · hạn '+preparationDate(i.expiresAt):''}</li>)}</ul>{onOpenSentInvitations&&<button type="button" disabled={blocked} onClick={()=>{const action=context.actions.find(a=>a.allowed&&a.target==='INVITATIONS');if(action)void next(action,true);}}>Mở quản lý lời mời</button>}</section>}
      </>}
      {busy&&<p role="status">Đang đối chiếu dữ liệu…</p>}{message&&<p role={stale?'alert':'status'}>{message}</p>}<CommandFeedback command={{...command,message:preparationMessage(command.message)}}/>
      <div className="button-row"><button type="button" className="secondary" disabled={blocked} onClick={()=>{if((draft||plan)&&!window.confirm('Tải lại sẽ bỏ phương án và tên nhóm đang soạn. Bạn muốn tiếp tục?'))return;setDraft(undefined);setPlan(undefined);setOpenedGroup(undefined);setShowInvites(false);void load();}}>Tải lại dữ liệu đợt</button>{confirmed&&<button type="button" onClick={changed}>Xem danh sách nhóm đã tạo</button>}</div>
      {command.pending&&<p>Giữ nguyên phạm vi và nội dung cho tới khi đã đối chiếu kết quả. Chưa gửi lại thành thao tác mới.</p>}
    </div>
  </section>;
}
