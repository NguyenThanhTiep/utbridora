import {PagerNav} from '../../ui/PagerNav';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {api,apiBlob,ApiError,type Me} from '../../api';
import {useBrowserRouting} from '../../routing/BrowserRouting';
import {view} from '../../routing/routes';
import {Icon} from '../../components';
import {RegistrationSignatureSection} from './RegistrationSignature';
import './onboarding.css';
import './registration.css';

type Evidence={fileId:string;category:string};
type Data={registeredName:string;identityKey:{namespace:string;code:string};address:string;website:string|null;contactName:string;contactEmail:string;contactPhone:string;representativeBasis:string;evidence:Evidence[];policyVersion:string;representationConsent:boolean};
type Application={id:string;organizationType:string;purpose:string;state:string;version:number;submissionNo:number;data:Data;missingFields:string[];publicReasonCode:string|null};
type Page<T>={content:T[];page:number;size:number;totalElements:number;totalPages:number};
type Metadata={fileId:string;originalName:string;scanStatus:'PENDING'|'CLEAN'|'REJECTED'};
type Check={state:string;attemptCount:number;context:{inputKind:string;inputVersion:number;submissionNo:number|null};results:{checkType:string;outcome:string;reasonCode:string;sourceMode:string;provider:string|null;sourceName:string|null;sourceAddress:string|null}[]};
const states:Record<string,string>={DRAFT:'Bản nháp',SUBMITTED:'Chờ quản trị viên duyệt',NEEDS_CHANGES:'Cần bổ sung',APPROVED:'Đã duyệt',REJECTED:'Bị từ chối',WITHDRAWN:'Đã rút',EXPIRED:'Hết hạn'};
const categories:Record<string,string>={REGISTRATION:'Giấy đăng ký tổ chức',REPRESENTATIVE_AUTHORITY:'Minh chứng quyền đại diện',CONTACT:'Thông tin liên hệ',RESTORE_REMEDIATION:'Minh chứng khắc phục'};
const checkTypes:Record<string,string>={STRUCTURE:'Định dạng mã đăng ký',LEGAL_IDENTITY:'Thông tin pháp lý',NAME_ADDRESS:'Tên và địa chỉ',CONTACT:'Thông tin liên hệ',FILE_SAFETY:'An toàn minh chứng',REPRESENTATIVE_AUTHORITY:'Quyền đại diện'};
const outcomes:Record<string,string>={PASS:'Phù hợp',MISMATCH:'Có khác biệt',NEEDS_REVIEW:'Cần đối chiếu',UNAVAILABLE:'Chưa tra cứu được',NOT_APPLICABLE:'Không áp dụng'};
const eventsText:Record<string,string>={ORG_APPLICATION_CREATED:'Tạo hồ sơ',ORG_APPLICATION_SAVED:'Lưu thay đổi',ORG_APPLICATION_SUBMITTED:'Gửi xét duyệt',ORG_APPLICATION_WITHDRAWN:'Rút hồ sơ',ORG_APPLICATION_EXPIRED:'Hết hạn bản nháp',ORG_APPLICATION_CHANGES_REQUESTED:'Yêu cầu bổ sung',ORG_APPLICATION_REJECTED:'Từ chối hồ sơ'};
function errorText(e:unknown) {return e instanceof ApiError?`${e.message}${e.errorCode?' ('+e.errorCode+')':''}${e.retryAfterSeconds?' Thử lại sau '+e.retryAfterSeconds+' giây.':''}`:e instanceof Error?e.message:'Không thể xử lý. Vui lòng thử lại.';}
function useCommand() {
  const keys=useRef(new Map<string,string>());
  return <T,>(path:string,method:string,body:unknown)=>{const signature=method+path+JSON.stringify(body);let key=keys.current.get(signature);if(!key){key=crypto.randomUUID();keys.current.set(signature,key);}return api<T>(path,{method,headers:{'Idempotency-Key':key},body:JSON.stringify(body)});};
}
export function OrganizationRegistration({verify,token,clearToken,me}:{verify:boolean;token:string;clearToken:()=>void;me:Me|null}) {
  const [email,setEmail]=useState(''),[name,setName]=useState(''),[password,setPassword]=useState(''),[existing,setExisting]=useState(!!me);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false),[complete,setComplete]=useState(false);
  useEffect(()=>{document.title=(verify?'Xác thực email tổ chức':'Đăng ký tổ chức')+' | UT.Bridora';return()=>setPassword('');},[verify]);
  async function submit(e:FormEvent) {
    e.preventDefault();setBusy(true);setMessage('');setError(false);
    try {
      const result=await api<{message:string}>(verify?'/onboarding/email-verifications/accept':'/onboarding/registrations',{method:'POST',body:JSON.stringify(verify?{token,displayName:existing?null:name,newPassword:existing?null:password}:{email})});
      setMessage(result.message);setComplete(true);setPassword('');if(verify)clearToken();
    }catch(e){setError(true);setMessage(errorText(e));}finally{setBusy(false);}
  }
  return <main className="org-public org-registration">
    <header className="org-registration-header">
      <a className="org-registration-brand" href="/mang-luoi-doi-tac"><span className="org-registration-monogram" aria-hidden="true">U</span><span><b>UT.Bridora</b><small>Kết nối đào tạo và thực tiễn</small></span></a>
      <a className="org-registration-back" href="/mang-luoi-doi-tac" aria-label="Về mạng lưới đối tác"><Icon name="arrow-left" size={17}/><span>Mạng lưới đối tác</span></a>
    </header>
    <div className="org-registration-layout">
      <aside className="org-registration-story" aria-label="Giới thiệu đăng ký tổ chức">
        <p className="org-registration-kicker">NHÀ TRƯỜNG & DOANH NGHIỆP</p>
        <h2>Kết nối hôm nay.<br/><span>Cùng phát triển ngày mai.</span></h2>
        <p className="org-registration-story-copy">Giới thiệu tổ chức, khám phá đối tác và mở ra cơ hội hợp tác trên UT.Bridora.</p>
        <ul className="org-registration-benefits">
          <li><span className="org-registration-feature-icon"><Icon name="mail" size={21}/></span><div><b>Xác thực email an toàn</b><p>Liên kết dùng một lần, có hiệu lực trong 48 giờ.</p></div></li>
          <li><span className="org-registration-feature-icon"><Icon name="building" size={21}/></span><div><b>Chủ động giới thiệu tổ chức</b><p>Cung cấp thông tin và minh chứng quyền đại diện.</p></div></li>
          <li><span className="org-registration-feature-icon"><Icon name="shield" size={21}/></span><div><b>Quyền truy cập minh bạch</b><p>Hồ sơ tổ chức được quản trị viên xem xét riêng.</p></div></li>
        </ul>
      </aside>
      <section className="org-card org-registration-card" aria-labelledby="org-registration-title">
        <div className="org-registration-card-top"><span className="org-registration-card-icon" aria-hidden="true"><Icon name={complete?'check-circle':verify?'shield':'mail'} size={23}/></span><span className="org-registration-kicker">{verify?'XÁC THỰC EMAIL':'THAM GIA MẠNG LƯỚI'}</span></div>
        <h1 id="org-registration-title">{verify?'Xác thực email tổ chức':'Đăng ký trường / doanh nghiệp'}</h1>
        <p className="org-registration-description">{verify?'Liên kết có hiệu lực 48 giờ và chỉ dùng một lần.':'Bắt đầu bằng email của bạn. Sau khi xác thực, bạn có thể gửi hồ sơ và minh chứng quyền đại diện.'}</p>
        {message&&<p role={error?'alert':'status'} className={error?'org-error':'org-message'}><Icon name={error?'alert':'check-circle'} size={19}/><span>{message}</span></p>}
        {!complete&&<form onSubmit={e=>void submit(e)} className="org-form" aria-busy={busy} aria-label={verify?'Biểu mẫu xác thực email tổ chức':'Biểu mẫu đăng ký tổ chức'}><fieldset disabled={busy}>
          {!verify?<label>Email<span className="org-registration-input"><input required type="email" maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="ban@tochuc.vn" value={email} onChange={e=>setEmail(e.target.value)}/><Icon name="mail" size={19}/></span></label>:<>
            {!token?<p role="alert" className="org-registration-guidance">Không có mã xác thực. Hãy mở liên kết trong email hoặc yêu cầu gửi lại.</p>:<>
              <label className="org-registration-existing"><input type="checkbox" checked={existing} onChange={e=>{setExisting(e.target.checked);setPassword('');}}/> Tôi đã có tài khoản UT.Bridora</label>
              {existing?<p className="org-registration-guidance">{me?`Đang xác thực cho ${me.email}.`:'Hãy đăng nhập, vào Hồ sơ đăng ký tổ chức và yêu cầu liên kết mới cho đúng tài khoản.'}</p>:<>
                <label>Họ tên<span className="org-registration-input"><input required minLength={2} maxLength={150} autoComplete="name" placeholder="Nhập họ và tên" value={name} onChange={e=>setName(e.target.value)}/><Icon name="user" size={19}/></span></label>
                <label>Mật khẩu<span className="org-registration-input"><input aria-label="Mật khẩu" required type="password" minLength={12} maxLength={128} autoComplete="new-password" placeholder="Tạo mật khẩu của bạn" value={password} onChange={e=>setPassword(e.target.value)}/><Icon name="lock" size={19}/></span><small>Tối thiểu 12 ký tự, tối đa 72 byte UTF-8.</small></label>
              </>}
            </>}
          </>}
          <button className={'org-registration-submit'+(busy?' is-busy':'')} disabled={verify&&(!token||existing&&!me)}><span>{busy?'Đang xử lý…':verify?'Xác thực email':'Gửi hướng dẫn qua email'}</span><Icon name={busy?'refresh':'arrow-right'} size={18}/></button>
        </fieldset></form>}
        <nav className="org-actions" aria-label="Điều hướng đăng ký"><a href="/dang-nhap"><Icon name="logout" size={18}/>Đăng nhập</a>{me&&<a href="/onboarding">Hồ sơ của tôi</a>}{verify&&<a href="/dang-ky-to-chuc">Yêu cầu liên kết mới</a>}</nav>
        <p className="org-muted org-registration-policy"><Icon name="shield" size={17}/><span>Xác thực email chưa cấp vai trò tổ chức. Hồ sơ cần được quản trị viên xét duyệt.</span></p>
      </section>
    </div>
    <footer className="org-registration-footer">UT.Bridora · Kết nối đào tạo và thực tiễn</footer>
  </main>;
}

export function OrganizationOnboarding({me}:{me:Me}) {
  const router=useBrowserRouting()!,command=useCommand();const route=router.route.kind==='workspace'?router.route:null;const id=route?.recordId;
  const [items,setItems]=useState<Application[]>([]),[page,setPage]=useState(0),[pages,setPages]=useState(0),[verified,setVerified]=useState(false),[loaded,setLoaded]=useState(false);
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);const generation=useRef(0);
  useEffect(()=>{
    const current=++generation.current;setLoaded(false);setItems([]);setMessage('');
    Promise.all([api<{emailVerifiedForOnboarding:boolean}>('/onboarding/status'),api<Page<Application>>('/organization-applications?page='+page+'&size=25')]).then(([s,p])=>{if(current!==generation.current)return;setVerified(s.emailVerifiedForOnboarding);setItems(p.content);setPages(p.totalPages);setLoaded(true);}).catch(e=>{if(current===generation.current)setMessage(errorText(e));});
    return()=>{generation.current++;};
  },[me.userId,page,id]);
  if(id)return <ApplicationEditor key={me.userId+id+(route?.detailId||'')} me={me} id={id} historyOnly={route?.detailId==='history'}/>;
  return <section className="org-page"><div className="org-actions"><h2>Hồ sơ đăng ký của tôi</h2>{verified&&<button onClick={()=>router.go(view('onboarding',{recordId:'new'}))}>Tạo hồ sơ tổ chức</button>}</div>
    {message&&<p role="alert" className="org-error">{message}</p>}
    {loaded&&verified&&<section className="org-card"><h3>Khám phá mạng lưới đối tác</h3><p>Bạn có thể xem những hồ sơ tổ chức chủ động chia sẻ ngay sau xác thực email. Chưa cần tạo hồ sơ đăng ký tổ chức.</p><a href="/partners/discovery">Mở danh bạ khám phá</a></section>}
    {!loaded&&!message&&<p role="status">Đang tải hồ sơ…</p>}
    {loaded&&!verified&&<section className="org-card"><h3>Xác thực email trước khi tạo hồ sơ</h3><p>Hướng dẫn sẽ được gửi đến {me.email}.</p><button disabled={busy} onClick={()=>{setBusy(true);void command<{message:string}>('/onboarding/email-verifications/start','POST',{}).then(r=>setMessage(r.message)).catch(e=>setMessage(errorText(e))).finally(()=>setBusy(false));}}>Gửi liên kết xác thực</button></section>}
    {loaded&&items.length===0&&<p>Bạn chưa có hồ sơ đăng ký tổ chức.</p>}
    {items.map(a=><article className="org-card" key={a.id}><h3><a href={'/onboarding/applications/'+a.id}>{a.data.registeredName}</a></h3><p>{a.organizationType==='UNIVERSITY'?'Nhà trường':'Doanh nghiệp'} · {states[a.state]} · Bản nộp {a.submissionNo}</p>{a.publicReasonCode&&<p>{a.publicReasonCode}</p>}</article>)}
    {pages>1&&<PagerNav page={page} totalPages={pages} onChange={setPage} busy={!loaded} summary={<>Trang {page+1} / {pages}</>} ariaLabel="Phân trang hồ sơ"/>}
  </section>;
}

function initial(me:Me):Data {return {registeredName:'',identityKey:{namespace:'ENTERPRISE_REG_CODE',code:''},address:'',website:null,contactName:me.displayName,contactEmail:me.email,contactPhone:'',representativeBasis:'',evidence:[],policyVersion:'ORG-OPERATIONAL-2',representationConsent:false};}
function ApplicationEditor({me,id,historyOnly}:{me:Me;id:string;historyOnly:boolean}) {
  const router=useBrowserRouting()!,command=useCommand();const [app,setApp]=useState<Application|null>(null),[data,setData]=useState<Data>(()=>initial(me)),[type,setType]=useState('ENTERPRISE');
  const [dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(id!=='new'),[message,setMessage]=useState(''),[conflict,setConflict]=useState(false);
  const [metadata,setMetadata]=useState<Record<string,Metadata>>({}),[category,setCategory]=useState('REGISTRATION'),[check,setCheck]=useState<Check|null>(null),[history,setHistory]=useState<{submissionNo:number;data:Data;submittedAt:string}[]>([]),[events,setEvents]=useState<{event:string;publicReasonCode:string|null;occurredAt:string}[]>([]);
  const [notices,setNotices]=useState<{id:string;state:string;attempts:number}[]>([]);
  const [purpose,setPurpose]=useState('NEW_ORGANIZATION'),[target,setTarget]=useState(''),[nominee,setNominee]=useState(''),[previous,setPrevious]=useState(''),[organizations,setOrganizations]=useState<{id:string;name:string;type:string;status:string}[]>([]);
  useEffect(()=>{let alive=true;void api<typeof organizations>('/onboarding/organizations').then(r=>{if(alive)setOrganizations(r);}).catch(()=>{});return()=>{alive=false;};},[me.userId]);
  const generation=useRef(0),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;};},[]);
  const editable=id==='new'||!!app&&['DRAFT','NEEDS_CHANGES'].includes(app.state);
  async function load() {const a=await api<Application>('/organization-applications/'+id);if(!alive.current)return;setApp(a);setData(a.data);setType(a.organizationType);setDirty(false);setConflict(false);setLoading(false);}
  useEffect(()=>{if(id==='new')return;const epoch=++generation.current;void load().catch(e=>{if(epoch===generation.current){setMessage(errorText(e));setLoading(false);}});
    if(historyOnly)void Promise.all([api<Page<{submissionNo:number;data:Data;submittedAt:string}>>('/organization-applications/'+id+'/submissions?size=100'),api<Page<{event:string;publicReasonCode:string|null;occurredAt:string}>>('/organization-applications/'+id+'/history?size=100')]).then(([s,h])=>{if(epoch===generation.current){setHistory(s.content);setEvents(h.content);}}).catch(e=>{if(epoch===generation.current)setMessage(errorText(e));});
    return()=>{generation.current++;};
  },[id,historyOnly]);
  useEffect(()=>{
    const before=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};
    const leave=(e:Event)=>{if(dirty&&!window.confirm('Bạn có thay đổi chưa lưu. Rời trang?'))e.preventDefault();};
    window.addEventListener('beforeunload',before);window.addEventListener('demand-before-leave',leave);return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('demand-before-leave',leave);};
  },[dirty]);
  useEffect(()=>{
    if(!app)return;let stopped=false;
    async function refresh() {
      const results=await Promise.all(data.evidence.map(e=>api<Metadata>('/files/'+e.fileId+'/metadata')));
      if(!stopped)setMetadata(Object.fromEntries(results.map(m=>[m.fileId,m])));
    }
    void refresh().catch(e=>{if(!stopped)setMessage(errorText(e));});const timer=setInterval(()=>void refresh().catch(()=>{}),3000);
    return()=>{stopped=true;clearInterval(timer);};
  },[app?.id,data.evidence]);
  useEffect(()=>{
    if(!app)return;let stopped=false;
    const poll=()=>api<Check>('/organization-applications/'+app.id+'/checks/current').then(c=>{if(!stopped)setCheck(c);}).catch(e=>{if(!stopped&&e instanceof ApiError&&[401,403,404].includes(e.status))setCheck(null);});
    void poll();const timer=setInterval(()=>void poll(),3000);return()=>{stopped=true;clearInterval(timer);};
  },[app?.id,app?.version]);
  useEffect(()=>{
    if(!app)return;let stopped=false;
    const poll=()=>api<Page<{id:string;state:string;attempts:number}>>('/organization-applications/'+app.id+'/notifications').then(p=>{if(!stopped)setNotices(p.content);}).catch(()=>{});
    void poll();const timer=setInterval(()=>void poll(),5000);return()=>{stopped=true;clearInterval(timer);};
  },[app?.id,app?.version]);
  function change(patch:Partial<Data>) {setData(d=>({...d,...patch}));setDirty(true);setMessage('');}
  async function run(work:()=>Promise<void>) {setBusy(true);setMessage('');try{await work();}catch(e){if(alive.current){setMessage(errorText(e));if(e instanceof ApiError&&e.status===409)setConflict(true);if(e instanceof ApiError&&[401,403,404].includes(e.status)){setApp(null);setMetadata({});setCheck(null);setHistory([]);setEvents([]);}}}finally{if(alive.current)setBusy(false);}}
  async function save() {
    const a=await command<Application>(id==='new'?'/organization-applications':'/organization-applications/'+id,id==='new'?'POST':'PATCH',id==='new'?{purpose,organizationType:type,targetOrganizationId:purpose==='NEW_ORGANIZATION'?null:target||null,previousApplicationId:previous||null,nomineeEmail:purpose==='CHANGE_REPRESENTATIVE'?nominee:null,data}:{expectedVersion:app!.version,data});
    if(!alive.current)return;setDirty(false);setApp(a);setData(a.data);setCheck(null);setMessage('Đã lưu hồ sơ.');if(id==='new')router.go(view('onboarding',{recordId:a.id}),{guard:false,replace:true});
  }
  async function upload(file:File) {
    if(file.size>10485760||!['application/pdf','image/png','image/jpeg'].includes(file.type))throw new Error('Chỉ nhận PDF, PNG hoặc JPEG, tối đa 10 MiB mỗi tệp.');
    if(data.evidence.length>=20)throw new Error('Tối đa 20 minh chứng.');
    const form=new FormData();form.set('resourceType','ORGANIZATION_APPLICATION');form.set('resourceId',app!.id);form.set('purpose','VERIFICATION');form.set('file',file);
    const m=await api<Metadata>('/files',{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:form});
    if(!alive.current)return;setMetadata(old=>({...old,[m.fileId]:m}));change({evidence:[...data.evidence,{fileId:m.fileId,category}]});setMessage('Đã tải tệp. Hãy lưu hồ sơ và chờ kiểm tra an toàn.');
  }
  async function transition(submit:boolean) {const a=await command<Application>('/organization-applications/'+id+(submit?'/submit':'/withdraw'),'POST',{expectedVersion:app!.version});if(!alive.current)return;setApp(a);setData(a.data);setDirty(false);setCheck(null);setMessage(submit?'Đã gửi hồ sơ. Quản trị viên sẽ xét duyệt.':'Đã rút hồ sơ.');}
  const clean=data.evidence.length>=2&&data.evidence.every(e=>metadata[e.fileId]?.scanStatus==='CLEAN')&&['REGISTRATION','REPRESENTATIVE_AUTHORITY'].every(c=>data.evidence.some(e=>e.category===c));
  if(loading)return <p role="status">Đang tải hồ sơ…</p>;
  if(id!=='new'&&!app)return <section><p role="alert">{message||'Không thể mở hồ sơ.'}</p><a href="/onboarding">Về danh sách</a></section>;
  return <section className="org-page"><nav className="org-actions"><a href="/onboarding">← Hồ sơ của tôi</a>{app&&<><a href={'/onboarding/applications/'+id}>Thông tin hồ sơ</a><a href={'/onboarding/applications/'+id+'/history'}>Lịch sử bản nộp</a></>}</nav>
    <h2>{id==='new'?'Tạo hồ sơ tổ chức':data.registeredName}</h2>{app&&<p>{states[app.state]} · Phiên bản {app.version} · Bản nộp {app.submissionNo}</p>}
    {message&&<p role="status" className="org-message">{message}</p>}{app?.publicReasonCode&&<p role="alert">Lý do xử lý: {app.publicReasonCode} {app.missingFields.join(', ')}</p>}
    {conflict&&<p className="org-error">Dữ liệu đã thay đổi hoặc thao tác không còn hợp lệ. Nội dung chưa gửi vẫn được giữ. <button onClick={()=>{if(!dirty||confirm('Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?'))void run(load);}}>Tải bản mới</button></p>}
    {historyOnly?<><h3>Các bản đã nộp</h3>{!history.length&&<p>Chưa có bản nộp.</p>}{history.map(s=><article className="org-card" key={s.submissionNo}><h4>Bản nộp {s.submissionNo} · {new Date(s.submittedAt).toLocaleString('vi-VN')}</h4><p>{s.data.registeredName} · {s.data.identityKey.code}</p><p>{s.data.address}</p><p>{s.data.representativeBasis}</p><ul>{s.data.evidence.map(e=><li key={e.fileId}>{categories[e.category]} · {e.fileId}</li>)}</ul></article>)}<h3>Lịch sử xử lý</h3><ul>{events.map((e,i)=><li key={i}>{eventsText[e.event]||e.event} · {new Date(e.occurredAt).toLocaleString('vi-VN')} {e.publicReasonCode||''}</li>)}</ul></>:<>
    <form className="org-form org-card" onSubmit={e=>{e.preventDefault();void run(save);}}><fieldset disabled={busy||!editable}>
      {id==='new'&&<><label>Loại hồ sơ<select value={purpose} onChange={e=>{setPurpose(e.target.value);setTarget('');setDirty(true);}}><option value="NEW_ORGANIZATION">Đăng ký tổ chức mới</option><option value="JOIN_REPRESENTATIVE">Xin tư cách đại diện / phục hồi người phụ trách</option><option value="CHANGE_REPRESENTATIVE">Thay người đại diện</option><option value="CHANGE_IDENTITY">Cập nhật định danh tổ chức</option><option value="RESTORE">Khôi phục tổ chức bị đình chỉ</option></select></label>{purpose!=='NEW_ORGANIZATION'&&<label>Tổ chức liên quan<select value={target} onChange={e=>{setTarget(e.target.value);setDirty(true);}} required={purpose==='CHANGE_IDENTITY'}><option value="">Nhờ quản trị viên đối chiếu bằng mã định danh trong hồ sơ</option>{organizations.filter(o=>o.type===type).map(o=><option key={o.id} value={o.id}>{o.name} · {o.status}</option>)}</select></label>}{purpose==='CHANGE_REPRESENTATIVE'&&<label>Email người được đề nghị làm đại diện<input required type="email" value={nominee} onChange={e=>{setNominee(e.target.value);setDirty(true);}}/><small>Người được đề nghị đăng nhập và đồng ý ở mục Đề nghị đại diện trước khi bạn gửi hồ sơ.</small></label>}<label>Tham chiếu hồ sơ cũ đã kết thúc (không bắt buộc)<input value={previous} onChange={e=>{setPrevious(e.target.value);setDirty(true);}}/></label></>}
      <label>Loại tổ chức<select aria-label="Loại tổ chức" disabled={id!=='new'} value={type} onChange={e=>{setType(e.target.value);change({identityKey:{code:'',namespace:e.target.value==='ENTERPRISE'?'ENTERPRISE_REG_CODE':'SCHOOL_AUTHORITY_CODE'}});}}><option value="ENTERPRISE">Doanh nghiệp</option><option value="UNIVERSITY">Nhà trường</option></select></label>
      <label>Tên đăng ký<input required maxLength={200} value={data.registeredName} onChange={e=>change({registeredName:e.target.value})}/></label>
      <label>{type==='ENTERPRISE'?'Mã số thuế / mã đăng ký':'Mã cơ quan quản lý trường'}<input required minLength={2} maxLength={64} pattern="[A-Z0-9][A-Z0-9._:/-]{1,63}" value={data.identityKey.code} onChange={e=>change({identityKey:{...data.identityKey,code:e.target.value.toUpperCase()}})}/></label>
      <label>Địa chỉ<textarea required maxLength={500} value={data.address} onChange={e=>change({address:e.target.value})}/></label>
      <label>Website (không bắt buộc)<input type="url" maxLength={2048} value={data.website||''} onChange={e=>change({website:e.target.value||null})}/></label>
      <label>Người liên hệ<input required minLength={2} maxLength={150} value={data.contactName} onChange={e=>change({contactName:e.target.value})}/></label>
      <label>Email liên hệ<input required type="email" maxLength={254} value={data.contactEmail} onChange={e=>change({contactEmail:e.target.value})}/></label>
      <label>Điện thoại<input required pattern="[+0-9 ()-]{7,25}" value={data.contactPhone} onChange={e=>change({contactPhone:e.target.value})}/></label>
      <label>Căn cứ quyền đại diện<textarea required minLength={10} maxLength={2000} value={data.representativeBasis} onChange={e=>change({representativeBasis:e.target.value})}/></label>
      <label>Chính sách hồ sơ<select aria-label="Chính sách hồ sơ" value={data.policyVersion} onChange={e=>change({policyVersion:e.target.value})}><option value="ORG-OPERATIONAL-2">Hồ sơ vận hành — cần dữ liệu thật hoặc kiểm tra độc lập</option><option value="ORG-DEMO-2">Hồ sơ minh họa — dữ liệu MOCK được gắn nhãn</option>{['ORG-DEMO-1','ORG-OPERATIONAL-1'].includes(data.policyVersion)&&<option value={data.policyVersion}>{data.policyVersion} (chính sách đã lưu)</option>}</select></label>
      <label><input type="checkbox" checked={data.representationConsent} onChange={e=>change({representationConsent:e.target.checked})}/> Tôi xác nhận quyền đại diện và chịu trách nhiệm về hồ sơ.</label>
      {editable&&<button>{busy?'Đang lưu…':id==='new'?'Lưu hồ sơ để tải minh chứng':'Lưu thay đổi'}</button>}
    </fieldset></form>
    {app&&<section className="org-card"><h3>Minh chứng quyền đại diện</h3><p>PDF, PNG, JPEG tối đa 10 MiB/tệp; tối đa 20 tệp. Cần hai tệp riêng cho giấy đăng ký và quyền đại diện.</p>
      {editable&&<div className="org-form"><label>Loại minh chứng<select aria-label="Loại minh chứng" value={category} onChange={e=>setCategory(e.target.value)} disabled={busy}>{Object.entries(categories).filter(([c])=>c!=='RESTORE_REMEDIATION'||app.purpose==='RESTORE').map(([c,t])=><option key={c} value={c}>{t}</option>)}</select></label><label>Chọn tệp<input type="file" accept=".pdf,.png,.jpg,.jpeg" disabled={busy||data.evidence.length>=20} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void run(()=>upload(file));}}/></label>{busy&&<progress aria-label="Đang xử lý minh chứng"/>}</div>}
      <ul>{data.evidence.map(e=><li key={e.fileId}>{categories[e.category]} · {metadata[e.fileId]?.originalName||e.fileId} · <strong>{metadata[e.fileId]?.scanStatus==='CLEAN'?'Đạt kiểm tra an toàn':metadata[e.fileId]?.scanStatus==='REJECTED'?'Tệp bị từ chối':'Đang kiểm tra an toàn'}</strong> <button disabled={busy||metadata[e.fileId]?.scanStatus!=='CLEAN'} onClick={()=>void run(async()=>{const blob=await apiBlob('/files/'+e.fileId+'/content');const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=metadata[e.fileId]?.originalName||'minh-chung';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);})}>Tải xuống</button>{editable&&<button disabled={busy} onClick={()=>change({evidence:data.evidence.filter(x=>x.fileId!==e.fileId)})}>Bỏ khỏi hồ sơ</button>}</li>)}</ul>
    </section>}
    {app&&app.organizationType==='ENTERPRISE'&&<RegistrationSignatureSection applicationId={app.id} version={app.version} taxCode={app.data.identityKey.code}/>}
    {app&&<section className="org-card"><h3>Kết quả kiểm tra hỗ trợ</h3><p>Kết quả MST và kiểm tra an toàn chưa xác nhận quyền đại diện. Quản trị viên quyết định trên hồ sơ đã nộp.</p>{type==='ENTERPRISE'&&editable&&<button disabled={busy||dirty} onClick={()=>void run(async()=>{setCheck(await command<Check>('/organization-applications/'+id+'/tax-lookups','POST',{expectedVersion:app.version}));})}>Đối chiếu MST theo bản đã lưu</button>}{check&&<><p>{check.state==='COMPLETED'?'Đã kiểm tra':check.state==='FAILED'?'Không thể hoàn tất kiểm tra':'Đang kiểm tra'} · Lần thử {check.attemptCount}/4 · {check.context.inputKind==='DRAFT'?'Bản nháp':'Bản nộp '+check.context.submissionNo} · Phiên bản {check.context.inputVersion}</p><ul>{check.results.map(r=><li key={r.checkType}>{checkTypes[r.checkType]||r.checkType}: {outcomes[r.outcome]||r.outcome} · <strong>{r.sourceMode==='MOCK'?'Minh họa (MOCK)':r.sourceMode==='LIVE'?'Nguồn trực tuyến':'Đối chiếu độc lập'}</strong> {r.provider||''}{r.reasonCode==='SOURCE_MODE_MISMATCH'&&<p>Chính sách vận hành cần nguồn thật hoặc quản trị viên đối chiếu độc lập; dữ liệu minh họa chưa đáp ứng.</p>}{r.sourceName&&<p>{r.sourceName} · {r.sourceAddress}</p>}</li>)}</ul></>}</section>}
    {app&&notices.length>0&&<section className="org-card"><h3>Thư thông báo</h3><ul>{notices.map(n=><li key={n.id}>{n.state==='SENT'?'Đã gửi':n.state==='FAILED'?'Gửi chưa thành công':n.state==='CANCELLED'?'Đã hủy':'Đang gửi'} · {n.attempts}/4 lần thử</li>)}</ul></section>}
    {app&&<div className="org-actions">{editable&&<button disabled={busy||dirty||!clean||!data.representationConsent} onClick={()=>void run(()=>transition(true))}>Gửi hồ sơ xét duyệt</button>}{['DRAFT','NEEDS_CHANGES','SUBMITTED'].includes(app.state)&&<button disabled={busy||dirty} onClick={()=>{if(confirm('Rút hồ sơ này?'))void run(()=>transition(false));}}>Rút hồ sơ</button>}{editable&&(dirty||!clean)&&<small>{dirty?'Lưu thay đổi trước khi gửi.':'Chờ tất cả minh chứng đạt kiểm tra an toàn và đủ hai loại bắt buộc.'}</small>}</div>}
    </>}
  </section>;
}
