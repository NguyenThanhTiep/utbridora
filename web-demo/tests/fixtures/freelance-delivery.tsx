import {createRoot} from 'react-dom/client';import {useState} from 'react';
import {AgreementWorkspace} from '../../src/modules/freelance/AgreementWorkspace';
import '../../src/style.css';import '../../src/modules/freelance/freelance.css';
function Fixture(){const [busy,setBusy]=useState(false),[lost,setLost]=useState(false);return <main className="freelance-workspace" style={{padding:24,maxWidth:1200,margin:'auto'}}><button disabled={busy}>Chuyển agreement khác</button>{lost?<p>Quyền đã thay đổi</p>:<AgreementWorkspace userId="11111111-1111-4111-8111-111111111111" id="33333333-3333-4333-8333-333333333333" changed={()=>{}} lost={()=>setLost(true)} onBusyChange={setBusy}/>}</main>;}createRoot(document.getElementById('root')!).render(<Fixture/>);
