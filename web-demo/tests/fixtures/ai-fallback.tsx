import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {AiTaskPlanner} from '../../src/modules/internship/pages/AiTaskPlanner';
import {SubmissionWorkspace} from '../../src/modules/internship/pages/SubmissionWorkspace';
import {WeeklyReports} from '../../src/modules/internship/pages/WeeklyReports';
import {StudentWeeklyReports} from '../../src/modules/internship/pages/StudentWeeklyReports';
import type {TaskAssignment} from '../../src/modules/internship/workflow';
import '../../src/style.css';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const assignment:TaskAssignment={assignmentId:id(2),caseId:id(3),studentUserId:id(4),state:'SUBMITTED',version:2,currentSubmissionId:id(5)};
const view=new URLSearchParams(location.search).get('view');
const denied=()=>{throw new Error('Synthetic scope unexpectedly denied');};
function Fixture(){const [context,setContext]=useState(id(6));return <main style={{padding:20}}>
  {view==='planner-scope'&&<><button onClick={()=>setContext(id(9))}>Chuyển phạm vi thử nghiệm</button><button onClick={()=>setContext(id(6))}>Về phạm vi ban đầu</button></>}
  {view==='submission'?<SubmissionWorkspace taskId={id(1)} assignment={assignment} contextId={id(6)} student={false} mentor={true} denied={denied} updated={()=>{}}/>
    :view==='student-weekly'?<StudentWeeklyReports caseId={id(3)} contextId={id(6)} denied={denied} reviewerLabel={()=>'Synthetic Mentor'} onSharingChange={()=>{}} scopeBlocked={false}/>
    :view==='weekly'?<WeeklyReports caseIds={[id(3)]} contextId={id(6)} student={false} mentor={true} denied={denied}/>
    :<AiTaskPlanner groupId={id(7)} contextId={context}/>}
</main>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);
