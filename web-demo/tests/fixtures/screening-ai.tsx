import {createRoot} from 'react-dom/client';
import {ScreeningWorkspace} from '../../src/modules/screening/ScreeningWorkspace';
import '../../src/style.css';
const q=new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(<main style={{padding:20,maxWidth:1440,margin:'auto'}}><p style={{position:'sticky',top:0,zIndex:1000,background:'#f4f7fa',padding:'6px 0',fontSize:12,color:'#52655f',margin:'0 0 8px'}}>Dữ liệu mô phỏng · Provider giả Gemini/Ollama/Java · AI-02 desktop</p><ScreeningWorkspace userId="11111111-1111-4111-8111-111111111111" initialCooperationId={q.get('cooperationId')||undefined} initialPlanId={q.get('planId')||undefined}/></main>);
