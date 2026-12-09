import {createRoot} from 'react-dom/client';
import {ScreeningWorkspace} from '../../src/modules/screening/ScreeningWorkspace';
import {ScreeningNavigation} from '../../src/modules/screening/ScreeningNavigation';
import '../../src/style.css';
const q=new URLSearchParams(location.search),userId=q.get('self')||'11111111-1111-4111-8111-111111111111';
createRoot(document.getElementById('root')!).render(<main style={{padding:12,maxWidth:1000}}><ScreeningNavigation userId={userId} active navigate={()=>{}}/><ScreeningWorkspace userId={userId} initialCaseId={q.get('case')||undefined}/></main>);
