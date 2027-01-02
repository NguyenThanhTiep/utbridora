import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { GuideSummary } from '../../../ui/GuideSummary';
import { ApiError, type Grant, type Me } from '../../../api';
import { EmptyState, Icon } from '../../../components';
import { academicTermDisplay, academicTermScopeLabel, type AcademicTermReference } from '../../../ui/academicTerms';
import { readAll } from '../../cooperation/portal/data';
import { useOrganizationNames } from '../../useOrganizationNames';
import { formatEntityShort, formatGroupTitle, roleKindLabel } from '../displayLabels';
import type { ContextAssignment } from '../types';
import { workflowError, workflowPages, workflowRead } from '../workflow-api';
import { gradeAccessLost } from '../evaluation';
import { uuidPattern } from '../workflow';
import { MentorEvaluation, SchoolEvaluations, VisibilityEditor } from './EvaluationPanels';
import { StudentEvaluationWorkspace } from './StudentEvaluation';
import '../styles.css';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';
import {readCase} from '../cases';
import {ReminderPolicy} from '../../notifications/ReminderPolicy';
import {canLeaveDemand} from '../../cooperation/navigation';
import './task-workbench.css';
import {useWorkingAssignmentSelection,type WorkingAssignmentChange} from '../workingAssignment';

type Mode='ENTERPRISE'|'SCHOOL_STAFF'|'STUDENT';
const modeNames:Record<Mode,string>={ENTERPRISE:'Mentor / HR',SCHOOL_STAFF:'Nhà trường',STUDENT:'Sinh viên'};
export function EvaluationsPage({me,grants,initialAssignmentId,onAssignmentChange}:{me:Me;grants:Grant[];initialAssignmentId?:string;onAssignmentChange?:WorkingAssignmentChange}) {
  const modes=(['ENTERPRISE','SCHOOL_STAFF','STUDENT'] as Mode[]).filter(role=>grants.some(g=>g.role===role && !!g.organizationId));
  const [mode,setMode]=useState<Mode>(modes[0]),[generation,setGeneration]=useState(0),[closed,setClosed]=useState(false);
  const denied=()=>setClosed(true);
  useEffect(()=>{const close=()=>setClosed(true);window.addEventListener('session-expired',close);return ()=>window.removeEventListener('session-expired',close);},[]);
  if(!modes.includes(mode))return <p>Chưa có vai trò phù hợp để xem đánh giá.</p>;
  return <div className={'stack t3-evaluations' + (mode !== 'STUDENT' ? ' t3-pro-surface' : '')}>
    {modes.length>1 && <label>Vai trò đánh giá<select value={mode} onChange={e=>{setMode(e.target.value as Mode);setClosed(false);setGeneration(n=>n+1);}}>{modes.map(m=><option key={m} value={m}>{modeNames[m]}</option>)}</select></label>}
    {closed?<section className="panel"><p role="alert">Quyền truy cập đã thay đổi. Dữ liệu đánh giá đã được đóng.</p>
      <button onClick={()=>{setClosed(false);setGeneration(n=>n+1);}}>Xác nhận lại quyền đánh giá</button></section>
      :<div key={me.userId+':'+mode+':'+generation}>
        {mode==='ENTERPRISE'?<EnterpriseEvaluations me={me} grants={grants} denied={denied} initialAssignmentId={initialAssignmentId} onAssignmentChange={onAssignmentChange}/>
          :mode==='SCHOOL_STAFF'?<SchoolScope grants={grants} denied={denied}/>
          :<StudentEvaluationWorkspace userId={me.userId} denied={denied}/>}
      </div>}
  </div>;
}

function CaseChooser({children,contextId,fixedCase,mentorGroup,actions,onGroupLabel,denied}:{
  children:(id:string)=>ReactNode;contextId?:string;fixedCase?:string|null;mentorGroup?:string|null;
  actions?:ReactNode;onGroupLabel?:(groupId:string,label:string)=>void;denied:()=>void;
}) {
  const focusedCase=useNoticeFocus('result');
  const [choices,setChoices]=useState<string[]>([]),[selected,setSelected]=useState(fixedCase || ''),[input,setInput]=useState('');
  const [studentNames,setStudentNames]=useState<Record<string,string>>({});
  const [studentCodes,setStudentCodes]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{if(focusedCase&&!fixedCase)setSelected(focusedCase);},[focusedCase,fixedCase,contextId]);
  useEffect(()=>{if(fixedCase || !mentorGroup)return;const c=new AbortController();
    setLoading(true);setMessage('');
    const readGroup=workflowPages<{groupId:string;caseIds:string[];code?:string;name?:string|null}>('/t3/mentors/me/groups',contextId,c.signal)
      .then(groups=>groups.find(group=>group.groupId===mentorGroup));
    const readMembers=workflowRead<{members?:{caseId?:string;studentName?:string;studentCode?:string}[]}>(
      '/t3/groups/'+encodeURIComponent(mentorGroup)+'/members',contextId,c.signal
    ).catch(()=>({members:[]}));
    void Promise.all([readGroup,readMembers]).then(([group,roster])=>{
      if(c.signal.aborted)return;
      const label=group?.code ? formatGroupTitle({code:group.code,name:group.name}) : group?.name?.trim();
      if(label)onGroupLabel?.(mentorGroup,label);
      const unique=[...new Set(group?.caseIds ?? [])];
      const names:Record<string,string>={};
      const codes:Record<string,string>={};
      for(const m of roster.members || []){
        if(m.caseId && m.studentName?.trim()) names[m.caseId]=m.studentName.trim();
        if(m.caseId && m.studentCode?.trim())codes[m.caseId]=m.studentCode.trim();
      }
      setStudentNames(names);
      setStudentCodes(codes);
      setChoices(unique);
    }).catch(e=>{if(!c.signal.aborted){if(gradeAccessLost(e))denied();else setMessage('Không tải được danh sách sinh viên. Có thể nhập mã hồ sơ đã được cấp.');}})
      .finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return ()=>c.abort();
  },[mentorGroup,contextId,fixedCase,onGroupLabel]);
  const manualForm = <form className="ev-manual-form" onSubmit={e=>{e.preventDefault();if(uuidPattern.test(input.trim()))setSelected(input.trim().toLowerCase());}}>
    <label className="ev-manual-field">
      <span>Mã hồ sơ thực tập</span>
      <input value={input} required placeholder="Nhập mã hồ sơ được cấp…" onChange={e=>{setInput(e.target.value);setSelected('');}}/>
    </label>
    <button type="submit" className="ev-open-case-btn" disabled={!uuidPattern.test(input.trim())}>Mở đánh giá hồ sơ</button>
  </form>;
  return <section className="stack ev-chooser-wrap">
    <div className="panel ev-case-chooser">
      <div className="ev-case-chooser__head">
        <div>
          <h2>{mentorGroup ? 'Chọn sinh viên để đánh giá' : 'Chọn hồ sơ thực tập'}</h2>
          <p className="ev-case-chooser__sub">{mentorGroup ? 'Nhấn vào sinh viên trong nhóm để mở bảng chấm điểm và nhận xét.' : 'Nhập mã hồ sơ thực tập để xem hoặc cấu hình đánh giá.'}</p>
        </div>
        {(choices.length > 0 || actions) && <div className="ev-case-chooser__actions">
          {choices.length > 0 && <span className="ev-count-pill">{choices.length} sinh viên trong nhóm</span>}
          {actions}
        </div>}
      </div>
      {message && <p role="alert" className="ev-case-alert">{message}</p>}
      {loading && <p role="status" className="ev-muted">Đang tải danh sách sinh viên trong nhóm…</p>}
      {choices.length > 0 && (
        <div className="ev-student-grid" role="group" aria-label="Danh sách sinh viên trong nhóm">
          {choices.map((id, idx) => {
            const name = studentNames[id];
            const active = selected === id;
            return (
              <button key={id} type="button" className={'ev-student-card' + (active ? ' is-selected' : '')}
                aria-pressed={active} onClick={() => { setSelected(id); setInput(''); }}>
                <span className="ev-student-name">{name || studentCodes[id] || `Sinh viên ${idx + 1}`}</span>
                <span className="ev-student-meta">{studentCodes[id]?'MSSV: '+studentCodes[id]+' · ':''}Hồ sơ {formatEntityShort(id)}</span>
              </button>
            );
          })}
        </div>
      )}
      {fixedCase ? (
        <p className="ev-fixed-case">Hồ sơ được phân công: <strong>{studentNames[fixedCase] || studentCodes[fixedCase] || `Hồ sơ ${formatEntityShort(fixedCase)}`}</strong></p>
      ) : choices.length > 0 ? (
        <details className="ev-manual-case guide-toggle">
          <summary><GuideSummary icon="search" title="Hoặc nhập mã hồ sơ thủ công" hint="Mở đánh giá bằng mã hồ sơ thực tập" /></summary>
          {manualForm}
        </details>
      ) : (
        !loading && manualForm
      )}
    </div>
    {selected && <div className="ev-selected-body" key={selected+':'+(contextId || '')}>{children(selected)}</div>}
  </section>;
}

function EnterpriseEvaluations({me,grants,denied,initialAssignmentId,onAssignmentChange}:{me:Me;grants:Grant[];denied:()=>void;initialAssignmentId?:string;onAssignmentChange?:WorkingAssignmentChange}) {
  const focusedCase=useNoticeFocus('result');
  const orgNames=useOrganizationNames();
  const [assignments,setAssignments]=useState<ContextAssignment[]>([]),[error,setError]=useState('');
  const [loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0),[now,setNow]=useState(Date.now());
  const [schoolNames,setSchoolNames]=useState<Record<string,string>>({}),[termNames,setTermNames]=useState<Record<string,string>>({});
  const [groupNames,setGroupNames]=useState<Record<string,string>>({});
  const rememberGroupLabel=useCallback((groupId:string,label:string)=>{
    setGroupNames(previous=>previous[groupId]===label ? previous : {...previous,[groupId]:label});
  },[]);
  useEffect(()=>{const c=new AbortController();setAssignments([]);setLoading(true);setError('');
    void workflowRead<ContextAssignment[]>('/t3/context-assignments/me',undefined,c.signal).then(items=>{if(!c.signal.aborted){setNow(Date.now());setAssignments(items);}})
      .catch(e=>{if(!c.signal.aborted){if(gradeAccessLost(e))denied();else setError(workflowError(e));}})
      .finally(()=>{if(!c.signal.aborted)setLoading(false);});return ()=>c.abort();
  },[refresh,me.userId]);
  useEffect(()=>{const next=assignments.flatMap(a=>[Date.parse(a.validFrom),Date.parse(a.validUntil)]).filter(t=>t>now).sort((a,b)=>a-b)[0];
    if(!next)return;const timer=window.setTimeout(()=>setNow(Date.now()),Math.min(next-Date.now()+1,2147483647));return ()=>clearTimeout(timer);
  },[assignments,now]);
  const usable=assignments.filter(a=>a.userId===me.userId && ['MENTOR','HR'].includes(a.kind) && a.active
    && Date.parse(a.validFrom)<=now && now<Date.parse(a.validUntil) && a.scope.enterpriseOrgId && a.scope.schoolOrgId && a.scope.termId
    && grants.some(g=>g.role==='ENTERPRISE' && g.organizationId===a.scope.enterpriseOrgId && g.permissions.includes(a.kind==='MENTOR'?'internship:enterprise:evaluate':'t3:grade_visibility:manage')));
  const {assignment,setSelected,choose,syncError}=useWorkingAssignmentSelection(usable,initialAssignmentId,onAssignmentChange);
  useEffect(()=>{if(!focusedCase||!assignments.length)return;const c=new AbortController();
    const exact=usable.find(a=>a.scope.caseId===focusedCase);if(exact){setSelected(exact.id);return;}
    void readCase(focusedCase,me,grants,c.signal).then(value=>{if(!c.signal.aborted&&value.contextAssignmentId&&usable.some(a=>a.id===value.contextAssignmentId))setSelected(value.contextAssignmentId);}).catch(()=>{});return()=>c.abort();
  },[focusedCase,assignments,me.userId]);
  const nextAssignmentId=usable[0]?.id;
  useEffect(()=>{
    if(!onAssignmentChange && !assignment && nextAssignmentId && !initialAssignmentId) setSelected(nextAssignmentId);
  },[assignment,nextAssignmentId,initialAssignmentId,onAssignmentChange,setSelected]);
  const scopePairsKey=usable.map(a=>`${a.scope.enterpriseOrgId||''}:${a.scope.schoolOrgId||''}`).sort().join('|');
  useEffect(()=>{
    if(!usable.length)return;
    const controller=new AbortController();
    const enterprises=[...new Set(usable.map(a=>a.scope.enterpriseOrgId).filter((v):v is string=>!!v))];
    const pairs=[...new Map(usable.filter(a=>a.scope.enterpriseOrgId && a.scope.schoolOrgId).map(a=>[`${a.scope.enterpriseOrgId}:${a.scope.schoolOrgId}`,{enterpriseOrgId:a.scope.enterpriseOrgId!,schoolOrgId:a.scope.schoolOrgId!}])).values()];
    void Promise.all([
      Promise.allSettled(enterprises.map(enterpriseOrgId=>readAll<{schoolOrgId:string;name:string}>(enterpriseOrgId,'/enterprise/demand-references/schools',controller.signal))),
      Promise.allSettled(pairs.map(p=>readAll<AcademicTermReference & {termId:string}>(p.enterpriseOrgId,'/enterprise/demand-references/terms?'+new URLSearchParams({schoolOrgId:p.schoolOrgId}),controller.signal))),
    ]).then(([schoolsRes,termsRes])=>{
      if(controller.signal.aborted)return;
      const nextSchools:Record<string,string>={};
      schoolsRes.forEach(r=>{if(r.status==='fulfilled')r.value.forEach(item=>{if(item.schoolOrgId && item.name)nextSchools[item.schoolOrgId]=item.name;});});
      const nextTerms:Record<string,string>={};
      termsRes.forEach(r=>{if(r.status==='fulfilled')r.value.forEach(item=>{
        if(!item.termId)return;
        const {name}=academicTermDisplay(item);
        nextTerms[item.termId]=item.startDate && item.endDate && name!==item.termCode ? name : academicTermScopeLabel(item.termCode);
      });});
      setSchoolNames(prev=>({...prev,...nextSchools}));
      setTermNames(prev=>({...prev,...nextTerms}));
    });
    return ()=>controller.abort();
  },[scopePairsKey]);
  return <div className="stack t3-evaluation-flow ev-shell"><section className="panel ev-scope-bar">
    <div className="ev-scope-bar__left">
      <label className="ev-scope-field">
        <span>Phân công đánh giá</span>
        {loading ? <p role="status" className="ev-muted">Đang xác nhận phân công…</p> : error ? <p role="alert">{error}</p> : (
          <select aria-label="Phân công đánh giá" value={assignment?.id || ''} onChange={e=>choose(e.target.value)}>
            <option value="">Chọn phân công…</option>{usable.map(a=><option key={a.id} value={a.id}>{roleKindLabel(a.kind)} · {(a.scope.schoolOrgId && (schoolNames[a.scope.schoolOrgId] || orgNames[a.scope.schoolOrgId])) || 'Nhà trường đối tác'} · {(a.scope.termId && termNames[a.scope.termId]) || 'Kỳ thực tập'} · {a.scope.caseId?'Hồ sơ '+formatEntityShort(a.scope.caseId):a.scope.groupId?groupNames[a.scope.groupId] || 'Nhóm '+formatEntityShort(a.scope.groupId):'Toàn doanh nghiệp'}</option>)}
          </select>
        )}
      </label>
    </div>
    <button type="button" className="secondary ev-reload-btn" onClick={()=>setRefresh(n=>n+1)}><Icon name="refresh" size={14} />Tải lại</button>
    {syncError&&<p role="alert">{syncError}</p>}
    {!loading && !error && usable.length===0 && <div className="ev-scope-empty"><EmptyState icon="users" title="Chưa có phân công Mentor/HR phù hợp còn hiệu lực." /></div>}
  </section>{assignment && <div className={assignment.kind === 'MENTOR' ? 't3-evaluation-case' : undefined} key={assignment.id+':'+assignment.version+':'+refresh}>
    {assignment.kind==='MENTOR'?<CaseChooser fixedCase={assignment.scope.caseId} mentorGroup={assignment.scope.groupId}
      contextId={assignment.id} denied={denied} onGroupLabel={rememberGroupLabel}
      actions={<a className="ev-bulk-link" href="/workspace/operations" onClick={e=>{if(!canLeaveDemand())e.preventDefault();}}>
        Nộp đánh giá cho nhiều sinh viên <Icon name="arrow-right" size={16}/>
      </a>}>
      {caseId=><MentorEvaluation caseId={caseId} termId={assignment.scope.termId} contextId={assignment.id} denied={denied}/>}
    </CaseChooser>
      :<HrVisibility assignment={assignment} denied={denied}/>}
  </div>}</div>;
}
function HrVisibility({assignment,denied}:{assignment:ContextAssignment;denied:()=>void}) {
  const {scope}=assignment,restricted=!!scope.groupId || !!scope.caseId;
  const [mode,setMode]=useState(restricted?'CASE':'ORGANIZATION_TERM');
  const policy=(caseId:string|null)=><VisibilityEditor title={caseId?'Quyền xem điểm theo hồ sơ':'Quyền xem điểm doanh nghiệp/kỳ'} contextId={assignment.id}
    path={'/t3/organizations/'+scope.enterpriseOrgId+'/grade-visibility?termId='+scope.termId+(caseId?'&caseId='+caseId:'')}
    validate={p=>p.enterpriseOrgId===scope.enterpriseOrgId && p.termId===scope.termId && p.caseId===caseId && p.scope===(caseId?'CASE':'ORGANIZATION_TERM')} denied={denied}/>;
  return <section className="stack t3-hr-visibility ev-hr-wrap">
    {!restricted && (
      <div className="ev-mode-bar">
        <div className="ev-mode-bar__copy">
          <strong>Cấu hình hiển thị kết quả</strong>
          <span>Chính sách riêng của từng hồ sơ luôn được ưu tiên hơn chính sách toàn kỳ.</span>
        </div>
        <div className="ev-mode-tabs" role="tablist" aria-label="Phạm vi chính sách">
          <button type="button" role="tab" aria-selected={mode === 'ORGANIZATION_TERM'} className="ev-mode-tab" data-active={mode === 'ORGANIZATION_TERM' ? 'true' : 'false'} onClick={() => setMode('ORGANIZATION_TERM')}>Doanh nghiệp và kỳ</button>
          <button type="button" role="tab" aria-selected={mode === 'CASE'} className="ev-mode-tab" data-active={mode === 'CASE' ? 'true' : 'false'} onClick={() => setMode('CASE')}>Theo từng hồ sơ</button>
        </div>
      </div>
    )}
    {mode==='CASE'?<CaseChooser fixedCase={scope.caseId} contextId={assignment.id} denied={denied}>{id=>policy(id)}</CaseChooser>:policy(null)}
  </section>;
}
function SchoolScope({grants,denied}:{grants:Grant[];denied:()=>void}) {
  const focusedCase=useNoticeFocus('result');
  const orgNames=useOrganizationNames();
  const schools=grants.filter(g=>g.role==='SCHOOL_STAFF' && !!g.organizationId && (g.permissions.includes('t3:grades:publish') || g.permissions.includes('t3:result_policy:manage')));
  const [school,setSchool]=useState(schools[0]?.organizationId || '');
  const [noticeTerm,setNoticeTerm]=useState('');
  useEffect(()=>{if(!focusedCase)return;const c=new AbortController();void workflowRead<{schoolOrgId:string;termId:string}>('/t3/cases/'+focusedCase,undefined,c.signal).then(value=>{if(!c.signal.aborted&&schools.some(g=>g.organizationId===value.schoolOrgId)){setSchool(value.schoolOrgId);setNoticeTerm(value.termId);}}).catch(()=>{});return()=>c.abort();},[focusedCase]);
  const current=schools.find(g=>g.organizationId===school);
  const schoolField = schools.length > 1 && <label>Trường quản lý đánh giá<select value={school} onChange={e=>setSchool(e.target.value)}>
    {schools.map(g=><option key={g.organizationId} value={g.organizationId!}>{orgNames[g.organizationId!] || 'Trường ' + formatEntityShort(g.organizationId!)}</option>)}</select></label>;
  return current ? <SchoolTerm key={school} initialTerm={noticeTerm} schoolField={schoolField} schoolId={school} grant={current} denied={denied}/>
    : <p>Chưa có quyền công bố hoặc quản lý chính sách kết quả.</p>;
}
type SchoolTermReference = AcademicTermReference & {termId:string;schoolOrgId:string};

function SchoolTerm({schoolField,schoolId,grant,denied,initialTerm}:{schoolField:ReactNode;schoolId:string;grant:Grant;denied:()=>void;initialTerm?:string}) {
  const [terms,setTerms]=useState<SchoolTermReference[]>([]),[term,setTerm]=useState(''),[input,setInput]=useState(''),[error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  useEffect(()=>{if(initialTerm)setTerm(initialTerm);},[initialTerm]);
  useEffect(()=>{const c=new AbortController();setLoading(true);setError('');
    void workflowPages<SchoolTermReference>('/terms?schoolOrgId='+schoolId,undefined,c.signal).then(v=>{
      if(c.signal.aborted)return;if(v.some(t=>t.schoolOrgId!==schoolId)){denied();return;}setTerms(v);
    // TermReference requires a separate T5 permission. Its 403/404 does not revoke grade delegation.
    }).catch(e=>{if(!c.signal.aborted){if(e instanceof ApiError && e.status===401)denied();else setError('Không tải được danh sách kỳ.');}})
      .finally(()=>{if(!c.signal.aborted)setLoading(false);});return ()=>c.abort();
  },[schoolId]);
  return <div className="stack school-evaluation-workspace">{term&&grant.permissions.includes('t3:coordinator:confirm')&&<ReminderPolicy termId={term}/>}<section className="panel school-evaluation-scope" aria-label="Phạm vi đánh giá">
    <div className="school-evaluation-fields">{schoolField}{terms.length > 0 && <label>Kỳ đánh giá
      <select value={term} onChange={e=>setTerm(e.target.value)}>
        <option value="">Chọn kỳ…</option>
        {terms.map(item => {
          const { name, period } = academicTermDisplay(item);
          const label = item.startDate && item.endDate && name !== item.termCode ? name : academicTermScopeLabel(item.termCode);
          return <option key={item.termId} value={item.termId}>{label}{period ? ' · ' + period : ''}</option>;
        })}
      </select>
    </label>}</div>
    {loading && <p role="status">Đang tải kỳ đánh giá…</p>}
    {!loading && !error && terms.length===0 && <p>Chưa có kỳ đánh giá để chọn.</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && <details className="school-evaluation-manual guide-toggle"><summary><GuideSummary icon="calendar" title="Nhập mã kỳ được phân công" hint="Dùng khi kỳ cần xem không có trong danh sách chọn" /></summary><form className="school-evaluation-fields" onSubmit={e=>{e.preventDefault();if(uuidPattern.test(input))setTerm(input.toLowerCase());}}>
      <label>Mã kỳ thực tập<input value={input} onChange={e=>{setInput(e.target.value);setTerm('');}}/></label><button disabled={!uuidPattern.test(input)}>Mở kỳ đánh giá</button>
    </form></details>}
  </section>{term && <SchoolEvaluations key={schoolId+':'+term} schoolId={schoolId} termId={term} denied={denied}
    canPublish={grant.permissions.includes('t3:grades:publish') && grant.permissions.includes('t3:workspace:read')} canPolicy={grant.permissions.includes('t3:result_policy:manage')}/>}</div>;
}
