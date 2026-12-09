import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import {api,type Me} from '../../src/api';
import {SessionRecovery} from '../../src/auth/SessionRecovery';
import {useSessionActivity} from '../../src/auth/sessionActivity';
import {FormDraftRecovery} from '../../src/ui/FormDraftRecovery';
import '../../src/style.css';
const q=new URLSearchParams(location.search);
const user:Me={userId:q.get('viewer')||'viewer-a',email:'viewer@example.test',displayName:'Người thử',memberships:[]};
function Fixture(){
 const [paused,setPaused]=useState(false),[title,setTitle]=useState(''),[note,setNote]=useState('');
 useSessionActivity(user.userId,paused);
 useEffect(()=>{const expired=()=>setPaused(true);window.addEventListener('session-expired',expired);return()=>window.removeEventListener('session-expired',expired);},[]);
 return <main><FormDraftRecovery userId={user.userId} scope={q.get('scope')||'group-a'}/>
  <form aria-label="Bản nhập kiểm thử" onSubmit={e=>e.preventDefault()}>
   <label htmlFor="draft-title">Tiêu đề</label><input id="draft-title" value={title} onChange={e=>setTitle(e.target.value)}/>
   <label htmlFor="draft-note">Ghi chú</label><textarea id="draft-note" value={note} onChange={e=>setNote(e.target.value)}/>
   <label>Mật khẩu<input type="password"/></label><input type="hidden" name="expectedVersion" value="7"/>
   <button onClick={()=>void api('/probe',{method:'POST',headers:{'Idempotency-Key':'original-key'},body:JSON.stringify({title,note,expectedVersion:7})}).catch(()=>{})}>Lưu thử</button>
  </form>
  {paused&&<SessionRecovery user={user} restored={async()=>setPaused(false)} discard={()=>setPaused(false)}/>}
 </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
