import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, type Grant, type Me } from '../../../api';
import { EmptyState, Icon } from '../../../components';
import { academicTermDisplay, academicTermScopeLabel, type AcademicTermReference } from '../../../ui/academicTerms';
import { readAll } from '../../cooperation/portal/data';
import { useOrganizationNames } from '../../useOrganizationNames';
import { formatEntityShort, roleKindLabel } from '../displayLabels';
import type { ContextAssignment } from '../types';
import { workflowError, workflowPages, workflowRead } from '../workflow-api';
import { gradeAccessLost } from '../evaluation';
import { uuidPattern } from '../workflow';
import { MentorEvaluation, SchoolEvaluations, StudentEvaluation, VisibilityEditor } from './EvaluationPanels';
import '../styles.css';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';
import {readCase} from '../cases';
import {ReminderPolicy} from '../../notifications/ReminderPolicy';

type Mode='ENTERPRISE'|'SCHOOL_STAFF'|'STUDENT';
const modeNames:Record<Mode,string>={ENTERPRISE:'Mentor / HR',SCHOOL_STAFF:'Nhà trường',STUDENT:'Sinh viên'};
export function EvaluationsPage({me,grants}:{me:Me;grants:Grant[]}) {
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
        {mode==='ENTERPRISE'?<EnterpriseEvaluations me={me} grants={grants} denied={denied}/>
          :mode==='SCHOOL_STAFF'?<SchoolScope grants={grants} denied={denied}/>
          :<CaseChooser student denied={denied}>{caseId=><StudentEvaluation caseId={caseId} denied={denied}/>}</CaseChooser>}
      </div>}
  </div>;
}

function CaseChooser({children,contextId,student=false,fixedCase,mentorGroup,denied}:{
  children:(id:string)=>ReactNode;contextId?:string;student?:boolean;fixedCase?:string|null;mentorGroup?:string|null;denied:()=>void;
}) {
  const focusedCase=useNoticeFocus('result');
  const [choices,setChoices]=useState<string[]>([]),[selected,setSelected]=useState(fixedCase || ''),[input,setInput]=useState('');
  const [message,setMessage]=useState('');
  useEffect(()=>{if(focusedCase&&!fixedCase)setSelected(focusedCase);},[focusedCase,fixedCase,contextId]);
  useEffect(()=>{if(fixedCase || !student && !mentorGroup)return;const c=new AbortController();
    const read=student?workflowPages<{caseId:string}>('/t3/me/cases',undefined,c.signal).then(rows=>rows.map(row=>row.caseId))
      :workflowPages<{groupId:string;caseIds:string[]}>('/t3/mentors/me/groups',contextId,c.signal).then(groups=>groups.filter(g=>g.groupId===mentorGroup).flatMap(g=>g.caseIds));
    void read.then(ids=>{if(!c.signal.aborted)setChoices([...new Set(ids)]);})
      .catch(e=>{if(!c.signal.aborted){if(gradeAccessLost(e))denied();else setMessage('Không tải được danh sách hồ sơ. Có thể nhập mã hồ sơ đã được cấp.');}});
    return ()=>c.abort();
  },[student,mentorGroup,contextId,fixedCase]);
  return <section className="stack"><div className="panel stack"><h2>Chọn hồ sơ thực tập</h2>
    {message && <p role="alert">{message}</p>}
    {choices.length>0 && <label>{student?'Hồ sơ thực tập của tôi':'Hồ sơ trong nhóm'}<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Chọn hồ sơ…</option>
      {choices.map(id=><option key={id} value={id}>Hồ sơ {formatEntityShort(id)}</option>)}</select></label>}
    {fixedCase?<p>Hồ sơ được phân công: {fixedCase}</p>:<form onSubmit={e=>{e.preventDefault();if(uuidPattern.test(input))setSelected(input.toLowerCase());}}>
      <label>Mã hồ sơ thực tập<input value={input} required onChange={e=>{setInput(e.target.value);setSelected('');}}/></label>
      <p>Dùng mã hồ sơ được cấp. Hệ thống xác nhận quyền khi mở dữ liệu.</p>
      <button disabled={!uuidPattern.test(input)}>Mở đánh giá hồ sơ</button>
    </form>}
  </div>{selected && <div key={selected+':'+(contextId || '')}>{children(selected)}</div>}</section>;
}

function EnterpriseEvaluations({me,grants,denied}:{me:Me;grants:Grant[];denied:()=>void}) {
  const focusedCase=useNoticeFocus('result');
  const orgNames=useOrganizationNames();
  const [assignments,setAssignments]=useState<ContextAssignment[]>([]),[selected,setSelected]=useState(''),[error,setError]=useState('');
  const [loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0),[now,setNow]=useState(Date.now());
  const [schoolNames,setSchoolNames]=useState<Record<string,string>>({}),[termNames,setTermNames]=useState<Record<string,string>>({});
  useEffect(()=>{const c=new AbortController();setAssignments([]);setSelected('');setLoading(true);setError('');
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
  const assignment=usable.find(a=>a.id===selected);
  useEffect(()=>{if(!focusedCase||!assignments.length)return;const c=new AbortController();
    const exact=usable.find(a=>a.scope.caseId===focusedCase);if(exact){setSelected(exact.id);return;}
    void readCase(focusedCase,me,grants,c.signal).then(value=>{if(!c.signal.aborted&&value.contextAssignmentId&&usable.some(a=>a.id===value.contextAssignmentId))setSelected(value.contextAssignmentId);}).catch(()=>{});return()=>c.abort();
  },[focusedCase,assignments,me.userId]);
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
  return <div className="stack t3-evaluation-flow"><section className="panel stack t3-eval-scope-card"><div className="t3-card-heading"><h2 className="t3-section-title"><Icon name="users" />Phân công đánh giá</h2>
    <button type="button" className="secondary t3-eval-reload-btn" onClick={()=>setRefresh(n=>n+1)}><Icon name="refresh" size={14} />Tải lại phân công đánh giá</button></div>
    {loading?<p role="status">Đang xác nhận phân công…</p>:error?<p role="alert">{error}</p>:<select aria-label="Phân công đánh giá" value={assignment?.id || ''} onChange={e=>setSelected(e.target.value)}>
      <option value="">Chọn phân công…</option>{usable.map(a=><option key={a.id} value={a.id}>{roleKindLabel(a.kind)} · {(a.scope.schoolOrgId && (schoolNames[a.scope.schoolOrgId] || orgNames[a.scope.schoolOrgId])) || 'Nhà trường đối tác'} · {(a.scope.termId && termNames[a.scope.termId]) || 'Kỳ thực tập'} · {a.scope.caseId?'Hồ sơ '+formatEntityShort(a.scope.caseId):a.scope.groupId?'Nhóm '+formatEntityShort(a.scope.groupId):'Toàn doanh nghiệp'}</option>)}</select>}
    {!loading && !error && usable.length===0 && <EmptyState icon="users" title="Chưa có phân công Mentor/HR phù hợp còn hiệu lực." />}
  </section>{assignment && <div className={assignment.kind === 'MENTOR' ? 't3-evaluation-case' : undefined} key={assignment.id+':'+assignment.version+':'+refresh}>
    {assignment.kind==='MENTOR'?<CaseChooser fixedCase={assignment.scope.caseId} mentorGroup={assignment.scope.groupId} contextId={assignment.id} denied={denied}>{caseId=><MentorEvaluation caseId={caseId} termId={assignment.scope.termId} contextId={assignment.id} denied={denied}/>}</CaseChooser>
      :<HrVisibility assignment={assignment} denied={denied}/>}
  </div>}</div>;
}
function HrVisibility({assignment,denied}:{assignment:ContextAssignment;denied:()=>void}) {
  const {scope}=assignment,restricted=!!scope.groupId || !!scope.caseId;
  const [mode,setMode]=useState(restricted?'CASE':'ORGANIZATION_TERM');
  const policy=(caseId:string|null)=><VisibilityEditor title={caseId?'Quyền xem điểm theo hồ sơ':'Quyền xem điểm doanh nghiệp/kỳ'} contextId={assignment.id}
    path={'/t3/organizations/'+scope.enterpriseOrgId+'/grade-visibility?termId='+scope.termId+(caseId?'&caseId='+caseId:'')}
    validate={p=>p.enterpriseOrgId===scope.enterpriseOrgId && p.termId===scope.termId && p.caseId===caseId && p.scope===(caseId?'CASE':'ORGANIZATION_TERM')} denied={denied}/>;
  return <section className="stack t3-hr-visibility">
    <div className="panel stack t3-visibility-scope">
      <div className="t3-visibility-scope-head">
        <div><h2>Cấu hình hiển thị kết quả</h2><p className="muted">Chọn phạm vi xem và bật/tắt quyền hiển thị điểm của doanh nghiệp. Chính sách riêng của hồ sơ luôn được ưu tiên.</p></div>
        {!restricted && <label className="t3-visibility-mode-field">Phạm vi chính sách<select value={mode} onChange={e=>setMode(e.target.value)}><option value="ORGANIZATION_TERM">Doanh nghiệp và kỳ</option><option value="CASE">Một hồ sơ</option></select></label>}
      </div>
    </div>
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
    {!loading && <details className="school-evaluation-manual"><summary>Nhập mã kỳ được phân công</summary><form className="school-evaluation-fields" onSubmit={e=>{e.preventDefault();if(uuidPattern.test(input))setTerm(input.toLowerCase());}}>
      <label>Mã kỳ thực tập<input value={input} onChange={e=>{setInput(e.target.value);setTerm('');}}/></label><button disabled={!uuidPattern.test(input)}>Mở kỳ đánh giá</button>
    </form></details>}
  </section>{term && <SchoolEvaluations key={schoolId+':'+term} schoolId={schoolId} termId={term} denied={denied}
    canPublish={grant.permissions.includes('t3:grades:publish') && grant.permissions.includes('t3:workspace:read')} canPolicy={grant.permissions.includes('t3:result_policy:manage')}/>}</div>;
}
