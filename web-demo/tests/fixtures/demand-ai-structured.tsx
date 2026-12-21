import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {BrowserRouting} from '../../src/routing/BrowserRouting';
import {DemandEditor} from '../../src/modules/cooperation/demand/DemandEditor';
import {api} from '../../src/api';
import type {Demand} from '../../src/modules/cooperation/types';
import '../../src/style.css';
import '../../src/modules/cooperation/styles.css';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function Fixture(){const [record,setRecord]=useState<Demand|null>(null),[epoch,setEpoch]=useState(0),[saved,setSaved]=useState(false);return <main style={{padding:20,maxWidth:1440,margin:'auto'}}>
  <p>Dữ liệu mô phỏng · Provider giả · AI-01 desktop</p>
  {saved&&<><p role="status">Đã lưu bản nháp mô phỏng; chưa gửi hoặc phát hành.</p><button onClick={async()=>{const page=await api<{content:Demand[]}>('/enterprise/demands?termId='+id(3),{headers:{'X-Organization-Id':id(1)}});const loaded=page.content.find(d=>d.demandId===record?.demandId);if(!loaded)throw Error('Exact saved draft missing');setRecord(loaded);setEpoch(n=>n+1);}}>Đọc lại nháp mô phỏng</button></>}
  <DemandEditor key={epoch} organizationId={id(1)} existing={record} schoolOrgId={id(2)} termId={id(3)} onBusy={()=>{}} onUnconfirmed={()=>{}} onClose={()=>{}} onSaved={value=>{setRecord(value);setSaved(true);setEpoch(n=>n+1);}}/>
</main>;}
createRoot(document.getElementById('root')!).render(<BrowserRouting><Fixture/></BrowserRouting>);
