// Synthetic API fixture. Production panels/transport; no backend authorization claim.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MentorEvaluation, SchoolEvaluations, VisibilityEditor } from '../../src/modules/internship/pages/EvaluationPanels';
import { StudentEvaluation } from '../../src/modules/internship/pages/StudentEvaluation';
import { EvaluationsPage } from '../../src/modules/internship/pages/EvaluationsPage';
import { me } from './internship';
import '../../src/style.css';
import '../../src/modules/internship/styles.css';
export const caseId='00000000-0000-4000-8000-000000000001', termId='00000000-0000-4000-8000-000000000002';
function Harness() {
  const mode=new URLSearchParams(location.search).get('role') || 'mentor';
  const [closed,setClosed]=useState(false),[other,setOther]=useState(false);
  const scope=other?'00000000-0000-4000-8000-000000000099':caseId,denied=()=>setClosed(true);
  if(mode==='school-root')return <EvaluationsPage me={{...me,memberships:[{role:'SCHOOL_STAFF',organizationId:'school'}]}} grants={[{role:'SCHOOL_STAFF',organizationId:'school',permissions:['t3:grades:publish','t3:result_policy:manage','t3:workspace:read']}]}/>;
  if(mode==='root')return <EvaluationsPage me={me} grants={[{...me.memberships[0],permissions:['internship:enterprise:evaluate','t3:grade_visibility:manage','t3:workspace:read']}]}/>;
  if(mode==='student-root')return <main style={{padding:12}}><EvaluationsPage me={me} grants={[{role:'STUDENT',organizationId:'school',permissions:[]}]}/></main>;
  return <main className="t3-evaluations stack" style={{padding:12}}><button onClick={()=>setOther(v=>!v)}>Đổi hồ sơ fixture</button>
    {closed?<p role="alert">Đã đóng dữ liệu fixture</p>:<div key={scope}>
      {mode==='mentor'?<MentorEvaluation caseId={scope} termId={termId} contextId="mentor-context" denied={denied}/>
        :mode==='student'?<StudentEvaluation caseId={scope} denied={denied}/>
        :mode==='school'?<SchoolEvaluations schoolId="school" termId={termId} canPublish canPolicy denied={denied}/>
        :<VisibilityEditor title="Policy fixture" path="/t3/organizations/org/grade-visibility" contextId="hr-context" validate={p=>p.termId===termId} denied={denied}/>}
    </div>}</main>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
