import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {api} from '../../src/api';
import {FormDraftRecovery} from '../../src/ui/FormDraftRecovery';
import {MyProfilePage} from '../../src/modules/student/pages/MyProfilePage';
import {VerificationEditor} from '../../src/modules/cooperation/workflow/VerificationEditor';
import {useCommand} from '../../src/modules/cooperation/workflow/useCommand';
import {canLeaveDemand} from '../../src/modules/cooperation/navigation';
import {WeeklyReports} from '../../src/modules/internship/pages/WeeklyReports';
import '../../src/style.css';
const mode=new URLSearchParams(location.search).get('mode');
function Fixture(){
 const [value,setValue]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[left,setLeft]=useState(false);
 const [second,setSecond]=useState('');
 const action=useCommand('enterprise-1',()=>setStatus('saved'));
 const save=()=>{setBusy(true);void api('/students/me/profile',{method:'PUT',body:JSON.stringify({value}),headers:{'Idempotency-Key':'same-key'}}).then(()=>setStatus('saved')).catch(e=>setStatus(e.message)).finally(()=>setBusy(false));};
 return <main><FormDraftRecovery userId="audit-user" scope="audit"/>
 {mode==='profile'?<><button onClick={()=>{if(canLeaveDemand())setLeft(true);}}>Rời hồ sơ</button>{left?<p>Đã rời</p>:<MyProfilePage me={{userId:'student-1',email:'student@example.test',displayName:'Sinh viên thử',memberships:[]}} schools={[{role:'STUDENT',organizationId:'school-1',permissions:[]}]}/>}</>
 :mode==='verification'?<VerificationEditor org="enterprise-1" existing={null} busy={action.busy} onCancel={()=>{}} save={data=>action.command('/enterprise/verifications','POST',data)} rejectedFields={action.fieldErrors.map(field=>field.field)} submitError={action.message}/>
 :mode==='mentor'?<WeeklyReports contextId="context-1" caseIds={['00000000-0000-4000-8000-000000000301']} student={false} mentor denied={()=>setLeft(true)}/>
 :mode==='rows'?<form data-draft-id="repeated-rows">{(new URLSearchParams(location.search).has('reverse')?['b','a']:['a','b']).map(row=><fieldset key={row} data-draft-row={row}><legend>Hàng {row}</legend><label>Nội dung<input value={row==='a'?value:second} onChange={e=>row==='a'?setValue(e.target.value):setSecond(e.target.value)}/></label></fieldset>)}</form>
 :<form aria-label="Bản thử" data-draft-id="audit-form" onSubmit={e=>{e.preventDefault();save();}}><label>Nội dung<input value={value} disabled={busy&&mode!=='inflight'} onChange={e=>setValue(e.target.value)}/></label>{mode==='ambiguous'&&<label>Nội dung<input value={second} onChange={e=>setSecond(e.target.value)}/></label>}<button disabled={busy}>Lưu</button></form>}
 <p role="status">{busy?'busy':status}</p>
 </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
