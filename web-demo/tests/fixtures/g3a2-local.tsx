import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import {api} from '../../src/api';
import {BrowserRouting} from '../../src/routing/BrowserRouting';
import {DemandEditor} from '../../src/modules/cooperation/demand/DemandEditor';
import {EnterpriseCooperationSummary} from '../../src/modules/cooperation/workflow/EnterpriseCooperationSummary';
import {SchoolCooperationSummary} from '../../src/modules/cooperation/workflow/SchoolCooperationSummary';
import {ScreeningWorkspace} from '../../src/modules/screening/ScreeningWorkspace';
import type {Demand} from '../../src/modules/cooperation/types';
import type {Detail} from '../../src/modules/cooperation/workflow/types';
import '../../src/style.css';
import '../../src/modules/cooperation/styles.css';
import '../../src/modules/cooperation/workflow/enterprise-cooperations.css';
function Fixture(){
  const q=new URLSearchParams(location.search),org=q.get('org')!,school=q.get('school')!,term=q.get('term')!,cooperation=q.get('cooperation'),side=q.get('side')==='school'?'school':'enterprise';
  const [record,setRecord]=useState<Demand|null>(null),[epoch,setEpoch]=useState(0),[saved,setSaved]=useState(false),[detail,setDetail]=useState<Detail|null>(null),[error,setError]=useState('');
  useEffect(()=>{let current=true;if(cooperation)api<Detail>(`/${side}/cooperations/${cooperation}`,{headers:{'X-Organization-Id':side==='school'?school:org}}).then(d=>{if(current)setDetail(d);}).catch(()=>{if(current)setError('Không đọc được hồ sơ kiểm thử cách ly.');});return()=>{current=false;};},[cooperation,side,org,school]);
  return <main style={{padding:24,maxWidth:1440,margin:'auto'}}><p style={{background:'#e4f4ef',padding:10,fontWeight:600}}>FULL_STACK_ISOLATED · Dữ liệu mô phỏng · HTTP/auth/CSRF/Flyway/MySQL thật cách ly · {q.has('live')?'LOCAL_RUNTIME_REAL_GEMINI (lượt gọi được kiểm soát)':'LOCAL_RUNTIME_FAKE_PROVIDER'}</p>
    {error&&<p role="alert">{error}</p>}
    {q.has('screening')?<ScreeningWorkspace userId={q.get('user')!} initialCooperationId={cooperation!} initialPlanId={q.get('plan')||undefined}/>:cooperation?detail&&(side==='school'?<SchoolCooperationSummary detail={detail} termName="Kỳ mô phỏng 2026–2027" close={()=>{}}/>:<EnterpriseCooperationSummary detail={detail} schoolName="Trường mô phỏng G3A2L" termName="Kỳ mô phỏng 2026–2027" busy={false} close={()=>{}}/>):<>
      {saved&&<><p role="status">Đã lưu bản nháp trong MySQL cách ly; chưa gửi hợp tác.</p><button type="button" onClick={async()=>{const r=await api<{content:Demand[]}>('/enterprise/demands?termId='+term,{headers:{'X-Organization-Id':org}});const exact=r.content.find(d=>d.demandId===record?.demandId);if(!exact)throw new Error('Exact isolated record missing');setRecord(exact);setEpoch(n=>n+1);}}>Đọc lại nháp cách ly</button></>}
      <DemandEditor key={epoch} organizationId={org} existing={record} schoolOrgId={school} termId={term} onBusy={()=>{}} onUnconfirmed={()=>{}} onClose={()=>{}} onSaved={d=>{setRecord(d);setSaved(true);setEpoch(n=>n+1);}}/>
    </>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouting><Fixture/></BrowserRouting>);
