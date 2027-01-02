import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GuideSummary } from '../../../ui/GuideSummary';
import { ApiError, type Grant, type Me } from '../../../api';
import { EmptyState, Icon } from '../../../components';
import { academicTermDisplay, academicTermScopeLabel, type AcademicTermReference } from '../../../ui/academicTerms';
import { readAll } from '../../cooperation/portal/data';
import { useOrganizationNames } from '../../useOrganizationNames';
import { formatEntityShort, roleKindLabel } from '../displayLabels';
import type { ContextAssignment } from '../types';
import { workflowError, workflowPages, workflowRead } from '../workflow-api';
import type { OperationsScope, Summary } from '../operations-types';
import { uuidPattern } from '../workflow';
import { CaseOperations, EnterpriseQualityForm } from './CaseOperations';
import { OperationsCalendar } from './OperationsCalendar';
import { SchoolEvaluations } from './EvaluationPanels';
import { CaseDirectory, type DirectoryCase } from './CaseDirectory';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import '../styles.css';
import './operations-workspace.css';
import {useWorkingAssignmentSelection,type WorkingAssignmentChange} from '../workingAssignment';

const lost=(e:unknown)=>e instanceof ApiError && [401,403,404].includes(e.status) && e.errorCode!=='CSRF_INVALID';
const stateLabels:Record<string,string>={NEW:'Mới giao',IN_PROGRESS:'Đang thực hiện',SUBMITTED:'Chờ nhận xét',REVISION_REQUIRED:'Cần bổ sung',COMPLETED:'Hoàn thành'};
const metricCards = [
  { field: 'cohortCount', label: 'Đợt thực tập', icon: 'calendar', tone: 'violet' },
  { field: 'caseCount', label: 'Hồ sơ thực tập', icon: 'briefcase', tone: 'blue' },
  { field: 'groupCount', label: 'Nhóm thực tập', icon: 'users', tone: 'teal' },
  { field: 'mentorCount', label: 'Mentor hiện hành', icon: 'user', tone: 'green' },
  { field: 'lateAssignmentCount', label: 'Nhiệm vụ chậm', icon: 'clock', tone: 'rose' },
  { field: 'pendingReviewCount', label: 'Chờ nhận xét', icon: 'bell', tone: 'amber' },
] as const;
type OperationsTerm = AcademicTermReference & {termId:string;schoolOrgId:string};

function OperationsHeader({ actions, children }: { actions: ReactNode; children?: ReactNode }) {
  return <section className="panel operations-scope-header">
    <header className="operations-panel-heading">
      <h2 className="t3-section-title"><Icon name="briefcase" size={18} />Phạm vi quản lý</h2>
      {actions}
    </header>
    {children}
  </section>;
}

export function OperationsPage({me,grants,initialAssignmentId,onAssignmentChange}:{me:Me;grants:Grant[];initialAssignmentId?:string;onAssignmentChange?:WorkingAssignmentChange}) {
  const schools=grants.filter(g=>g.role==='SCHOOL_STAFF' && !!g.organizationId && g.permissions.includes('t3:workspace:read'));
  const enterprise=grants.some(g=>g.role==='ENTERPRISE' && g.permissions.includes('t3:workspace:read'));
  const [mode,setMode]=useState<'school'|'enterprise'>(schools.length?'school':'enterprise'),[closed,setClosed]=useState(false),[generation,setGeneration]=useState(0);
  useEffect(()=>{const clear=()=>setClosed(true);window.addEventListener('session-expired',clear);return ()=>window.removeEventListener('session-expired',clear);},[]);
  if(!schools.length && !enterprise)return <section className="panel"><EmptyState icon="lock" title="Chưa có vai trò phù hợp để quản lý thực tập." /></section>;
  const heading = <div className="operations-actions">
    {schools.length>0 && enterprise && <select aria-label="Vai trò quản lý thực tập" value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setClosed(false);setGeneration(n=>n+1);}}><option value="school">Nhà trường</option><option value="enterprise">HR và Mentor</option></select>}
    <button type="button" className="secondary" onClick={()=>{setClosed(false);setGeneration(n=>n+1);}}><Icon name="refresh" size={16} />Xác nhận lại quyền quản lý</button>
  </div>;
  return <div className="stack t3-operations operations-workspace">{closed?<OperationsHeader actions={heading}><p role="alert">Quyền truy cập đã thay đổi. Hãy xác nhận lại quyền quản lý.</p></OperationsHeader>
    :<div key={me.userId+':'+mode+':'+generation}>{mode==='school'?<SchoolOperations heading={heading} userId={me.userId} grants={schools} denied={()=>setClosed(true)}/>
      :<EnterpriseOperations heading={heading} me={me} grants={grants} denied={()=>setClosed(true)} initialAssignmentId={initialAssignmentId} onAssignmentChange={onAssignmentChange}/>}</div>}
  </div>;
}

function SchoolOperations({heading,userId,grants,denied}:{heading:React.ReactNode;userId:string;grants:Grant[];denied:()=>void}) {
  const orgNames=useOrganizationNames();
  const [school,setSchool]=useState(grants[0]?.organizationId || '');const grant=grants.find(g=>g.organizationId===school);
  const schoolField = grants.length > 1 && <label>Trường quản lý thực tập<select value={school} onChange={e=>setSchool(e.target.value)}>{grants.map(g=><option key={g.organizationId} value={g.organizationId!}>{orgNames[g.organizationId!] || 'Trường ' + formatEntityShort(g.organizationId!)}</option>)}</select></label>;
  return <div className="stack">{grant && <SchoolTerm heading={heading} schoolField={schoolField} key={school} userId={userId} school={school} grant={grant} denied={denied}/>}</div>;
}
function SchoolTerm({heading,schoolField,school,userId,grant,denied}:{heading:React.ReactNode;schoolField:React.ReactNode;school:string;userId:string;grant:Grant;denied:()=>void}) {
  const [terms,setTerms]=useState<OperationsTerm[]>([]),[term,setTerm]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  useEffect(()=>{const c=new AbortController();void workflowPages<OperationsTerm>('/terms?schoolOrgId='+school,undefined,c.signal).then(v=>{
    if(c.signal.aborted)return;if(v.some(t=>t.schoolOrgId!==school)){denied();return;}setTerms(v);if(v.length===1)setTerm(v[0].termId);
  }).catch(e=>{if(!c.signal.aborted){if(lost(e))denied();else setError(workflowError(e));}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return ()=>c.abort();},[school]);
  const scope=useMemo<OperationsScope>(()=>({schoolId:school,termId:term,mode:'school',permissions:grant.permissions,userId}),[school,term,grant.permissions,userId]);
  return <div className="stack"><OperationsHeader actions={heading}>
    <div className="operations-scope-fields">{schoolField}<label>Kỳ quản lý thực tập
      <select aria-label="Kỳ quản lý thực tập" value={term} disabled={loading || !terms.length} onChange={e=>setTerm(e.target.value)}>
        <option value="">{loading ? 'Đang tải kỳ…' : terms.length ? 'Chọn kỳ…' : 'Chưa có kỳ để chọn'}</option>
        {terms.map(item => {
          const { name, period } = academicTermDisplay(item);
          const label = period && name !== item.termCode ? name : academicTermScopeLabel(item.termCode);
          return <option key={item.termId} value={item.termId}>{label}{period ? ' · ' + period : ''}</option>;
        })}
      </select></label></div>
    {error && <p role="alert">{error}</p>}
  </OperationsHeader>
    {term && <ScopeOperations key={school+':'+term} scope={scope} denied={denied}/>}</div>;
}
function EnterpriseOperations({heading,me,grants,denied,initialAssignmentId,onAssignmentChange}:{heading:React.ReactNode;me:Me;grants:Grant[];denied:()=>void;initialAssignmentId?:string;onAssignmentChange?:WorkingAssignmentChange}) {
  const orgNames=useOrganizationNames();
  const [items,setItems]=useState<ContextAssignment[]>([]),[error,setError]=useState(''),[now,setNow]=useState(Date.now());
  useEffect(()=>{const c=new AbortController();void workflowRead<ContextAssignment[]>('/t3/context-assignments/me',undefined,c.signal).then(v=>{if(!c.signal.aborted)setItems(v);})
    .catch(e=>{if(!c.signal.aborted){if(lost(e))denied();else setError(workflowError(e));}});return ()=>c.abort();},[me.userId]);
  useEffect(()=>{const future=items.flatMap(a=>[Date.parse(a.validFrom),Date.parse(a.validUntil)]).filter(n=>n>now).sort((a,b)=>a-b)[0];if(!future)return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.min(future-Date.now()+1,2147483647));return ()=>clearTimeout(timer);},[items,now]);
  const usable=items.filter(a=>a.userId===me.userId && a.active && ['HR','MENTOR'].includes(a.kind) && Date.parse(a.validFrom)<=now && now<Date.parse(a.validUntil)
    && grants.some(g=>g.role==='ENTERPRISE' && g.organizationId===a.scope.enterpriseOrgId && g.permissions.includes('t3:workspace:read')));
  const {assignment,choose,syncError}=useWorkingAssignmentSelection(usable,initialAssignmentId,onAssignmentChange);
  const grant=grants.find(g=>g.role==='ENTERPRISE' && g.organizationId===assignment?.scope.enterpriseOrgId);
  const scopePairsKey = usable.map(item => `${item.scope.enterpriseOrgId || ''}:${item.scope.schoolOrgId || ''}`).sort().join('|');
  const [scopeRefs, setScopeRefs] = useState<{ key: string; schools: Record<string, string>; terms: Record<string, string> }>({ key: '', schools: {}, terms: {} });
  useEffect(() => {
    if (!usable.length) return;
    const c = new AbortController();
    const enterprises = [...new Set(usable.map(item => item.scope.enterpriseOrgId).filter((v): v is string => !!v))];
    const pairs = [...new Map(usable.filter(item => item.scope.enterpriseOrgId && item.scope.schoolOrgId)
      .map(item => [`${item.scope.enterpriseOrgId}:${item.scope.schoolOrgId}`, { enterpriseId: item.scope.enterpriseOrgId!, schoolId: item.scope.schoolOrgId! }])).values()];
    void Promise.all([
      Promise.allSettled(enterprises.map(enterpriseId => readAll<{ schoolOrgId: string; name: string }>(enterpriseId, '/enterprise/demand-references/schools', c.signal))),
      Promise.allSettled(pairs.map(pair => readAll<AcademicTermReference & { termId: string }>(pair.enterpriseId,
        '/enterprise/demand-references/terms?' + new URLSearchParams({ schoolOrgId: pair.schoolId }), c.signal))),
    ]).then(([schoolsResults, termsResults]) => {
      if (c.signal.aborted) return;
      const schools: Record<string, string> = {};
      schoolsResults.forEach(result => {
        if (result.status === 'fulfilled') result.value.forEach(item => { if (item.schoolOrgId && item.name) schools[item.schoolOrgId] = item.name; });
      });
      const terms: Record<string, string> = {};
      termsResults.forEach(result => {
        if (result.status === 'fulfilled') result.value.forEach(item => {
          if (!item.termId) return;
          const termName = academicTermDisplay(item).name;
          terms[item.termId] = termName !== item.termCode && item.startDate && item.endDate ? termName : academicTermScopeLabel(item.termCode);
        });
      });
      setScopeRefs({ key: scopePairsKey, schools, terms });
    });
    return () => c.abort();
  }, [scopePairsKey]);
  const refMaps: { schools: Record<string, string>; terms: Record<string, string> } = scopeRefs.key === scopePairsKey ? scopeRefs : { schools: {}, terms: {} };
  const scope=useMemo<OperationsScope|null>(()=>assignment && grant?{schoolId:assignment.scope.schoolOrgId!,enterpriseId:assignment.scope.enterpriseOrgId!,termId:assignment.scope.termId!,contextId:assignment.id,mode:assignment.kind==='HR'?'hr':'mentor',permissions:grant.permissions,userId:me.userId}:null,[assignment,grant,me.userId]);
  return <div className="stack"><OperationsHeader actions={heading}><label>Phân công quản lý thực tập
    <select aria-label="Phân công quản lý thực tập" value={assignment?.id || ''} onChange={e=>choose(e.target.value)}>
      <option value="">Chọn phân công…</option>{usable.map(a=>{
        const schoolLabel = a.scope.schoolOrgId ? (refMaps.schools[a.scope.schoolOrgId] || orgNames[a.scope.schoolOrgId] || 'Trường tiếp nhận') : 'Theo phạm vi';
        const termLabel = refMaps.terms[a.scope.termId] || 'Kỳ thực tập hiện hành';
        return <option key={a.id} value={a.id}>{roleKindLabel(a.kind)} · {schoolLabel} · {termLabel}</option>;
      })}
    </select></label>{syncError&&<p role="alert">{syncError}</p>}{error && <p role="alert">{error}</p>}{!error && usable.length===0 && <p>Chưa có phân công HR hoặc Mentor còn hiệu lực.</p>}</OperationsHeader>
    {scope && <ScopeOperations key={assignment!.id+':'+assignment!.version} scope={scope} denied={denied}/>}</div>;
}

export function ScopeOperations({scope,denied,caseId,includePolicy=false,showQualityUnavailable=false}:{scope:OperationsScope;denied:()=>void;caseId?:string;includePolicy?:boolean;showQualityUnavailable?:boolean}) {
  const [evaluationDenied,setEvaluationDenied]=useState(false);
  const [selectedRow,setSelectedRow]=useState<DirectoryCase>();
  const selectedCase=caseId||selectedRow?.caseId;
  const [selectedEnterprise,setSelectedEnterprise]=useState(scope.enterpriseId);
  const casePanel=useRef<HTMLDivElement>(null);
  const school = scope.mode === 'school';
  const canPublish = scope.permissions.includes('t3:grades:publish');
  const canPolicy = scope.permissions.includes('t3:result_policy:manage');
  return <div className="stack t3-scope-operations operations-scope">{caseId?<details className="panel guide-toggle"><summary><GuideSummary icon="activity" title="Tổng quan toàn kỳ / phân công" hint="Số liệu tổng hợp của phạm vi đang xem" /></summary><p>Số liệu tổng hợp của phạm vi đang xem, không chỉ riêng hồ sơ bên dưới.</p><Dashboard scope={scope} denied={denied}/></details>:<Dashboard scope={scope} denied={denied}/>}
    {!caseId && <CaseDirectory scope={scope} denied={denied} onOpen={row=>{setSelectedRow(row);setSelectedEnterprise(row.enterpriseOrgId);}}/>}
    {caseId && <div ref={casePanel} style={{scrollMarginTop:120}}><CaseOperations key={caseId} scope={scope} initialCaseId={caseId} onDenied={denied}/></div>}
    {!caseId && selectedCase && <WorkflowDetailDialog key={selectedCase} className="operations-case-dialog" label="Quản lý hồ sơ thực tập" onClose={()=>setSelectedRow(undefined)}>
      <CaseOperations scope={scope} initialCaseId={selectedCase}
        schoolStudentLabel={selectedRow && selectedRow.caseId===selectedCase ? selectedRow.displayName || selectedRow.studentCode || undefined : undefined}
        onDenied={()=>{setSelectedRow(undefined);denied();}}
        onClose={()=>setSelectedRow(undefined)}/>
    </WorkflowDetailDialog>}
    {!school && <OperationsCalendar scope={scope} denied={denied}/>}
    {school && scope.permissions.includes('t3:enterprise_quality:school:write') && <EnterpriseQualityForm key={selectedEnterprise||'unselected'} scope={selectedEnterprise?{...scope,enterpriseId:selectedEnterprise}:scope} denied={denied} showUnavailable={showQualityUnavailable}/>}
    {school && includePolicy && (evaluationDenied || !(canPublish || canPolicy)
      ? <p className="panel" role="alert">Chưa có quyền quản lý đánh giá trong phạm vi này.</p>
      : <SchoolEvaluations schoolId={scope.schoolId} termId={scope.termId} denied={()=>setEvaluationDenied(true)}
        canPublish={canPublish} canPolicy={canPolicy}/>)}
  </div>;
}
function Dashboard({scope,denied}:{scope:OperationsScope;denied:()=>void}) {
  const [value,setValue]=useState<Summary|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0),[filter,setFilter]=useState(''),[cohort,setCohort]=useState('');
  useEffect(()=>{const c=new AbortController();setValue(null);setError('');
    const dashboard='/t3/'+scope.mode+'/dashboard?termId='+scope.termId;
    void workflowRead<Summary>(dashboard+(cohort?'&cohortId='+cohort:''),scope.contextId,c.signal).then(v=>{
    if(c.signal.aborted)return;
    if(!v.assignmentCounts || v.assignmentCounts.length!==5 || new Set(v.assignmentCounts.map(x=>x.state)).size!==5 || v.assignmentCounts.some(x=>!(x.state in stateLabels) || !Number.isSafeInteger(x.count) || x.count<0)
      || [v.cohortCount,v.caseCount,v.groupCount,v.mentorCount,v.lateAssignmentCount,v.pendingReviewCount].some(n=>!Number.isSafeInteger(n) || n<0)){denied();return;}setValue(v);
  }).catch(async e=>{
    if(c.signal.aborted)return;
    if(cohort && e instanceof ApiError && e.status===404 && e.errorCode==='RESOURCE_NOT_FOUND'){
      // A missing cohort and a revoked term deliberately share the same response.
      try {
        await workflowRead<Summary>(dashboard,scope.contextId,c.signal);
      } catch {
        if(!c.signal.aborted)denied();
        return;
      }
      if(!c.signal.aborted)setError('Không tìm thấy đợt trong phạm vi hiện tại. Hãy kiểm tra mã đợt hoặc bỏ lọc.');
    } else if(lost(e))denied();
    else setError(workflowError(e));
  });return ()=>c.abort();},[scope,revision,cohort]);
  useEffect(()=>{const check=()=>{if(!document.hidden)setRevision(n=>n+1);};window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);return ()=>{window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};},[]);
  const total=value?.assignmentCounts.reduce((n,x)=>n+x.count,0) || 0;
  return <section className="panel stack operations-dashboard"><header className="operations-panel-heading"><h2>Tiến độ thực tập</h2><button type="button" className="secondary" onClick={()=>setRevision(n=>n+1)}><Icon name="refresh" size={16} />Tải lại tiến độ</button></header>
    <form className="t3-inline-form operations-filter" onSubmit={e=>{e.preventDefault();setCohort(filter.trim().toLowerCase());}}>
      <label>Mã đợt cần lọc (không bắt buộc)<input value={filter} placeholder="Nhập mã đợt" onChange={e=>setFilter(e.target.value)}/></label>
      <button className="secondary" disabled={!!filter.trim() && !uuidPattern.test(filter.trim())}>Lọc tiến độ</button>
    </form>
    {error && <p role="alert">{error}</p>}{!value && !error && <p role="status">Đang tổng hợp tiến độ…</p>}
    {value && <><dl className="operations-kpis">{metricCards.map(({ field, label, icon, tone }) => <div key={field} data-tone={tone}>
        <dt><span className="operations-kpi-icon"><Icon name={icon} size={16} /></span><span>{label}</span></dt>
        <dd>{value[field].toLocaleString('vi-VN')}</dd>
      </div>)}</dl>
      <section className="operations-progress" aria-label="Phân bố tiến độ nhiệm vụ">
        <header className="operations-panel-heading"><h3>Tiến độ nhiệm vụ</h3><span>{total.toLocaleString('vi-VN')} nhiệm vụ</span></header>
        {value.assignmentCounts.map(row=><div className="operations-progress-row" key={row.state} data-state={row.state}>
          <span>{stateLabels[row.state]}</span><progress max={Math.max(total,1)} value={row.count} aria-label={stateLabels[row.state]}/><strong>{row.count.toLocaleString('vi-VN')}</strong>
        </div>)}
      </section></>}
  </section>;
}
