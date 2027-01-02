import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {BrowserRouting} from '../../src/routing/BrowserRouting';
import {DemandEditor} from '../../src/modules/cooperation/demand/DemandEditor';
import {CooperationNextSteps} from '../../src/modules/cooperation/CooperationNextSteps';
import type {Demand} from '../../src/modules/cooperation/types';
import '../../src/style.css';
import '../../src/modules/cooperation/styles.css';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const original:Demand={demandId:id(4),enterpriseOrgId:id(1),state:'DRAFT',version:1,criteriaVersion:1,validationState:'VALID',cooperationId:null,softDeletedAt:null,data:{schoolOrgId:id(2),termId:id(3),academicCatalogVersion:'academic-v1',taxonomyVersion:'skills-v1',title:'Bản nháp doanh nghiệp',quantity:5,description:'Nội dung đang soạn',location:'Đà Nẵng',benefits:'Quyền lợi đang soạn',deadline:'2027-01-01T10:00:00Z',required:{majorCodes:[],skills:[],dateRange:{startDate:'2027-02-01',endDate:'2027-05-01'}},preferred:[]}};
function Fixture(){const [record,setRecord]=useState(original),[org,setOrg]=useState(id(1)),[cooperation,setCooperation]=useState(id(5));const view=new URLSearchParams(location.search).get('view');const side=new URLSearchParams(location.search).get('side')==='school'?'school':'enterprise';return <main style={{padding:24,maxWidth:1440,margin:'auto'}}>
  <p style={{fontSize:12,color:'#52655f',margin:'0 0 8px'}}>Dữ liệu mô phỏng · Provider giả (Gemini / Ollama / Java nội bộ) · desktop</p>{!new URLSearchParams(location.search).has('capture')&&<div className="button-row"><button onClick={()=>setRecord({...record,version:record.version+1,data:{...record.data,termId:id(9)}})}>Đổi kỳ mô phỏng</button><button onClick={()=>setOrg(id(8))}>Đổi tổ chức mô phỏng</button></div>}
  {view==='steps'&&<button onClick={()=>setCooperation(id(6))}>Đổi hồ sơ mô phỏng</button>}
  {view==='steps'?<CooperationNextSteps organizationId={org} id={cooperation} version={record.version} side={side}/>:<DemandEditor key={record.version+org} organizationId={org} existing={view==='create'?null:record} schoolOrgId={id(2)} termId={id(3)} onBusy={()=>{}} onUnconfirmed={()=>{}} onClose={()=>{}} onSaved={()=>{throw new Error('No save expected in preview tests');}}/>}
</main>;}
createRoot(document.getElementById('root')!).render(<BrowserRouting><Fixture/></BrowserRouting>);
