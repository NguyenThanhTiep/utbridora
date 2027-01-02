import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import {BrowserRouting,useBrowserRouting} from '../../src/routing/BrowserRouting';
import {view} from '../../src/routing/routes';
import {PortalAssistant} from '../../src/components/PortalAssistant';
import '../../src/style.css';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function Fixture(){const router=useBrowserRouting(),[audience,setAudience]=useState('enterprise');
  const scope=(org:number,term:number)=>view('demands',{portalPage:'overview',orgId:id(org),schoolId:id(3),termId:id(term)});
  useEffect(()=>{router.go(scope(1,4),{replace:true,guard:false});},[]);
  return <main><button onClick={()=>router.go(scope(2,4))}>Tổ chức khác</button><button onClick={()=>router.go(scope(1,5))}>Kỳ khác</button><button onClick={()=>{setAudience('school');router.go(view('school',{portalPage:'overview',orgId:id(3),schoolId:id(3),termId:id(4)}));}}>Vai trò khác</button>
    <PortalAssistant audience={audience} subRole={audience==='enterprise'?'HR':undefined} currentScreen={audience==='enterprise'?'demands':'school'}/></main>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouting><Fixture/></BrowserRouting>);
