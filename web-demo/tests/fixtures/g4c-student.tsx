import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {TaskBoard} from '../../src/modules/internship/pages/TaskBoard';
import {StudentChecklist} from '../../src/modules/internship/pages/StudentChecklist';
import {StudentWeeklyReports} from '../../src/modules/internship/pages/StudentWeeklyReports';
import {InternshipNextActions} from '../../src/modules/internship/pages/InternshipNextActions';
import {SubmissionWorkspace} from '../../src/modules/internship/pages/SubmissionWorkspace';
import {NotificationHub} from '../../src/modules/notifications/NotificationHub';
import type {TaskAssignment} from '../../src/modules/internship/workflow';
import '../../src/style.css';
import '../../src/modules/internship/styles.css';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function Fixture(){
  const mode=new URLSearchParams(location.search).get('view')||'priorities';
  const [who,setWho]=useState(id(4)),[caseId,setCase]=useState(id(3)),[task,setTask]=useState(id(1)),[role,setRole]=useState(new URLSearchParams(location.search).get('role')==='mentor'?'mentor':'student'),[denied,setDenied]=useState(false),[refresh,setRefresh]=useState(0),[opened,setOpened]=useState('');
  const [assignment,setAssignment]=useState<TaskAssignment>({assignmentId:id(2),caseId:id(3),studentUserId:id(4),state:'IN_PROGRESS',version:2,currentSubmissionId:null});
  const loss=()=>setDenied(true);
  return <main style={{maxWidth:1380,margin:'0 auto',padding:'18px 24px',background:'#fff',minHeight:'100vh'}}>
    <header style={{borderBottom:'3px solid #089b87',paddingBottom:10,marginBottom:14}}><strong style={{fontSize:24,color:'#087b6c'}}>UTBridora · Không gian thực tập</strong><p>DỮ LIỆU MÔ PHỎNG · MOCK · Provider giả · Không phải dữ liệu người dùng</p></header>
    <details><summary>Điều khiển fixture kiểm thử</summary><button onClick={()=>setCase(id(13))}>Đổi hồ sơ mô phỏng</button><button onClick={()=>setTask(id(11))}>Đổi nhiệm vụ mô phỏng</button><button onClick={()=>{setWho(id(14));setCase(id(13));}}>Đổi tài khoản mô phỏng</button><button onClick={()=>setRole('mentor')}>Đổi vai trò mô phỏng</button><button onClick={()=>{window.dispatchEvent(new Event('session-expired'));setDenied(true);}}>Đăng xuất mô phỏng</button><button onClick={()=>setRefresh(v=>v+1)}>Làm mới mô phỏng</button></details>
    {denied?<p role="alert">Quyền hoặc phiên làm việc đã thay đổi. Đã đóng dữ liệu cũ.</p>:<div key={who+caseId+role}>
      {mode==='reminder'?<NotificationHub userId={who} embedded initialCategory="reports"/>:mode==='board'?<TaskBoard student={role==='student'} viewerUserId={who} initialView="board" showReports={false}/>:mode==='checklist'?<StudentChecklist userId={who} taskId={task} taskVersion={1} taskTitle={task===id(1)?'Xây dựng API quản lý sản phẩm':'Đối chiếu dữ liệu SQL'} assignment={{...assignment,caseId}} denied={loss}/>:mode==='weekly'?<StudentWeeklyReports caseId={caseId} initialWeek="2026-12-21" denied={loss} reviewerLabel={()=>'Mentor hướng dẫn'} onSharingChange={()=>{}} scopeBlocked={false}/>:mode==='history'?<div className="student-task-drawer" style={{margin:'0 auto'}}><SubmissionWorkspace taskId={id(1)} assignment={{...assignment,state:'REVISION_REQUIRED',version:4,currentSubmissionId:id(5)}} student mentor={false} denied={loss} updated={setAssignment} viewerUserId={who}/></div>:<InternshipNextActions caseId={caseId} contextId={role==='mentor'?id(20):undefined} refresh={refresh} denied={loss} onTask={(t,a)=>setOpened(t+':'+a)}/>}
    </div>}{opened&&<p role="status">Đã mở đúng nhiệm vụ · {opened}</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
