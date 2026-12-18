import {createRoot} from 'react-dom/client';
import {FreelanceWorkspace} from '../../src/modules/freelance/FreelanceWorkspace';
import '../../src/style.css';
const q=new URLSearchParams(location.search),userId=q.get('self')||'11111111-1111-4111-8111-111111111111';
createRoot(document.getElementById('root')!).render(<main style={{padding:24,maxWidth:1500,margin:'auto'}}><FreelanceWorkspace userId={userId}/></main>);
