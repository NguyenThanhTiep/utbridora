import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import type {Grant} from '../../src/api';
import {ScreeningWorkspace} from '../../src/modules/screening/ScreeningWorkspace';
import '../../src/style.css';
const user='11111111-1111-4111-8111-111111111111',enterprise='22222222-2222-4222-8222-222222222222';
function Harness(){
  const [grants,setGrants]=useState<Grant[]>(location.search.includes('references=1')?[{role:'ENTERPRISE',organizationId:enterprise,permissions:['enterprise:cooperation:submit']}]:[]);
  useEffect(()=>{const change=(event:Event)=>setGrants((event as CustomEvent<Grant[]>).detail);window.addEventListener('test-screening-grants',change);return()=>window.removeEventListener('test-screening-grants',change);},[]);
  return <main style={{padding:24,maxWidth:1540,margin:'0 auto'}}><ScreeningWorkspace userId={user} grants={grants}/></main>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
