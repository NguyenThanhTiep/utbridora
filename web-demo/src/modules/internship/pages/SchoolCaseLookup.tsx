import { useEffect, useMemo, useState } from 'react';
import { GuideSummary } from '../../../ui/GuideSummary';
import { ApiError, type Grant } from '../../../api';
import { Icon, Notice } from '../../../components';
import { useOrganizationNames } from '../../useOrganizationNames';
import { workspacePermission } from '../access';
import type { CaseRef } from '../cases';
import { formatEntityShort } from '../displayLabels';
import { uuidPattern, validVersion } from '../workflow';
import { workflowRead } from '../workflow-api';
import { CaseStatus } from './CaseStatus';
import { ScopeOperations } from './OperationsPage';
import type { OperationsScope } from '../operations-types';
import { CaseDirectory } from './CaseDirectory';
import { academicTermDisplay, type AcademicTermReference } from '../../../ui/academicTerms';
import { workflowPages } from '../workflow-api';
import '../styles.css';

type Lookup = { caseId: string };

export function SchoolCaseLookup({ grants,userId,organizationId }: { grants: Grant[];userId:string;organizationId?:string }) {
  const orgNames = useOrganizationNames();
  const schoolIds = [...new Set(grants.flatMap(grant =>
    grant.role === 'SCHOOL_STAFF' && grant.organizationId && grant.permissions.includes(workspacePermission)
      ? [grant.organizationId] : []))];
  const [selectedSchool, setSelectedSchool] = useState('');
  const schoolId = organizationId || (schoolIds.includes(selectedSchool) ? selectedSchool : schoolIds[0]);
  if (!schoolId) return null;
  if (!schoolIds.includes(schoolId)) return <section className="panel"><p role="alert">Chưa có quyền theo dõi hồ sơ ở tổ chức đang chọn. Hãy chọn trường có quyền hiện hành.</p></section>;

  const schoolField = !organizationId && schoolIds.length > 1 && <label>Trường tra cứu<select value={schoolId}
      onChange={event => setSelectedSchool(event.target.value)}>
      {schoolIds.map(id => <option key={id} value={id}>{orgNames[id] || 'Trường ' + formatEntityShort(id)}</option>)}
    </select></label>;
  return <div className="stack t3-evaluations t3-pro-surface">
    <SchoolDirectory schoolField={schoolField} key={userId+':'+schoolId} schoolId={schoolId} userId={userId} permissions={grants.find(g=>g.role==='SCHOOL_STAFF' && g.organizationId===schoolId && g.permissions.includes(workspacePermission))!.permissions} />
  </div>;
}

function SchoolDirectory(props:{schoolField:React.ReactNode;schoolId:string;userId:string;permissions:string[]}) {
  const [terms,setTerms]=useState<(AcademicTermReference&{termId:string;schoolOrgId:string})[]>([]),[term,setTerm]=useState(''),[error,setError]=useState(''),[closed,setClosed]=useState(false);
  useEffect(()=>{const c=new AbortController();void workflowPages<AcademicTermReference&{termId:string;schoolOrgId:string}>('/terms?schoolOrgId='+props.schoolId,undefined,c.signal).then(v=>{
    if(c.signal.aborted)return;if(v.some(t=>t.schoolOrgId!==props.schoolId)){setClosed(true);return;}setTerms(v);if(v.length===1)setTerm(v[0].termId);
  }).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'Không tải được kỳ thực tập.');});return()=>c.abort();},[props.schoolId]);
  const scope=useMemo<OperationsScope>(()=>({mode:'school',schoolId:props.schoolId,termId:term,userId:props.userId,permissions:props.permissions}),[props.schoolId,term,props.userId,props.permissions]);
  return <><section className="panel stack"><h2>Theo dõi hồ sơ thực tập</h2><div className="case-directory-toolbar">{props.schoolField}<label>Kỳ theo dõi hồ sơ<select value={term} onChange={e=>setTerm(e.target.value)}><option value="">Chọn kỳ thực tập…</option>{terms.map(t=><option key={t.termId} value={t.termId}>{academicTermDisplay(t).name}</option>)}</select></label></div>{error&&<p role="alert">{error}</p>}</section>
    {closed?<p role="alert">Quyền truy cập đã thay đổi. Hãy tải lại trang để xác nhận phạm vi.</p>:term&&<CaseDirectory key={props.userId+':'+props.schoolId+':'+term} scope={scope} denied={()=>setClosed(true)}/>}
    <details className="guide-toggle"><summary><GuideSummary icon="search" title="Tra cứu nâng cao bằng mã hồ sơ" hint="Mở một hồ sơ thực tập bằng mã được cấp" /></summary><ScopedLookup {...props} schoolField={null}/></details></>;
}

function ScopedLookup({ schoolField,schoolId,userId,permissions }: { schoolField: React.ReactNode;schoolId: string;userId:string;permissions:string[] }) {
  const [input, setInput] = useState('');
  const [request, setRequest] = useState<Lookup | null>(null);
  const [response, setResponse] = useState<{ request: Lookup; value?: CaseRef; message?: string } | null>(null);
  const result = request && response?.request === request ? response : null;
  const caseId = input.trim().toLowerCase();
  const loading = !!request && !result;
  const [operations,setOperations]=useState<Lookup|null>(null);
  const termId=result?.value?.termId;
  const scope=useMemo<OperationsScope|null>(()=>termId ? {mode:'school',schoolId,termId,userId,permissions} : null,[schoolId,termId,userId,permissions]);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    void workflowRead<CaseRef>('/t3/cases/' + request.caseId, undefined, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value?.caseId !== request.caseId || value.schoolOrgId !== schoolId || !validVersion(value.version)) {
        setResponse({ request, message: 'Không thể xác nhận hồ sơ thuộc trường đang tra cứu.' });
        return;
      }
      setResponse({ request, value });
    }).catch(error => {
      if (controller.signal.aborted) return;
      const denied = error instanceof ApiError && [401, 403, 404].includes(error.status);
      setResponse({ request, message: denied
        ? 'Không tìm thấy hồ sơ trong phạm vi trường và kỳ bạn được ủy quyền.'
        : 'Không tải được hồ sơ thực tập. Vui lòng thử lại.' });
    });
    return () => controller.abort();
  }, [request, schoolId]);

  return <section className="panel stack t3-school-case-lookup" aria-label="Tra cứu hồ sơ nhà trường">
    <h2 className="t3-section-title"><Icon name="search" />Tra cứu hồ sơ nhà trường</h2>
    <form className="stack t3-case-search-form" onSubmit={event => {
      event.preventDefault();
      if (!loading && uuidPattern.test(caseId)) { setResponse(null); setRequest({ caseId }); }
    }}>
      {schoolField}
      <label>Mã hồ sơ thực tập<input value={input} onChange={event => {
        setInput(event.target.value); setRequest(null); setResponse(null);
      }} aria-describedby="school-case-help" /></label>
      <small id="school-case-help">Dùng mã hồ sơ được cấp. Máy chủ kiểm tra ủy quyền theo trường và kỳ.</small>
      <button disabled={!uuidPattern.test(caseId) || loading}>{request ? 'Tải lại hồ sơ' : 'Tra cứu hồ sơ'}</button>
    </form>
    {loading && <p role="status">Đang kiểm tra quyền truy cập hồ sơ…</p>}
    {result?.message && <Notice message={result.message} tone="error" />}
    {result?.value && <section className={operations===request ? "stack" : "stack t3-lookup-result"} aria-label="Thông tin hồ sơ">
      {operations!==request && <><h2>Trạng thái hồ sơ thực tập</h2>
      <CaseStatus value={result.value} /></>}
      {scope && (operations===request ? <ScopeOperations scope={scope} caseId={result.value.caseId} denied={()=>setResponse({request:result.request,message:'Quyền truy cập hồ sơ đã thay đổi.'})}/> :
        <button onClick={()=>setOperations(request)}>Mở quản lý hồ sơ và kỳ thực tập</button>)}
      {operations!==request && <details><summary>Mã vị trí và phạm vi</summary>
        <p>Mã tiếp nhận thực tập <code>{result.value.placementId}</code></p>
        <p>Mã trường <code>{result.value.schoolOrgId}</code></p>
        <p>Mã kỳ <code>{result.value.termId}</code></p>
        <p>Phiên bản {result.value.version}</p>
      </details>}
    </section>}
  </section>;
}
