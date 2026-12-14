import {MandateExecutionPicker,MandateExecutionSummary,emptyDirectPlan,type DirectPlan} from './MandateExecutionPicker';
import {PermissionPicker, type PermissionGroup} from '../../components/PermissionPicker';
import {PARTNER_MANDATE_PERMISSION_GROUPS,SCHOOL_MANDATE_PERMISSION_GROUPS,ENTERPRISE_MANDATE_PERMISSION_GROUPS,labelForPermission} from '../../permissions/catalog';
import {DateInput} from '../../ui/DateInput';
import {formatDateDMY,formatDateTimeDMY} from '../../ui/dateFormat';
import {RegistrationSignaturePanel} from './RegistrationSignature';
import {PagerNav} from '../../ui/PagerNav';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {api,apiBlob,ApiError,type Me} from '../../api';
import {useBrowserRouting} from '../../routing/BrowserRouting';
import {view} from '../../routing/routes';
import {Icon,permissionNames} from '../../components';
import {academicTermDisplay} from '../../ui/academicTerms';
import {SchoolTermFields,schoolTermDraft,schoolTermCode} from './SchoolTermFields';
import {canLeaveDemand} from '../cooperation/navigation';
import {SchoolSharingPolicyPanel} from '../cooperation/proposals/SchoolSharingPolicyPanel';
import './onboarding.css';
import './organization-operations.css';

export function OrganizationMemberAcceptance({id,version,token,clearToken,me}:{id:string;version:number;token:string;clearToken:()=>void;me:Me|null}){
  const [name,setName]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  async function respond(accept:boolean){setBusy(true);try{await api('/organization-member-invitations/'+id+(accept?'/accept':'/decline'),{method:'POST',body:JSON.stringify(accept?{token:me?null:token,displayName:me?null:name,newPassword:me?null:password,expectedVersion:version}:{token:me?null:token,expectedVersion:version})});setPassword('');clearToken();setDone(true);setMessage(accept?'Đã nhận lời. Hãy đăng nhập lại để tải quyền hiện hành.':'Đã từ chối lời mời.');}catch(e){setMessage(errorText(e));}finally{setBusy(false);}}
  return <main className="org-public"><section className="org-card org-form"><h1>Lời mời tham gia tổ chức</h1><p>Chỉ nhận lời khi bạn đồng ý tham gia với vai trò được mời. Lời mời không tự cấp tư cách đại diện hoặc quyền đọc hồ sơ sinh viên.</p>{message&&<p role="status">{message}</p>}{!done&&<form onSubmit={e=>{e.preventDefault();void respond(true);}}><fieldset disabled={busy}>{me?<p>Đang đăng nhập: {me.email}. Thông tin đăng nhập được giữ nguyên.</p>:<><label>Họ tên<input required minLength={2} maxLength={150} value={name} onChange={e=>setName(e.target.value)}/></label><label>Mật khẩu mới<input required type="password" minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label><small>Tối thiểu 12 ký tự, tối đa 72 byte UTF-8.</small></>}<div className="org-actions"><button disabled={!me&&!token}>Nhận lời và tham gia</button><button type="button" disabled={!me&&!token} onClick={()=>void respond(false)}>Từ chối</button></div></fieldset></form>}<a href="/dang-nhap">Đăng nhập</a><a href="/onboarding/member-invitations">Lời mời của tôi</a></section></main>;
}

export function OrganizationLifecycleWorkspace({me}:{me:Me}){
  const router=useBrowserRouting()!,route=router.route.kind==='workspace'?router.route:null,id=route?.orgId||'';const command=useCommand();
  const [org,setOrg]=useState<{id:string;name:string;type:string;status:string;version:number}|null>(null),[mandates,setMandates]=useState<Mandate[]>([]),[history,setHistory]=useState<{action:string;reason_code:string;decision_ref:string}[]>([]),[evidence,setEvidence]=useState<{id:string;action:string}[]>([]),[evidenceId,setEvidenceId]=useState(''),[reason,setReason]=useState(''),[ref,setRef]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[emergencies,setEmergencies]=useState<Emergency[]>([]);
  useEffect(()=>{let alive=true;if(!id)return;void Promise.all([api<{organization:typeof org;history:typeof history;evidenceEvents:typeof evidence}>('/admin/organizations/'+id+'/lifecycle'),api<Page<Mandate>>('/admin/organization-mandates?organizationId='+id)]).then(([r,m])=>{if(alive){setOrg(r.organization);setHistory(r.history);setEvidence(r.evidenceEvents||[]);setMandates(m.content);}}).catch(e=>{if(alive)setMessage(errorText(e));});void api<Page<Emergency>>('/admin/emergency-restrictions?size=100').then(r=>{if(alive)setEmergencies(r.content.filter(e=>e.targetId===id));}).catch(()=>{});return()=>{alive=false;};},[id,me.userId]);
  async function run(action:()=>Promise<void>){setBusy(true);try{await action();}catch(e){setMessage(errorText(e));}finally{setBusy(false);}}
  async function propose(action:string,targetId:string,payload:Record<string,unknown>,refs?:EvidenceRef[]){await run(async()=>{const r=await command<Decision>('/admin/sensitive-decisions',{plan:{action,targetId,payload},evidenceRefs:refs||[{referenceType:'AUDIT_EVENT',referenceId:evidenceId,entrySequence:null}],reason});router.go(view('organization-governance',{recordId:r.id}));});}
  if(!org)return <section className="org-page"><a href="/admin/organization-applications">Hồ sơ tổ chức</a><p role="status">{message||'Đang tải vòng đời tổ chức…'}</p></section>;
  return <section className="org-page"><a href="/admin/organization-applications">← Hồ sơ tổ chức</a><section className="org-card"><h2>{org.name}</h2><p>{org.status} · Phiên bản {org.version}</p><p>Khôi phục tổ chức phải qua hồ sơ RESTORE; quyền đã hết hạn hoặc bị thu hồi không tự phục hồi.</p></section>{message&&<p role="status">{message}</p>}<section className="org-card org-form"><h3>Căn cứ quyết định</h3><label>Sự kiện nghiệp vụ đã có<select required value={evidenceId} onChange={e=>setEvidenceId(e.target.value)}><option value="">Chọn căn cứ trong tổ chức…</option>{evidence.map(e=><option key={e.id} value={e.id}>{e.action}</option>)}</select></label><label>Lý do / căn cứ cụ thể<textarea maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><label>Tham chiếu quyết định<input maxLength={120} value={ref} onChange={e=>setRef(e.target.value)}/></label>{org.status==='VERIFIED'&&<button disabled={busy||!reason||!ref||!evidenceId} onClick={()=>void propose('SUSPEND_ORGANIZATION',id,{expectedVersion:org.version,reasonCode:'POLICY_VIOLATION',decisionRef:ref})}>Đề nghị đình chỉ — cần Admin thứ hai</button>}<h4>Tạm khóa khẩn cấp</h4><p>Chỉ áp dụng khi có căn cứ cụ thể về sự cố đang diễn ra và bạn được cấp khả năng khẩn cấp riêng. Một Admin khác phải rà lại trong 24 giờ.</p><button disabled={busy||!reason||!evidenceId} onClick={()=>{if(window.confirm('Áp tạm khóa khẩn cấp cho tổ chức này?'))void run(async()=>{const r=await command<Emergency>('/admin/emergency-restrictions',{targetType:'ORGANIZATION',targetId:id,expectedTargetVersion:org.version,reason,evidenceRefs:[{referenceType:'AUDIT_EVENT',referenceId:evidenceId,entrySequence:null}],affectedReviewCaseId:null});setEmergencies([...emergencies,r]);setMessage('Đã tạm khóa; chờ rà soát độc lập trong 24 giờ.');});}}>Áp tạm khóa khẩn cấp</button></section><section className="org-card"><h3>Đại diện và mandate</h3>{mandates.map(m=><article key={m.id}><p>{m.kind==='SCHOOL_PRIMARY'?'Đại diện nhà trường':'Đại diện doanh nghiệp'} · {m.state} · {m.effective?'Còn hiệu lực':'Không có hiệu lực hiện tại'}</p><p>Đến {new Date(m.validUntil).toLocaleDateString('vi-VN')}</p>{m.state==='ACTIVE'&&<button disabled={busy||!reason||!ref||!evidenceId} onClick={()=>void propose('REVOKE_PRIMARY_MANDATE',m.id,{expectedVersion:m.version,reasonCode:'AUTHORITY_WITHDRAWN',decisionRef:ref})}>Đề nghị thu hồi đại diện</button>}</article>)}</section>{emergencies.map(r=><section className="org-card" key={r.id}><h3>Tạm khóa: {r.restrictionState==='ACTIVE'?'Đang áp dụng':'Đã gỡ'}</h3><p>Rà soát: {r.reviewState} · Hạn {new Date(r.reviewDueAt).toLocaleString('vi-VN')}</p><button disabled={busy} onClick={()=>void run(async()=>{const full=await api<Emergency>('/admin/emergency-restrictions/'+r.id);setEmergencies(emergencies.map(e=>e.id===r.id?full:e));setMessage(full.reason);})}>Mở căn cứ tạm khóa</button>{r.appliedBy!==me.userId&&r.restrictionState==='ACTIVE'&&<button disabled={busy||!reason} onClick={()=>void run(async()=>{const full=await command<Emergency>('/admin/emergency-restrictions/'+r.id+'/review',{expectedVersion:r.version,conclusion:'CONFIRM_RESTRICTION',reason});setEmergencies(emergencies.map(e=>e.id===r.id?full:e));setMessage('Đã ghi kết luận rà. Tạm khóa vẫn giữ đến khi có quyết định gỡ hợp lệ.');})}>Ghi kết luận rà độc lập</button>}{r.restrictionState==='ACTIVE'&&<button disabled={busy||!reason||!evidenceId} onClick={()=>void propose('LIFT_EMERGENCY_RESTRICTION',r.id,{expectedVersion:r.version,reason})}>Đề nghị gỡ tạm khóa — hai Admin</button>}</section>)}<section className="org-card"><h3>Lịch sử vòng đời</h3>{history.length?history.map((h,i)=><p key={i}>{h.action} · {h.reason_code} · {h.decision_ref}</p>):<p>Chưa có thay đổi đình chỉ / khôi phục.</p>}</section></section>;
}

type Page<T>={content:T[];page:number;totalPages:number;totalElements:number};
type Data={registeredName:string;identityKey:{namespace:string;code:string};address:string;contactName:string;contactEmail:string;contactPhone:string;representativeBasis:string;evidence:{fileId:string;category:string}[];policyVersion:string};
type Application={id:string;purpose:string;organizationType:string;ownerUserId:string;nomineeUserId:string|null;targetOrganizationId:string|null;version:number;submissionNo:number;state:string;data:Data};
type Check={code:string;result:string;sourceReference:string;checkedAt:string};
type Detail={application:Application;checks:Check[];internalNote:string;targetOrganizationVersion:number|null};
type Mandate=Partial<DirectPlan>&{directConfigured?:boolean;subjectDisplayName?:string;subjectEmail?:string;organizationName?:string;id:string;organizationId:string;subjectUserId:string;kind:string;state:string;version:number;validFrom:string;validUntil:string;effective:boolean;permissionCeiling:string[];profileFieldCeiling:string[]};
type Term={id:string;schoolOrgId:string;termCode:string;startDate:string;endDate:string;status:string;version:number};
type Entry={kind:string;code:string;name:string;majorCodes:string[];status:string};
type Catalog={catalogVersion:string|null;entries:Entry[]};
type Invite={id:string;organizationId:string;role:string;state:string;version:number;expiresAt:string};
type Member={userId:string;displayName:string;role:string;membershipId:string;active:boolean;canRevoke:boolean};
type Nomination={applicationId:string;organizationName:string;applicantDisplayName:string;accepted:boolean|null;version:number};
type Decision={mandateTarget?:{organizationId:string;organizationName:string;subjectUserId:string;permissionCeiling:string[];profileFieldCeiling:string[];directPermissionCodes?:string[];directProfileReadFields?:string[];directScope?:DirectPlan['directScope'];validFrom:string;validUntil:string};id:string;action:string;targetId:string;state:string;version:number;snapshotSha256:string;makerUserId:string;reason:string;evidenceRefs:EvidenceRef[];plan:{action:string;targetId:string;payload:Record<string,unknown>};expiresAt:string};
type Emergency={id:string;targetType:string;targetId:string;version:number;restrictionState:string;reviewState:string;appliedBy:string;reviewDueAt:string;reason:string;evidenceRefs:EvidenceRef[]};
type EvidenceRef={referenceType:'FILE'|'AUDIT_EVENT';referenceId:string;entrySequence:null};
const fieldNames:Record<string,string>={displayName:'Họ tên',studentCode:'Mã sinh viên',majorCode:'Ngành học',skills:'Kỹ năng',projects:'Dự án',certificates:'Chứng chỉ',cv:'CV',evidence:'Minh chứng',email:'Email',phone:'Điện thoại'};
function MandateSummary({plan}:{plan:unknown}) {
  const p=plan as {validFrom:string;validUntil:string;schoolPermissionCeiling:string[];partnerPermissionCeiling?:string[];enterprisePermissionCeiling?:string[];profileFieldCeiling:string[];revokePreviousMembership:boolean}&Partial<DirectPlan>;
  return <section><h4>Phương án đại diện</h4><p>Từ {formatDateTimeDMY(p.validFrom)} đến {formatDateTimeDMY(p.validUntil)}.</p>
    <MandateExecutionSummary plan={p}/><p>Quyền được phép giao tiếp cho cán bộ: {p.schoolPermissionCeiling.map(labelForPermission).join(', ')||'Không có quyền học vụ theo kỳ'}.</p>
    <p>Quyền đối tác: {(p.partnerPermissionCeiling||[]).map(labelForPermission).join(', ')||'Không cấp thêm'}.</p>
    <p>Giới hạn được giao tiếp trong tuyển chọn và dự án: {(p.enterprisePermissionCeiling||[]).map(labelForPermission).join(', ')||'Không cấp thêm'}.</p>
    <p>Trường dữ liệu được phân công: {p.profileFieldCeiling.map(f=>fieldNames[f]||f).join(', ')||'Không cấp quyền đọc hồ sơ sinh viên'}.</p>
    <p>{p.revokePreviousMembership?'Có yêu cầu thu hồi membership cũ khi đủ điều kiện.':'Giữ membership cũ; mandate cũ vẫn bị thay thế theo quyết định.'}</p>
  </section>;
}
function MandateChangeSummary({decision}:{decision:Decision}) {
  const target=decision.mandateTarget;
  const codes=decision.plan.payload.permissionCodes as string[]||[];
  const fields=decision.plan.payload.profileReadFields as string[]||[];
  const previous=target?.permissionCeiling||[];
  const replace=decision.action==='AMEND_MANDATE_PERMISSIONS';
  const next=replace?codes:[...new Set([...previous,...codes])];
  const removed=previous.filter(code=>!next.includes(code));
  const added=next.filter(code=>!previous.includes(code));
  return <section aria-label="Đối chiếu quyền đại diện"><h4>Đối chiếu trước và sau quyết định</h4>
    {target&&<><p>Tổ chức: {target.organizationName} · Người đại diện: {target.subjectUserId}</p><p>Thời hạn giữ nguyên: {formatDateTimeDMY(target.validFrom)} — {formatDateTimeDMY(target.validUntil)}</p></>}
    <p>Bổ sung: {added.map(labelForPermission).join(', ')||'Không có'}</p><p>Thu hẹp: {removed.map(labelForPermission).join(', ')||'Không có'}</p>
    <MandateExecutionSummary plan={decision.plan.payload as Partial<DirectPlan>}/><p>Quyền trực tiếp trước quyết định: {target?.directPermissionCodes?.map(labelForPermission).join(', ')||'Chưa cấu hình quyền trực tiếp mới'}.</p><p>Trường hồ sơ sau quyết định: {(replace?fields:[...new Set([...(target?.profileFieldCeiling||[]),...fields])]).map(field=>fieldNames[field]||field).join(', ')||'Không có'}</p>
    {replace&&<p>Thay toàn bộ tập quyền được chọn. Phân công cấp dưới vượt trần mới sẽ không còn hiệu lực tương ứng; người trong tổ chức cần đăng nhập lại. Không đổi đại diện, thời hạn hoặc dữ liệu lịch sử.</p>}
  </section>;
}
const labels:Record<string,string>={SUBMITTED:'Chờ duyệt',NEEDS_CHANGES:'Cần bổ sung',APPROVED:'Đã duyệt',REJECTED:'Từ chối',DRAFT:'Bản nháp',WITHDRAWN:'Đã rút',EXPIRED:'Hết hạn',IDENTITY_MATCH:'Định danh và pháp danh khớp',REPRESENTATIVE_AUTHORITY:'Có căn cứ đại diện',CONTACT_CONFIRMED:'Đã xác nhận liên hệ',EVIDENCE_CLEAN:'Minh chứng hợp lệ và đã quét sạch',DUPLICATE_RESOLVED:'Đã kiểm tra trùng tổ chức',RESTORE_REMEDIATED:'Đã khắc phục nguyên nhân đình chỉ',REGISTRATION:'Đăng ký tổ chức',REPRESENTATIVE_AUTHORITY_FILE:'Thẩm quyền đại diện',PROPOSED:'Chờ Admin thứ hai',APPLIED:'Đã áp dụng',STALE:'Căn cứ đã thay đổi — lập đề nghị mới',DECLINED:'Không chấp thuận',CANCELLED:'Đã hủy',ACTIVE:'Đang hoạt động',CLOSED:'Đã đóng',PASS:'Đạt',FAIL:'Không đạt',NOT_APPLICABLE:'Không áp dụng'};
const dependencyNames:Record<string,string>={imports:'Đợt nhập sinh viên',cases:'Hồ sơ thực tập',placements:'Lượt thực tập',cooperations:'Hợp tác',proposals:'Đề cử',invitations:'Lời mời'};
const errorText=(e:unknown)=>e instanceof ApiError?`${e.message}${e.errorCode?' ('+e.errorCode+')':''}${e.errorCode==='TERM_HAS_DEPENDENCIES'?' · '+e.fieldErrors.map(f=>(dependencyNames[f.field]||f.field)+': '+f.message).join('; '):''}`:'Không thể xử lý. Hãy thử lại.';
function useDirtyGuard(dirty:boolean){useEffect(()=>{if(!dirty)return;const before=(e:BeforeUnloadEvent)=>e.preventDefault();const leave=(e:Event)=>{if(!e.defaultPrevented&&!window.confirm('Bạn có thay đổi chưa lưu. Rời màn hình này?'))e.preventDefault();};window.addEventListener('beforeunload',before);window.addEventListener('demand-before-leave',leave);return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('demand-before-leave',leave);};},[dirty]);}
function useCommand(){const keys=useRef(new Map<string,string>());return <T,>(path:string,body:unknown,method='POST')=>{const signature=path+method+JSON.stringify(body);let key=keys.current.get(signature);if(!key){key=crypto.randomUUID();keys.current.set(signature,key);}return api<T>(path,{method,headers:{'Idempotency-Key':key},body:JSON.stringify(body)});};}
function Pager({page,pages,setPage}:{page:number;pages:number;setPage:(n:number)=>void}){return pages>1?<PagerNav page={page} totalPages={pages} onChange={setPage} summary={<>Trang {page+1} / {pages}</>}/>:null;}
const readinessNames: Record<string, string> = {
  ORGANIZATION_NOT_VERIFIED: 'Tổ chức chưa hoạt động hoặc đang bị hạn chế',
  REPRESENTATIVE_MISSING: 'Chưa có quyền đại diện',
  MANDATE_EXPIRED: 'Quyền đại diện đã hết hiệu lực',
  TERM_MISSING: 'Chưa có kỳ thực tập đang hoạt động',
  CATALOG_MISSING: 'Chưa có danh mục học vụ hợp lệ',
  DELEGATION_MISSING: 'Chưa phân công cán bộ',
  SCHOOL_VERIFICATION_MISSING: 'Chưa được nhà trường xác minh',
};
function ReadinessPanel({ organizationId, onBlocked }: { organizationId: string; onBlocked: () => void }) {
  const blockedCallback = useRef(onBlocked);
  blockedCallback.current = onBlocked;
  const [missing, setMissing] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const load = () => api<{ missing: string[] }>('/onboarding/organizations/' + organizationId + '/readiness')
      .then(result => {
        if (!alive) return;
        setMissing(result.missing);
        setError('');
        if (result.missing.some(code => ['ORGANIZATION_NOT_VERIFIED', 'REPRESENTATIVE_MISSING', 'MANDATE_EXPIRED'].includes(code))) {
          blockedCallback.current();
        }
      })
      .catch(cause => {
        if (!alive) return;
        setMissing(null);
        setError(errorText(cause));
        if (cause instanceof ApiError && [403, 404].includes(cause.status)) blockedCallback.current();
      });
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => { alive = false; clearInterval(timer); };
  }, [organizationId]);

  if (!error && missing?.length === 0) return null;

  return <section className="org-operations-readiness">
    <Icon name={error ? 'alert' : 'info'} size={19} />
    <div>
      <h3>Các bước cần hoàn tất</h3>
      {error ? <p role="alert">{error}</p> : missing === null ? <p role="status">Đang kiểm tra trạng thái thiết lập…</p>
        : !!missing.length && <ul>{missing.map(code => <li key={code}>{readinessNames[code] || code}</li>)}</ul>}
    </div>
  </section>;
}
async function download(fileId:string,context?:{type:string;id:string}){const blob=await apiBlob('/files/'+fileId+'/content'+(context?'?reviewContextType='+context.type+'&reviewContextId='+context.id:''));const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='minh-chung';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

const partnerMandatePermissions = Object.fromEntries(PARTNER_MANDATE_PERMISSION_GROUPS.flatMap(g=>g.options.map(p=>[p.code,p.label])));
const schoolMandatePermissions = Object.fromEntries(SCHOOL_MANDATE_PERMISSION_GROUPS.flatMap(g=>g.options.map(p=>[p.code,p.label])));

const profileReadPermission = 'student_profile:school:read';

const mandatePermissionName = (code: string) => (partnerMandatePermissions as Record<string, string>)[code] || permissionNames[code] || code;

const decisionNames: Record<string, string> = {
  APPLICATION_DECISION: 'Duyệt thay đổi / khôi phục',
  SUSPEND_ORGANIZATION: 'Đình chỉ tổ chức',
  REVOKE_PRIMARY_MANDATE: 'Thu hồi đại diện',
  ADD_MANDATE_PERMISSIONS: 'Bổ sung quyền đại diện',
  AMEND_MANDATE_PERMISSIONS: 'Điều chỉnh và thu hẹp quyền đại diện',
  LIFT_EMERGENCY_RESTRICTION: 'Gỡ tạm khóa khẩn cấp',
};

const mandateEvidenceNames: Record<string, string> = {
  ORG_MANDATE_GRANTED: 'Cấp quyền đại diện',
  ORG_MANDATE_REVOKED: 'Thu hồi quyền đại diện',
  ORG_MANDATE_PERMISSIONS_AMENDED: 'Điều chỉnh quyền đại diện',
  ORG_APPLICATION_DECIDED: 'Quyết định xét duyệt hồ sơ',
  ORG_STATUS_CHANGED: 'Thay đổi trạng thái tổ chức',
};

function MandatePermissionSupplement({organizationId}: {organizationId: string}) {
  const router = useBrowserRouting()!;
  const command = useCommand();
  const [open, setOpen] = useState(false);
  const [mode,setMode]=useState<'ADD'|'REPLACE'>('ADD');
  const [direct,setDirect]=useState<DirectPlan>(emptyDirectPlan);
  const [mandate, setMandate] = useState<Mandate | null>(null);
  const [events, setEvents] = useState<{id: string; action: string}[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [fields, setFields] = useState<string[]>([]);
  const [evidenceId, setEvidenceId] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const options = {signal: controller.signal};
    setLoading(true);
    setError('');
    setMandate(null);
    setMode('ADD');
    setPermissions([]);
    setFields([]);
    setEvidenceId('');
    void Promise.all([
      api<Page<Mandate>>('/admin/organization-mandates?size=100&organizationId='+organizationId, options),
      api<{evidenceEvents: {id: string; action: string}[]}>('/admin/organizations/'+organizationId+'/lifecycle', options),
    ]).then(([mandates, lifecycle]) => {
      if (controller.signal.aborted) return;
      const active = mandates.content.filter(item => item.effective);
      setMandate(active.length === 1 ? active[0] : null);
      const current=active.length===1?active[0]:null;setDirect({directPermissionCodes:current?.directPermissionCodes||[],directProfileReadFields:current?.directProfileReadFields||[],directScope:current?.directScope||'NONE'});
      setEvents(lifecycle.evidenceEvents);
    }).catch(e => {
      if (!controller.signal.aborted) setError(errorText(e));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [open, organizationId, reload]);

  const available = [
    ...Object.keys(partnerMandatePermissions),
    ...(mandate?.kind === 'SCHOOL_PRIMARY' ? Object.keys(schoolMandatePermissions) : ENTERPRISE_MANDATE_PERMISSION_GROUPS.flatMap(g=>g.options.map(p=>p.code))),
  ].filter(code => !mandate?.permissionCeiling.includes(code));
  const groups:PermissionGroup[]=[...PARTNER_MANDATE_PERMISSION_GROUPS,...(mandate?.kind==='SCHOOL_PRIMARY'?SCHOOL_MANDATE_PERMISSION_GROUPS:ENTERPRISE_MANDATE_PERMISSION_GROUPS)];
  const known=groups.flatMap(g=>g.options.map(p=>p.code));
  const legacy=(mandate?.permissionCeiling||[]).filter(code=>!known.includes(code));
  if(mode==='REPLACE'&&legacy.length)groups.push({id:'existing',label:'Quyền hiện có khác',description:'Chỉ giữ hoặc bỏ quyền hiện có, không thêm mã mới ngoài danh mục.',options:legacy.map(code=>({code,label:permissionNames[code]||code}))});
  const selectedGroups=mode==='REPLACE'?groups:groups.map(g=>({...g,options:g.options.filter(p=>available.includes(p.code))})).filter(g=>g.options.length);
  const addingProfile = permissions.includes(profileReadPermission);
  const profileAllowed = addingProfile || mode==='ADD'&&!!mandate?.permissionCeiling.includes(profileReadPermission);
  const availableFields = Object.keys(fieldNames).filter(field => mode==='REPLACE'||!mandate?.profileFieldCeiling.includes(field));
  const directChanged=!mandate?.directConfigured||JSON.stringify([...direct.directPermissionCodes].sort())!==JSON.stringify([...(mandate?.directPermissionCodes||[])].sort())||JSON.stringify([...direct.directProfileReadFields].sort())!==JSON.stringify([...(mandate?.directProfileReadFields||[])].sort())||direct.directScope!==(mandate?.directScope||'NONE');
  const canSupplement = mode==='REPLACE'||available.length > 0 || profileAllowed && availableFields.length > 0;
  const valid = !!mandate && !!evidenceId && !!reason.trim() && !!reference.trim()
    && (!direct.directPermissionCodes.length||direct.directScope!=='NONE') && (!direct.directPermissionCodes.includes(profileReadPermission)||direct.directProfileReadFields.length>0)
    && (mode==='REPLACE' ? directChanged||JSON.stringify([...permissions].sort())!==JSON.stringify([...(mandate?.permissionCeiling||[])].sort())||JSON.stringify([...fields].sort())!==JSON.stringify([...(mandate?.profileFieldCeiling||[])].sort()) : permissions.length > 0 || fields.length > 0) && (!addingProfile || fields.length > 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!mandate || !valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const proposal = await command<Decision>('/admin/sensitive-decisions', {
        plan: {action: mode==='REPLACE'?'AMEND_MANDATE_PERMISSIONS':'ADD_MANDATE_PERMISSIONS', targetId: mandate.id, payload: {
          expectedVersion: mandate.version, permissionCodes: permissions, profileReadFields: fields,...(mode==='REPLACE'?direct:{}),
          decisionRef: reference.trim(),
        }},
        reason: reason.trim(),
        evidenceRefs: [{referenceType: 'AUDIT_EVENT', referenceId: evidenceId, entrySequence: null}],
      });
      router.go(view('organization-governance', {recordId: proposal.id}));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return <section className="org-card org-form">
    <h3>Quyền đại diện: trực tiếp thực hiện và được giao tiếp</h3>
    <p>Bổ sung hoặc thu hẹp chỉ có hiệu lực sau khi một Admin khác xác nhận. Không đổi người đại diện hay thời hạn.</p>
    {!open && <button type="button" onClick={() => setOpen(true)}>Mở quyền đại diện hiện hành</button>}
    {open && <>
      {error && <p role="alert" className="org-error">{error}</p>}
      {loading && <p role="status">Đang tải quyền đại diện…</p>}
      {!loading && !mandate && !error && <p>Chức năng này cần một quyền đại diện chính đang có hiệu lực.</p>}
      {!loading && <button type="button" className="secondary" disabled={busy} onClick={() => setReload(value => value+1)}>Tải lại quyền hiện hành</button>}
      {mandate&&<label>Hình thức điều chỉnh<select value={mode} disabled={busy} onChange={e=>{const replace=e.target.value==='REPLACE';setMode(replace?'REPLACE':'ADD');setPermissions(replace?[...mandate.permissionCeiling]:[]);setFields(replace?[...mandate.profileFieldCeiling]:[]);}}><option value="ADD">Bổ sung quyền</option><option value="REPLACE">Điều chỉnh quyền trực tiếp / giao tiếp / thu hẹp</option></select></label>}
      {mandate && !canSupplement && <p>Quyền đại diện đã có đủ các tùy chọn có thể bổ sung.</p>}
      {mandate && canSupplement && events.length === 0 && <p>Cần có sự kiện xét duyệt hoặc cấp quyền đã ghi nhận để làm căn cứ.</p>}
      {mandate && canSupplement && events.length > 0 && <form className="org-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="mandate-execution-summary"><h4>{mandate.subjectDisplayName||'Người đại diện'}</h4><p>{mandate.subjectEmail||mandate.subjectUserId}</p><p>{mandate.organizationName||mandate.organizationId} · Có hiệu lực đến {formatDateDMY(mandate.validUntil)}</p></div>
          <p>Quyền hiện hành: {mandate.permissionCeiling.map(mandatePermissionName).join(', ') || 'Chưa có quyền bổ sung.'}</p>
          <p>Phạm vi: {mandate.organizationId} · Từ {formatDateTimeDMY(mandate.validFrom)} đến {formatDateTimeDMY(mandate.validUntil)}.</p>
          {mode==='REPLACE'&&<MandateExecutionPicker school={mandate.kind==='SCHOOL_PRIMARY'} value={direct} onChange={setDirect}/>}<p><strong>02 · QUYỀN ĐƯỢC PHÉP GIAO TIẾP</strong> — thay đổi phần này không tự cấp quyền trực tiếp cho đại diện.</p><PermissionPicker groups={selectedGroups} value={permissions} onChange={next=>{setPermissions(next);if(!next.includes(profileReadPermission)&&mode==='REPLACE')setFields([]);}} label={mode==='REPLACE'?'Toàn bộ quyền sau điều chỉnh':'Quyền cần bổ sung'}/>
          {mode==='REPLACE'&&<p role="note">Bỏ chọn quyền sẽ thu hẹp trần của các phân công cấp dưới. Không tự sửa dữ liệu lịch sử, không tự mở quyền cho tài khoản cũ.</p>}
          {profileAllowed && availableFields.length > 0 && <fieldset>
            <legend>Trường hồ sơ sinh viên được phép phân công thêm</legend>
            {availableFields.map(field => <label key={field}>
              <input type="checkbox" checked={fields.includes(field)} onChange={event => {
                const checked = event.target.checked;
                setFields(current => checked ? [...current, field] : current.filter(item => item !== field));
              }}/>{fieldNames[field]}
            </label>)}
            {addingProfile && fields.length === 0 && <small>Chọn ít nhất một trường để bổ sung quyền đọc hồ sơ.</small>}
          </fieldset>}
          <label>Căn cứ đã ghi nhận<select required value={evidenceId} onChange={event => setEvidenceId(event.target.value)}>
            <option value="">Chọn sự kiện của tổ chức</option>
            {events.map(item => <option key={item.id} value={item.id}>{mandateEvidenceNames[item.action] || item.action} · {item.id.slice(-8)}</option>)}
          </select></label>
          <label>Tham chiếu quyết định<input required maxLength={120} value={reference} onChange={event => setReference(event.target.value)}/></label>
          <label>Lý do bổ sung<textarea required maxLength={1000} value={reason} onChange={event => setReason(event.target.value)}/></label>
          <button disabled={!valid || busy}>Gửi đề nghị cho Admin thứ hai</button>
        </fieldset>
      </form>}
    </>}
  </section>;
}

export function OrganizationReviewWorkspace({me,permissions=new Set<string>()}:{me:Me;permissions?:ReadonlySet<string>}){
  const router=useBrowserRouting()!,route=router.route.kind==='workspace'?router.route:null,id=route?.recordId;
  const [state,setState]=useState('SUBMITTED'),[page,setPage]=useState(0),[items,setItems]=useState<Page<Application>|null>(null),[error,setError]=useState('');
  useEffect(()=>{let alive=true;setItems(null);setError('');void api<Page<Application>>('/admin/organization-applications?size=25&page='+page+(state?'&state='+state:'')).then(r=>{if(alive)setItems(r);}).catch(e=>{if(alive)setError(errorText(e));});return()=>{alive=false;};},[page,state,id,me.userId]);
  if(id)return <ReviewEditor key={me.userId+id} id={id} permissions={permissions}/>;
  return <section className="org-page"><div className="org-actions"><div><h2>Hồ sơ cần xét duyệt</h2><p>Kiểm tra bản nộp và căn cứ độc lập trước khi cấp quyền.</p></div><a href="/admin/sensitive-decisions">Đề nghị cần hai Admin</a></div><label>Trạng thái<select value={state} onChange={e=>{setState(e.target.value);setPage(0);}}>{['SUBMITTED','NEEDS_CHANGES','APPROVED','REJECTED',''].map(s=><option key={s} value={s}>{labels[s]||'Tất cả'}</option>)}</select></label>{error&&<p role="alert" className="org-error">{error}</p>}{!items&&!error&&<p role="status">Đang tải hàng đợi…</p>}{items?.content.length===0&&<p>Không có hồ sơ phù hợp trong phạm vi xét duyệt của bạn.</p>}{items?.content.map(a=><article className="org-card" key={a.id}><div className="org-actions"><div><h3><a href={'/admin/organization-applications/'+a.id}>{a.data.registeredName}</a></h3><p>{a.organizationType==='UNIVERSITY'?'Nhà trường':'Doanh nghiệp'} · {labels[a.state]} · Bản nộp {a.submissionNo}</p></div><button onClick={()=>router.go(view('organization-review',{recordId:a.id}))}>Mở hồ sơ</button></div><p>{a.data.identityKey.code} · {a.data.policyVersion}</p></article>)}{items&&<Pager page={page} pages={items.totalPages} setPage={setPage}/>}</section>;
}
function ReviewEditor({id,permissions}:{id:string;permissions:ReadonlySet<string>}){
  const command=useCommand();const [detail,setDetail]=useState<Detail|null>(null),[checks,setChecks]=useState<Check[]>([]),[note,setNote]=useState(''),[resolved,setResolved]=useState(''),[orgVersion,setOrgVersion]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[decision,setDecision]=useState('APPROVE'),[reason,setReason]=useState('EVIDENCE_ACCEPTED'),[ref,setRef]=useState(''),[missing,setMissing]=useState<string[]>([]),[days,setDays]=useState(180),[ceiling,setCeiling]=useState<string[]>([]),[partnerCeiling,setPartnerCeiling]=useState<string[]>([]),[enterpriseCeiling,setEnterpriseCeiling]=useState<string[]>([]),[partnerPlanDirty,setPartnerPlanDirty]=useState(false),[mask,setMask]=useState<string[]>([]),[revokeOld,setRevokeOld]=useState(false),[proposalReason,setProposalReason]=useState('');
  const [direct,setDirect]=useState<DirectPlan>(emptyDirectPlan);
  const mandateStart=useRef(new Date(Date.now()-1000).toISOString());
  const mounted=useRef(true),loadGeneration=useRef(0);const load=async()=>{const generation=++loadGeneration.current;const r=await api<Detail>('/admin/organization-applications/'+id);if(!mounted.current||generation!==loadGeneration.current)return;setDetail(r);setChecks(['IDENTITY_MATCH','REPRESENTATIVE_AUTHORITY','CONTACT_CONFIRMED','EVIDENCE_CLEAN','DUPLICATE_RESOLVED',...(r.application.purpose==='RESTORE'?['RESTORE_REMEDIATED']:[])].map(code=>r.checks.find(c=>c.code===code)||{code,result:'FAIL',sourceReference:'',checkedAt:new Date().toISOString()}));setNote(r.internalNote);setResolved(r.application.targetOrganizationId||'');setOrgVersion(r.targetOrganizationVersion?.toString()||'');setDirty(false);setPartnerPlanDirty(false);};
  useEffect(()=>{setPartnerCeiling([]);mounted.current=true;void load().catch(e=>setMessage(errorText(e)));return()=>{mounted.current=false;++loadGeneration.current;};},[id]);
  useEffect(()=>{if(!dirty&&!partnerPlanDirty)return;const before=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before);},[dirty,partnerPlanDirty]);
  async function run(action:()=>Promise<void>){setBusy(true);setMessage('');try{await action();}catch(e){setMessage(errorText(e)+(e instanceof ApiError&&e.status===409?' · Nội dung nhập được giữ. Tải lại dữ liệu trước khi thử tiếp.':''));if(e instanceof ApiError&&[403,404].includes(e.status))setDetail(null);}finally{setBusy(false);}}
  if(!detail)return <section className="org-page"><a href="/admin/organization-applications">← Hàng đợi</a><p role={message?'alert':'status'}>{message||'Đang tải hồ sơ…'}</p></section>;
  const a=detail.application,editable=a.state==='SUBMITTED',needsMandate=['NEW_ORGANIZATION','JOIN_REPRESENTATIVE','CHANGE_REPRESENTATIVE'].includes(a.purpose),sensitive=['CHANGE_REPRESENTATIVE','CHANGE_IDENTITY','RESTORE'].includes(a.purpose)&&decision==='APPROVE';
  async function saveReview(e:FormEvent){e.preventDefault();await run(async()=>{const r=await command<Detail>('/admin/organization-applications/'+id+'/review',{expectedVersion:a.version,resolvedOrganizationId:resolved||null,expectedOrganizationVersion:orgVersion?Number(orgVersion):null,checks,internalNote:note},'PATCH');setDetail(r);setDirty(false);setMessage('Đã lưu checklist trên bản nộp hiện tại.');});}
  async function decide(e:FormEvent){e.preventDefault();await run(async()=>{const payload={expectedVersion:a.version,submissionNo:a.submissionNo,expectedOrganizationVersion:detail!.targetOrganizationVersion,decision,decisionRef:ref,reasonCode:reason,missingFields:missing,mandatePlan:decision==='APPROVE'&&needsMandate?{validFrom:mandateStart.current,validUntil:new Date(Date.parse(mandateStart.current)+days*86400000).toISOString(),partnerPermissionCeiling:partnerCeiling,enterprisePermissionCeiling:a.organizationType==='ENTERPRISE'?enterpriseCeiling:[],...direct,schoolPermissionCeiling:a.organizationType==='UNIVERSITY'?ceiling:[],profileFieldCeiling:a.organizationType==='UNIVERSITY'?mask:[],revokePreviousMembership:revokeOld}:null};if(sensitive){const p=await command<Decision>('/admin/sensitive-decisions',{plan:{action:'APPLICATION_DECISION',targetId:id,payload},evidenceRefs:a.data.evidence.map(e=>({referenceType:'FILE',referenceId:e.fileId,entrySequence:null})),reason:proposalReason});setMessage('Đã lập đề nghị. Chờ một Admin độc lập xem căn cứ và xác nhận.');window.location.assign('/admin/sensitive-decisions/'+p.id);}else {await command('/admin/organization-applications/'+id+'/decision',payload);await load();setMessage(decision==='APPROVE'?'Đã duyệt và cấp quyền trong cùng giao dịch. Người nhận cần đăng nhập lại.':'Đã ghi quyết định và xếp hàng thông báo.');}});}
  return <section className="org-page"><div className="org-actions"><a href="/admin/organization-applications">← Hàng đợi xét duyệt</a><button disabled={busy} onClick={()=>{if(!dirty||window.confirm('Tải lại sẽ bỏ thay đổi checklist chưa lưu.'))void run(load);}}>Tải lại hồ sơ</button></div>{message&&<p role="status" className="org-message">{message}</p>}<section className="org-card"><p className="org-muted">{a.organizationType==='UNIVERSITY'?'NHÀ TRƯỜNG':'DOANH NGHIỆP'} · {a.purpose}</p><h2>{a.data.registeredName}</h2><p>{labels[a.state]} · Bản nộp {a.submissionNo} · Phiên bản {a.version}</p><dl className="org-facts"><dt>Mã định danh</dt><dd>{a.data.identityKey.code}</dd><dt>Địa chỉ</dt><dd>{a.data.address}</dd><dt>Liên hệ</dt><dd>{a.data.contactName} · {a.data.contactEmail} · {a.data.contactPhone}</dd><dt>Căn cứ đại diện</dt><dd>{a.data.representativeBasis}</dd><dt>Chính sách</dt><dd>{a.data.policyVersion}</dd></dl><p className="org-muted">Kích hoạt tổ chức trên UTBridora được xét riêng với việc nhà trường chấp thuận doanh nghiệp và sự đồng ý chia sẻ dữ liệu của sinh viên.</p></section>{a.state==='APPROVED'&&a.targetOrganizationId&&permissions.has('organization:sensitive:propose')&&permissions.has(a.organizationType==='UNIVERSITY'?'school:mandate:admin:manage':'organization:mandate:admin:manage')&&<MandatePermissionSupplement key={a.targetOrganizationId} organizationId={a.targetOrganizationId}/>}<section className="org-card"><h3>Minh chứng của bản nộp</h3>{a.data.evidence.map((f,i)=><div className="org-actions" key={f.fileId}><span>{i+1}. {f.category==='REGISTRATION'?'Đăng ký tổ chức':f.category==='REPRESENTATIVE_AUTHORITY'?'Thẩm quyền đại diện':f.category}</span><button disabled={busy} onClick={()=>void run(()=>download(f.fileId))}>Tải minh chứng {i+1}</button></div>)}</section>{a.organizationType==='ENTERPRISE'&&<RegistrationSignaturePanel applicationId={a.id} version={a.version} taxCode={a.data.identityKey.code}/>}<form className="org-card org-form" onSubmit={e=>void saveReview(e)}><h3>Checklist xét duyệt độc lập</h3><fieldset disabled={busy||!editable}>{a.purpose!=='NEW_ORGANIZATION'&&<div className="org-grid"><label>Tổ chức được đối chiếu<input required value={resolved} onChange={e=>{setResolved(e.target.value);setDirty(true);}}/></label><label>Phiên bản tổ chức<input required type="number" min={1} value={orgVersion} onChange={e=>{setOrgVersion(e.target.value);setDirty(true);}}/></label></div>}{checks.map((c,index)=><div className="org-check-row" key={c.code}><label>{labels[c.code]}<select aria-label={labels[c.code]} value={c.result} onChange={e=>{setChecks(current=>current.map((x,i)=>i===index?{...x,result:e.target.value,checkedAt:new Date().toISOString()}:x));setDirty(true);}}>{['FAIL','PASS','NOT_APPLICABLE'].map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label><label>Nguồn kiểm tra<input required maxLength={500} value={c.sourceReference} onChange={e=>{setChecks(current=>current.map((x,i)=>i===index?{...x,sourceReference:e.target.value,checkedAt:new Date().toISOString()}:x));setDirty(true);}}/></label></div>)}<label>Ghi chú nội bộ<textarea maxLength={2000} value={note} onChange={e=>{setNote(e.target.value);setDirty(true);}}/></label><small>Người nộp không đọc được ghi chú nội bộ.</small><button>Lưu checklist xét duyệt</button></fieldset></form>{editable&&<form className="org-card org-form" onSubmit={e=>void decide(e)}><h3>Quyết định hồ sơ</h3><fieldset disabled={busy||dirty}><label>Hướng xử lý<select value={decision} onChange={e=>{setDecision(e.target.value);setReason(e.target.value==='APPROVE'?'EVIDENCE_ACCEPTED':e.target.value==='REQUEST_INFO'?'ADDITIONAL_INFO_REQUIRED':'AUTHORITY_UNPROVEN');setMissing([]);}}><option value="APPROVE">Phê duyệt</option><option value="REQUEST_INFO">Yêu cầu bổ sung</option><option value="REJECT">Từ chối</option></select></label><label>Số / tham chiếu quyết định<input required maxLength={120} value={ref} onChange={e=>setRef(e.target.value)}/></label>{decision==='REJECT'&&<label>Lý do<select value={reason} onChange={e=>setReason(e.target.value)}><option value="AUTHORITY_UNPROVEN">Chưa chứng minh thẩm quyền đại diện</option><option value="IDENTITY_MISMATCH">Thông tin định danh không khớp</option><option value="DUPLICATE_ORGANIZATION">Tổ chức trùng</option><option value="POLICY_NOT_MET">Không đáp ứng chính sách</option><option value="RESTORE_NOT_REMEDIATED">Chưa khắc phục nguyên nhân đình chỉ</option></select></label>}{decision==='REQUEST_INFO'&&<fieldset><legend>Thông tin cần bổ sung</legend>{['registeredName','identityKey','address','contactEmail','representativeBasis','evidence'].map(f=><label key={f}><input type="checkbox" checked={missing.includes(f)} onChange={e=>setMissing(e.target.checked?[...missing,f]:missing.filter(x=>x!==f))}/>{({registeredName:'Pháp danh',identityKey:'Mã định danh',address:'Địa chỉ',contactEmail:'Email liên hệ',representativeBasis:'Căn cứ đại diện',evidence:'Minh chứng'} as Record<string,string>)[f]}</label>)}</fieldset>}{decision==='APPROVE'&&needsMandate&&<><label>Thời hạn đại diện (ngày)<input type="number" min={1} max={365} value={days} onChange={e=>setDays(Number(e.target.value))}/></label><MandateExecutionPicker school={a.organizationType==='UNIVERSITY'} value={direct} onChange={next=>{setDirect(next);setPartnerPlanDirty(true);}}/><PermissionPicker groups={PARTNER_MANDATE_PERMISSION_GROUPS} value={partnerCeiling} onChange={next=>{setPartnerCeiling(next);setPartnerPlanDirty(true);}} label="Quyền đối tác cho quyết định này"/>{a.organizationType==='ENTERPRISE'&&<PermissionPicker groups={ENTERPRISE_MANDATE_PERMISSION_GROUPS} value={enterpriseCeiling} onChange={next=>{setEnterpriseCeiling(next);setPartnerPlanDirty(true);}} label="Nhiệm vụ tuyển chọn và dự án được phép phân công"/>}{a.organizationType==='UNIVERSITY'&&<fieldset><legend>Giới hạn quyền được phân công cho cán bộ</legend><PermissionPicker groups={SCHOOL_MANDATE_PERMISSION_GROUPS} value={ceiling} onChange={next=>{setCeiling(next);setPartnerPlanDirty(true);if(!next.includes('student_profile:school:read'))setMask([]);}} label="Chọn nhóm nhiệm vụ và quyền cụ thể"/>{ceiling.includes('student_profile:school:read')&&['displayName','studentCode','majorCode','skills','projects','certificates','cv','evidence','email','phone'].map(f=><label key={f}><input type="checkbox" checked={mask.includes(f)} onChange={e=>setMask(e.target.checked?[...mask,f]:mask.filter(x=>x!==f))}/>{fieldNames[f]||f}</label>)}<small>Đây là giới hạn được giao cho cán bộ. Quyền đại diện trực tiếp đọc được chọn riêng ở phần 01 phía trên.</small></fieldset>}{a.purpose==='CHANGE_REPRESENTATIVE'&&<label><input type="checkbox" checked={revokeOld} onChange={e=>setRevokeOld(e.target.checked)}/>Thu hồi membership cũ khi đủ điều kiện</label>}</>}{sensitive&&<><label>Căn cứ đề nghị Admin thứ hai<textarea required maxLength={1000} value={proposalReason} onChange={e=>setProposalReason(e.target.value)}/></label><p>Hai Admin độc lập cùng kiểm tra bản nộp và minh chứng. Chưa có quyền mới trước xác nhận.</p></>}<button disabled={decision==='REQUEST_INFO'&&!missing.length}>{sensitive?'Gửi đề nghị cho Admin thứ hai':decision==='APPROVE'?'Phê duyệt và cấp quyền':decision==='REQUEST_INFO'?'Gửi yêu cầu bổ sung':'Từ chối hồ sơ'}</button></fieldset>{dirty&&<p>Hãy lưu checklist trước khi ghi quyết định.</p>}</form>}{a.targetOrganizationId&&<a href={'/admin/organizations/'+a.targetOrganizationId+'/lifecycle'}>Vòng đời tổ chức và mandate</a>}</section>;
}

export function OrganizationOperationWorkspace({me,audience}:{me:Me;audience?:string}){
  const router=useBrowserRouting()!,route=router.route.kind==='workspace'?router.route:null;
  const [mandates, setMandates] = useState<Mandate[]>([]);
  const [organizations, setOrganizations] = useState<{ id: string; name: string; status: string }[] | null>(null);
  const [pickedOrg, setPickedOrg] = useState('');
  const [termScope, setTermScope] = useState<{ termId: string; orgId: string } | null>(null);
  const [message, setMessage] = useState('');
  const orgs = organizations ?? [];
  const effectiveMandates = new Map(mandates.filter(mandate => mandate.effective && (audience==='school'?mandate.kind==='SCHOOL_PRIMARY':audience==='enterprise'?mandate.kind==='ENTERPRISE_PRIMARY':true)).map(mandate => [mandate.organizationId, mandate]));
  const operableOrganizations = orgs.filter(organization => effectiveMandates.has(organization.id));
  const orgId = route?.orgId;
  const termId = route?.recordId;
  const org = orgId || (termId
    ? termScope?.termId === termId ? termScope.orgId : ''
    : pickedOrg || (operableOrganizations.length === 1 ? operableOrganizations[0].id : ''));

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    async function loadMandates() {
      const firstPage = await api<Page<Mandate>>('/organization-mandates?size=100', options);
      const result = [...firstPage.content];
      for (let page = 1; page < firstPage.totalPages; page += 1) {
        const nextPage = await api<Page<Mandate>>('/organization-mandates?size=100&page=' + page, options);
        result.push(...nextPage.content);
      }
      return result;
    }
    void Promise.all([loadMandates(), api<NonNullable<typeof organizations>>('/onboarding/organizations', options)])
      .then(([loadedMandates, available]) => {
        if (!controller.signal.aborted) {
          setMandates(loadedMandates);
          setOrganizations(available);
        }
      }).catch(error => { if (!controller.signal.aborted) setMessage(errorText(error)); });
    return () => controller.abort();
  }, [me.userId]);

  useEffect(() => {
    if (orgId) {
      setPickedOrg(orgId);
      return;
    }
    if (!termId) return;
    const controller = new AbortController();
    void api<{ schoolOrgId: string }>('/terms/' + termId, { signal: controller.signal })
      .then(term => {
        if (controller.signal.aborted) return;
        setTermScope({ termId, orgId: term.schoolOrgId });
        setPickedOrg(term.schoolOrgId);
      }).catch(error => { if (!controller.signal.aborted) setMessage(errorText(error)); });
    return () => controller.abort();
  }, [termId, orgId]);
  const current = effectiveMandates.get(org);
  const organization = orgs.find(item => item.id === org);
  const blocked = organizations !== null && !current && (operableOrganizations.length === 0 || !!org);
  return <section className="org-page org-operations-workspace" aria-label="Vận hành tổ chức">
    {message && <p className="org-error" role="alert">{message}</p>}
    <section className="org-card org-operations-scope">
      <span className="org-operations-symbol"><Icon name="building" size={21} /></span>
      {operableOrganizations.length > 1 ? <label>Tổ chức vận hành
        <select aria-label="Tổ chức vận hành" value={current ? org : ''} onChange={event => {
          if (canLeaveDemand()) {
            setPickedOrg(event.target.value);
            router.go(view('organization-operations'), { guard: false });
          }
        }}>
          <option value="">Chọn tổ chức…</option>
          {operableOrganizations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label> : <div className="org-operations-identity">
        <span>Tổ chức vận hành</span>
        {organization ? <strong>{organization.name}</strong>
          : !blocked && <p role="status">{!organizations && !message ? 'Đang tải tổ chức…'
            : termId && !org && !message ? 'Đang xác định trường của kỳ thực tập…'
            : 'Chưa xác định được tổ chức vận hành.'}</p>}
      </div>}
      {organization && (current || operableOrganizations.length <= 1) && <div className="org-operations-authority">
        <span className="org-operation-badge" data-state={organization.status}>
          {organization.status === 'VERIFIED' ? 'Đã xác minh' : labels[organization.status] || organization.status}
        </span>
        {current && <span>Quyền đại diện đến <strong>{formatDateDMY(current.validUntil)}</strong></span>}
      </div>}
    </section>
    {blocked && <section className="org-card org-operations-blocked">
      <h3>Chưa có quyền đại diện hiện hành</h3>
      <p>{organization && operableOrganizations.length > 1
        ? `Bạn chưa có quyền vận hành ${organization.name}. Bạn có thể chọn một tổ chức khác ở trên.`
        : 'Hoàn tất hồ sơ đăng ký hoặc đề nghị thay đổi đại diện để được cấp quyền vận hành.'}</p>
      <a href="/onboarding/applications/new">Mở hồ sơ đăng ký <Icon name="chevron-right" size={16} /></a>
    </section>}
    {organizations && org && organization && <ReadinessPanel key={me.userId + org} organizationId={org} onBlocked={() =>
      setMandates(old => old.some(item => item.organizationId === org && item.effective)
        ? old.map(item => item.organizationId === org ? { ...item, effective: false } : item) : old)
    } />}
    {current && <div className="org-operations-content" key={me.userId + org + current.version}>
      <MemberManagement mandate={current} />
      {current.kind === 'SCHOOL_PRIMARY' && <SchoolSetup mandate={current} />}
    </div>}
    <nav className="org-operations-links" aria-label="Tác vụ tổ chức">
      <a href="/onboarding/member-invitations"><Icon name="mail" size={17} />Lời mời thành viên của tôi<Icon name="chevron-right" size={16} /></a>
      <a href="/onboarding/nominations"><Icon name="users" size={17} />Đề nghị tôi làm đại diện<Icon name="chevron-right" size={16} /></a>
    </nav>
  </section>;
}
function schoolTermDisplay(term: Term) {
  const { name, period } = academicTermDisplay(term);
  return { name: name === term.termCode ? 'Kỳ thực tập' : name, period };
}

function SchoolSetup({mandate}:{mandate:Mandate}){
  const router=useBrowserRouting()!,route=router.route.kind==='workspace'?router.route:null;
  const command=useCommand();const [terms,setTerms]=useState<Term[]>([]),[term,setTerm]=useState<Term|null>(null),[cat,setCat]=useState<Catalog>({catalogVersion:null,entries:[]}),[termDraft,setTermDraft]=useState(()=>schoolTermDraft()),[start,setStart]=useState(''),[end,setEnd]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[members,setMembers]=useState<Member[]>([]),[subject,setSubject]=useState(''),[permissions,setPermissions]=useState<string[]>([]),[fields,setFields]=useState<string[]>([]),[until,setUntil]=useState(''),[ref,setRef]=useState('');
  const code=schoolTermCode(termDraft);
  const [termDirty,setTermDirty]=useState(false);useDirtyGuard(dirty||termDirty);
  useEffect(()=>{if(route?.recordId&&terms.length){const current=terms.find(t=>t.id===route.recordId);if(current&&term?.id!==current.id)void select(current);}},[route?.recordId,terms]);
  const rootStart=useRef(new Date().toISOString());
  const alive=useRef(true);async function load(){const list=await api<Page<Term>>('/school/terms?schoolOrgId='+mandate.organizationId+'&size=100');if(alive.current)setTerms(list.content);}
  useEffect(()=>{alive.current=true;void load().catch(e=>setMessage(errorText(e)));void api<Page<Member>>('/organizations/'+mandate.organizationId+'/members?size=100').then(r=>{if(alive.current)setMembers(r.content);}).catch(e=>setMessage(errorText(e)));return()=>{alive.current=false;};},[mandate.organizationId]);
  async function run(f:()=>Promise<void>){setBusy(true);setMessage('');try{await f();}catch(e){setMessage(errorText(e));if(e instanceof ApiError&&[403,404].includes(e.status)){setTerm(null);setCat({catalogVersion:null,entries:[]});setMembers([]);}}finally{setBusy(false);}}
  async function select(t:Term){if(!canLeaveDemand())return;await run(async()=>{const c=await api<Catalog>('/school/terms/'+t.id+'/academic-catalog');setTerm(t);setCat(c);setDirty(false);setTermDraft(schoolTermDraft(t.termCode));setStart(t.startDate);setEnd(t.endDate);setTermDirty(false);router.go(view('organization-operations',{recordId:t.id,...(route?.recordId===t.id&&route?.detailId==='delegations'?{detailId:'delegations'}:{})}),{guard:false});});}
  const selectedTerm = term && schoolTermDisplay(term);
  return <section className="org-card org-form org-operation-panel">
    <h3 className="org-operation-heading"><span className="org-operations-symbol"><Icon name="calendar" size={19} /></span>Thiết lập kỳ thực tập</h3>
    {message && <p role="status">{message}</p>}
    <div className="org-term-toolbar">
      <div className="org-term-choices" aria-label="Kỳ thực tập" role="group">
        {terms.map(item => {
          const { name, period } = schoolTermDisplay(item);
          const status = labels[item.status] || item.status;
          return <button type="button" className="org-term-option" key={item.id} disabled={busy}
            title={'Mã kỳ ' + item.termCode} aria-pressed={term?.id === item.id}
            aria-label={[name, status, period].filter(Boolean).join(' · ')} onClick={() => void select(item)}>
            <span className="org-term-option-copy"><strong>{name}</strong>{period && <small>{period}</small>}</span>
            <span className="org-operation-badge" data-state={item.status}>{status}</span>
          </button>;
        })}
        {!terms.length && <p className="org-operation-empty">Chưa có kỳ thực tập.</p>}
      </div>
      <button className="secondary org-operation-button" disabled={busy} onClick={() => {
        if (!canLeaveDemand()) return;
        router.go(view('organization-operations'), { guard: false });
        setTerm(null);
        setTermDraft(schoolTermDraft());
        setStart('');
        setEnd('');
        setDirty(false);
        setTermDirty(false);
        setCat({ catalogVersion: null, entries: [] });
      }}><Icon name="plus" size={17} />Tạo kỳ mới</button>
    </div>

    {term && selectedTerm && term.status !== 'DRAFT' ? <section className="org-term-editor org-term-summary">
      <header className="org-term-summary-heading">
        <h4>{selectedTerm.name}</h4>
        <span className="org-operation-badge" data-state={term.status}>{labels[term.status] || term.status}</span>
      </header>
      <dl>
        <div><dt>Bắt đầu</dt><dd><time dateTime={term.startDate}>{formatDateDMY(term.startDate)}</time></dd></div>
        <div><dt>Kết thúc</dt><dd><time dateTime={term.endDate}>{formatDateDMY(term.endDate)}</time></dd></div>
      </dl>
      <details className="org-term-reference">
        <summary>Mã kỳ</summary>
        <code>{term.termCode}</code>
      </details>
    </section> : <form className="org-term-editor" onSubmit={event => {
      event.preventDefault();
      void run(async () => {
        const payload = { termCode: code, startDate: start, endDate: end, expectedMandateVersion: mandate.version };
        const saved = await command<Term>('/school/terms' + (term ? '/' + term.id : ''),
          term ? { ...payload, expectedVersion: term.version } : { ...payload, schoolOrgId: mandate.organizationId }, term ? 'PATCH' : 'POST');
        setTerm(saved);
        setTermDirty(false);
        router.go(view('organization-operations', { recordId: saved.id }), { guard: false });
        await load();
        setMessage('Đã lưu kỳ thực tập.');
      });
    }}>
      <h4>{selectedTerm?.name || 'Kỳ thực tập mới'}</h4>
      <fieldset disabled={busy}>
        <SchoolTermFields value={termDraft} change={value => { setTermDraft(value); setTermDirty(true); }} />
        <div className="org-grid">
          <label>Từ ngày<DateInput aria-label="Từ ngày" required type="date" value={start} onChange={event => { setStart(event.target.value); setTermDirty(true); }} /></label>
          <label>Đến ngày<DateInput aria-label="Đến ngày" required type="date" value={end} onChange={event => { setEnd(event.target.value); setTermDirty(true); }} /></label>
        </div>
        <button className="org-operation-button">{term ? 'Lưu kỳ nháp' : 'Tạo kỳ nháp'}</button>
      </fieldset>
    </form>}
    {term && <SchoolSharingPolicyPanel key={mandate.organizationId + ":" + term.id} org={mandate.organizationId} termId={term.id} termLabel={selectedTerm?.name || term.termCode} />}
    {term&&<><section className="org-term-catalog"><h4>Danh mục học vụ</h4><p>Mã đã công bố giữ nguyên ý nghĩa. Kỳ hoạt động chỉ cho thêm mã hoặc ngừng sử dụng.</p><fieldset disabled={busy||term.status==='CLOSED'}>{cat.entries.map((entry,i)=><div key={i} className="org-catalog-row"><label>Loại<select value={entry.kind} onChange={e=>{setCat({...cat,entries:cat.entries.map((x,j)=>i===j?{...x,kind:e.target.value}:x)});setDirty(true);}}>{['MAJOR','SUBJECT','ORIENTATION'].map(k=><option key={k} value={k}>{k==='MAJOR'?'Ngành':k==='SUBJECT'?'Môn học':'Định hướng'}</option>)}</select></label><label>Mã<input required aria-label={'Mã danh mục '+(i+1)} value={entry.code} onChange={e=>{setCat({...cat,entries:cat.entries.map((x,j)=>i===j?{...x,code:e.target.value}:x)});setDirty(true);}}/></label><label>Tên<input aria-label={'Tên danh mục '+(i+1)} value={entry.name} onChange={e=>{setCat({...cat,entries:cat.entries.map((x,j)=>i===j?{...x,name:e.target.value}:x)});setDirty(true);}}/></label>{entry.kind!=='MAJOR'&&<label>Mã ngành (cách bởi dấu phẩy)<input value={entry.majorCodes.join(',')} onChange={e=>{setCat({...cat,entries:cat.entries.map((x,j)=>i===j?{...x,majorCodes:e.target.value.split(',').map(s=>s.trim()).filter(Boolean)}:x)});setDirty(true);}}/></label>}<label>Trạng thái<select value={entry.status} onChange={e=>{setCat({...cat,entries:cat.entries.map((x,j)=>i===j?{...x,status:e.target.value}:x)});setDirty(true);}}><option value="ACTIVE">Đang dùng</option><option value="DEPRECATED">Ngừng dùng</option></select></label></div>)}<div className="org-actions"><button onClick={()=>{setCat({...cat,entries:[...cat.entries,{kind:'MAJOR',code:'',name:'',majorCodes:[],status:'ACTIVE'}]});setDirty(true);}}>Thêm mục</button><button disabled={!dirty||cat.entries.some(e=>!e.code||!e.name)} onClick={()=>void run(async()=>{const r=await command<Catalog>('/school/terms/'+term.id+'/academic-catalog',{expectedCatalogVersion:cat.catalogVersion,expectedTermVersion:term.version,expectedMandateVersion:mandate.version,entries:cat.entries},'PUT');setCat(r);setDirty(false);setMessage('Đã lưu phiên bản danh mục.');})}>Lưu danh mục</button></div></fieldset></section><div className="org-actions org-term-lifecycle">{term.status==='DRAFT'&&<button disabled={busy||dirty||termDirty||!cat.entries.some(e=>e.kind==='MAJOR'&&e.status==='ACTIVE')} onClick={()=>void run(async()=>{setTerm(await command<Term>('/school/terms/'+term.id+'/activate',{expectedVersion:term.version}));await load();setMessage('Đã kích hoạt kỳ.');})}>Kích hoạt kỳ</button>}{term.status==='ACTIVE'&&<button disabled={busy||dirty} onClick={()=>{if(window.confirm('Đóng kỳ sau khi các công việc liên quan đã kết thúc?'))void run(async()=>{setTerm(await command<Term>('/school/terms/'+term.id+'/close',{expectedVersion:term.version}));await load();setMessage('Đã đóng kỳ.');});}}>Đóng kỳ</button>}</div>{term.status==='ACTIVE'&&<form className="org-term-delegation" onSubmit={e=>{e.preventDefault();void run(async()=>{await command('/school/terms/'+term.id+'/root-delegations',{subjectUserId:subject,expectedMandateVersion:mandate.version,permissionCodes:permissions,profileReadFields:fields,validFrom:rootStart.current,validUntil:new Date(until).toISOString(),decisionRef:ref});setMessage('Đã cấp phân công. Cán bộ cần đăng nhập lại.');});}}><h4>Phân công cán bộ theo kỳ</h4><fieldset disabled={busy}><label>Cán bộ nhận phân công<select required value={subject} onChange={e=>setSubject(e.target.value)}><option value="">Chọn thành viên khác…</option>{members.filter(m=>m.active&&m.userId!==mandate.subjectUserId).map(m=><option key={m.userId} value={m.userId}>{m.displayName}</option>)}</select></label>{!members.some(m=>m.active&&m.userId!==mandate.subjectUserId)&&<p className="org-member-empty">Chưa có thành viên khác đang tham gia. Hãy mời thành viên ở mục "Thành viên tổ chức" phía trên trước khi phân công.</p>}<PermissionPicker label="Quyền được cấp theo kỳ" value={permissions} onChange={next=>{setPermissions(next);if(!next.includes('student_profile:school:read'))setFields([]);}} groups={[
  ...SCHOOL_MANDATE_PERMISSION_GROUPS.map(group=>({...group,options:group.options.filter(option=>mandate.permissionCeiling.includes(option.code)).map(option=>({...option,label:permissionNames[option.code]||option.label}))})).filter(group=>group.options.length),
  {id:'existing-school',label:'Quyền khác trong trần hiện hành',options:mandate.permissionCeiling.filter(code=>!code.startsWith('partner:')&&!SCHOOL_MANDATE_PERMISSION_GROUPS.some(group=>group.options.some(option=>option.code===code))).map(code=>({code,label:permissionNames[code]||labelForPermission(code)}))},
].filter(group=>group.options.length)}/>{permissions.includes('student_profile:school:read')&&mandate.profileFieldCeiling.map(f=><label key={f}><input type="checkbox" checked={fields.includes(f)} onChange={e=>setFields(e.target.checked?[...fields,f]:fields.filter(x=>x!==f))}/>{fieldNames[f]||f}</label>)}<label>Hết hiệu lực<DateInput required type="datetime-local" value={until} onChange={e=>setUntil(e.target.value)}/></label><label>Tham chiếu quyết định<input required maxLength={120} value={ref} onChange={e=>setRef(e.target.value)}/></label><button disabled={!permissions.length}>Cấp phân công cho cán bộ</button></fieldset></form>}</>}</section>;
}
function MemberManagement({mandate}:{mandate:Mandate}){
  const command=useCommand(),[members,setMembers]=useState<Member[]>([]),[invites,setInvites]=useState<Invite[]>([]),[email,setEmail]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);const alive=useRef(true);
  async function load(){const [m,i]=await Promise.all([api<Page<Member>>('/organizations/'+mandate.organizationId+'/members?size=100'),api<Page<Invite>>('/organizations/'+mandate.organizationId+'/member-invitations?size=100')]);if(alive.current){setMembers(m.content);setInvites(i.content);}}
  useEffect(()=>{alive.current=true;void load().catch(e=>setMessage(errorText(e)));return()=>{alive.current=false;};},[mandate.organizationId]);
  async function run(f:()=>Promise<unknown>){setBusy(true);try{await f();await load();setMessage('Đã ghi nhận. Lời mời cần được người nhận chấp thuận trước khi cấp quyền.');}catch(e){setMessage(errorText(e));}finally{setBusy(false);}}
  return <section className="org-card org-form org-operation-panel">
    <h3 className="org-operation-heading"><span className="org-operations-symbol"><Icon name="users" size={19} /></span>Thành viên tổ chức</h3>
    {message && <p role="status">{message}</p>}
    <div className="org-member-grid">
      <section className="org-member-panel">
        <header className="org-member-panel-heading">
          <h4>Danh sách thành viên</h4><span className="org-member-count">{members.length} thành viên</span>
        </header>
        {!members.length && <p className="org-member-empty">Chưa có thành viên.</p>}
        {!!members.length && <ul className="org-member-list" tabIndex={0} aria-label="Danh sách thành viên">
          {members.map(member => <li className="org-member-row" key={member.membershipId}>
            <div className="org-member-identity">
              <span className="org-member-icon"><Icon name="user" size={17} /></span>
              <strong>{member.displayName}</strong>
            </div>
            <span className="org-operation-badge" data-state={member.active ? 'ACTIVE' : 'CLOSED'}>{member.active ? 'Đang tham gia' : 'Đã thu hồi'}</span>
            {member.active && member.canRevoke && member.userId !== mandate.subjectUserId && <button className="secondary"
              disabled={busy} onClick={() => {
                const decisionRef = window.prompt('Tham chiếu quyết định thu hồi thành viên');
                if (decisionRef) void run(() => command('/organizations/' + mandate.organizationId + '/members/' + member.membershipId + '/revoke', {
                  expectedMandateVersion: mandate.version, reasonCode: 'LEFT_ORGANIZATION', decisionRef,
                }));
              }}>Thu hồi thành viên</button>}
          </li>)}
        </ul>}
      </section>
      <section className="org-member-panel">
        <header className="org-member-panel-heading"><h4>Mời thành viên</h4></header>
        <form className="org-member-invite" onSubmit={event => {
          event.preventDefault();
          void run(() => command('/organizations/' + mandate.organizationId + '/member-invitations', {
            email, role: mandate.kind === 'SCHOOL_PRIMARY' ? 'SCHOOL_STAFF' : 'ENTERPRISE', expectedMandateVersion: mandate.version,
          }));
        }}>
          <fieldset disabled={busy}>
            <label>Email người được mời<input required type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
            <button className="org-operation-button">Gửi lời mời thành viên</button>
          </fieldset>
        </form>
        <div className="org-member-panel-heading org-member-invitation-heading">
          <h4>Lời mời đã gửi</h4><span className="org-member-count">{invites.length} lời mời</span>
        </div>
        {!invites.length && <p className="org-member-empty">Chưa gửi lời mời.</p>}
        {!!invites.length && <ul className="org-member-list" tabIndex={0} aria-label="Lời mời đã gửi">
          {invites.map(invite => <li key={invite.id} className="org-member-row">
            <div>
              <strong>{invite.role === 'SCHOOL_STAFF' ? 'Cán bộ nhà trường' : invite.role === 'ENTERPRISE' ? 'Thành viên doanh nghiệp' : invite.role}</strong>
              <span className="org-operation-badge" data-state={invite.state}>
                {invite.state === 'PENDING' ? 'Chờ phản hồi' : invite.state === 'ACCEPTED' ? 'Đã chấp thuận' : invite.state === 'REVOKED' ? 'Đã thu hồi' : labels[invite.state] || invite.state}
              </span>
              <small>Hạn {new Date(invite.expiresAt).toLocaleString('vi-VN')}</small>
            </div>
            {invite.state === 'PENDING' && <div className="org-member-actions">
              <button className="secondary" disabled={busy} onClick={() => void run(() =>
                command('/organizations/' + mandate.organizationId + '/member-invitations/' + invite.id + '/resend',{expectedVersion:invite.version})
              )}>Gửi lại</button>
              <button className="secondary" disabled={busy} onClick={() => void run(() =>
                command('/organizations/' + mandate.organizationId + '/member-invitations/' + invite.id + '/revoke',{expectedVersion:invite.version})
              )}>Thu hồi lời mời</button>
            </div>}
          </li>)}
        </ul>}
      </section>
    </div>
  </section>;
}
export function OrganizationConsents({me,nominations=false}:{me:Me;nominations?:boolean}){
  const command=useCommand(),[invites,setInvites]=useState<Invite[]>([]),[items,setItems]=useState<Nomination[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);async function load(){if(nominations)setItems((await api<Page<Nomination>>('/organization-nominations/me?size=100')).content);else setInvites((await api<Page<Invite>>('/organization-member-invitations/me?size=100')).content);}useEffect(()=>{void load().catch(e=>setMessage(errorText(e)));},[me.userId,nominations]);async function run(action:()=>Promise<unknown>){setBusy(true);try{await action();await load();setMessage(nominations?'Đã ghi lựa chọn. Việc cấp đại diện vẫn cần xét duyệt.':'Đã ghi lựa chọn. Nếu nhận lời, hãy đăng nhập lại để tải quyền mới.');}catch(e){setMessage(errorText(e));}finally{setBusy(false);}}return <section className="org-page"><h2>{nominations?'Đề nghị tôi làm đại diện':'Lời mời thành viên của tôi'}</h2>{message&&<p role="status">{message}</p>}{nominations?items.map(n=><article key={n.applicationId} className="org-card"><h3>{n.organizationName}</h3><p>{n.applicantDisplayName} đề nghị bạn nhận tư cách đại diện. Lựa chọn hiện tại: {n.accepted===null?'Chưa trả lời':n.accepted?'Đồng ý':'Không đồng ý'}.</p><div className="org-actions"><button disabled={busy} onClick={()=>void run(()=>command('/organization-applications/'+n.applicationId+'/nomination',{expectedVersion:n.version,accepted:true}))}>Tôi đồng ý nhận tư cách đại diện</button><button disabled={busy} onClick={()=>void run(()=>command('/organization-applications/'+n.applicationId+'/nomination',{expectedVersion:n.version,accepted:false}))}>Không đồng ý / rút chấp thuận</button></div></article>):invites.map(i=><article key={i.id} className="org-card"><h3>Lời mời {i.role==='SCHOOL_STAFF'?'cán bộ nhà trường':'thành viên doanh nghiệp'}</h3><p>{i.state} · Hạn {new Date(i.expiresAt).toLocaleString('vi-VN')}</p>{i.state==='PENDING'&&<div className="org-actions"><button disabled={busy} onClick={()=>void run(()=>api('/organization-member-invitations/'+i.id+'/accept',{method:'POST',body:JSON.stringify({expectedVersion:i.version,token:null,displayName:null,newPassword:null})}))}>Nhận lời và tham gia tổ chức</button><button disabled={busy} onClick={()=>void run(()=>api('/organization-member-invitations/'+i.id+'/decline',{method:'POST',body:JSON.stringify({expectedVersion:i.version,token:null})}))}>Từ chối lời mời</button></div>}</article>)}{!items.length&&!invites.length&&<p>Không có đề nghị trong phạm vi tài khoản của bạn.</p>}</section>;
}

export function OrganizationGovernanceWorkspace({me}:{me:Me}){
  const router=useBrowserRouting()!,route=router.route.kind==='workspace'?router.route:null,id=route?.recordId;const command=useCommand();const [items,setItems]=useState<Decision[]>([]),[detail,setDetail]=useState<Decision|null>(null),[reason,setReason]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{let alive=true;setDetail(null);setItems([]);void (id?api<Decision>('/admin/sensitive-decisions/'+id).then(r=>{if(alive)setDetail(r);}):api<Page<Decision>>('/admin/sensitive-decisions?size=100').then(r=>{if(alive)setItems(r.content);})).catch(e=>{if(alive)setMessage(errorText(e));});return()=>{alive=false;};},[id,me.userId]);
  async function respond(decision:string){if(!detail)return;setBusy(true);try{const r=await command<Decision>('/admin/sensitive-decisions/'+detail.id+'/confirmation',{expectedVersion:detail.version,snapshotSha256:detail.snapshotSha256,decision,reason});setDetail(r);setMessage(labels[r.state]||r.state);}catch(e){setMessage(errorText(e));if(e instanceof ApiError&&[403,404].includes(e.status)){setDetail(null);setItems([]);}}finally{setBusy(false);}}
  return <section className="org-page"><a href="/admin/organization-applications">← Hồ sơ tổ chức</a><h2>Quyết định cần hai Admin độc lập</h2>{message&&<p role="status">{message}</p>}{!id&&items.map(d=><article className="org-card" key={d.id}><h3>{decisionNames[d.action]||d.action}</h3><p>{labels[d.state]||d.state}</p><button onClick={()=>router.go(view('organization-governance',{recordId:d.id}))}>Mở đề nghị và căn cứ</button></article>)}{!id&&!items.length&&<p>Chưa có đề nghị trong phạm vi được phép xem.</p>}{detail&&<section className="org-card org-form"><h3>{labels[detail.state]||detail.state}</h3><p>{detail.reason}</p><p>Người lập: {detail.makerUserId===me.userId?'Bạn':detail.makerUserId}</p><p>Hạn xác nhận: {new Date(detail.expiresAt).toLocaleString('vi-VN')}</p><dl className="org-facts">{Object.entries(detail.plan.payload).filter(([,v])=>typeof v==='string'||typeof v==='number').map(([k,v])=><div key={k}><dt>{({decisionRef:'Tham chiếu quyết định',reasonCode:'Mã lý do',decision:'Quyết định',submissionNo:'Bản nộp',expectedVersion:'Phiên bản được xét'} as Record<string,string>)[k]||k}</dt><dd>{String(v)}</dd></div>)}</dl>{detail.plan.payload.mandatePlan!=null&&<MandateSummary plan={detail.plan.payload.mandatePlan}/>} {['ADD_MANDATE_PERMISSIONS','AMEND_MANDATE_PERMISSIONS'].includes(detail.action)&&<MandateChangeSummary decision={detail}/>}<h4>Căn cứ đã chụp</h4>{detail.evidenceRefs?.map((e,i)=><div className="org-actions" key={e.referenceId}><span>{e.referenceType==='FILE'?'Minh chứng hồ sơ':'Sự kiện nghiệp vụ'} {i+1}</span>{e.referenceType==='FILE'&&<button onClick={()=>void download(e.referenceId,{type:'SENSITIVE_DECISION',id:detail.id}).catch(e=>setMessage(errorText(e)))}>Tải minh chứng</button>}</div>)}{detail.plan.action==='APPLICATION_DECISION'&&<a href={'/admin/organization-applications/'+detail.targetId}>Mở bản nộp và checklist đầy đủ</a>}{detail.state==='PROPOSED'&&<><label>Lý do xác nhận / không chấp thuận<textarea required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>{detail.makerUserId===me.userId?<p>Admin khác cần xác nhận. Bạn không thể tự duyệt đề nghị này.</p>:<div className="org-actions"><button disabled={busy||!reason.trim()} onClick={()=>void respond('CONFIRM')}>Xác nhận và áp dụng quyết định</button><button disabled={busy||!reason.trim()} onClick={()=>void respond('DECLINE')}>Không chấp thuận</button></div>}</>}</section>}</section>;
}
