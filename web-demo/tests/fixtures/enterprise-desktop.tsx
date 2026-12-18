import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {Track} from 'livekit-client';
import {GroupWorkspaceDetail} from '../../src/modules/internship/pages/GroupWorkspaceDetail';
import {HrGroupManagement} from '../../src/modules/internship/pages/HrGroupManagement';
import {TaskBoard} from '../../src/modules/internship/pages/TaskBoard';
import {InternshipTasksPage} from '../../src/modules/student/pages/InternshipTasksPage';
import {FreelanceWorkspace} from '../../src/modules/freelance/FreelanceWorkspace';
import {MeetingStage, type StageParticipant} from '../../src/modules/collaboration/MeetingStage';
import '../../src/modules/collaboration/meeting-call.css';
import {SchoolEvaluations} from '../../src/modules/internship/pages/SchoolGradePanels';
import {CaseOperations} from '../../src/modules/internship/pages/CaseOperations';
import {cohort,group,hr,mentor,me,ids} from './internship';
import type {WorkspaceAssignment} from '../../src/modules/internship/types';
import '../../src/style.css';
import '../../src/modules/collaboration/meetings.css';
import '../../src/modules/internship/redesign-t3-content.css';
const input=new URLSearchParams(location.search),mode=input.get('mode')||'hr';
function MediaFixture(){
 const [share,setShare]=useState(input.get('share')!=='off');
 const track=(kind:Track.Kind)=>({kind,attach:(node:HTMLElement)=>node.setAttribute('data-synthetic-track','true'),detach:(node:HTMLElement)=>node.removeAttribute('data-synthetic-track')}) as unknown as Track;
 const participants:StageParticipant[]=[{identity:ids.user,label:'Bạn',own:true,camera:false,microphone:false,tracks:[]},
  {identity:ids.other,label:'Người hướng dẫn',own:false,camera:true,microphone:true,tracks:[{id:'camera',source:Track.Source.Camera,track:track(Track.Kind.Video)},
   {id:'audio',source:Track.Source.Microphone,track:track(Track.Kind.Audio)},...(share?[{id:'share',source:Track.Source.ScreenShare,track:track(Track.Kind.Video)}]:[])]}];
 return <section className="meeting-room enterprise-workspace"><h2>Buổi trao đổi sản phẩm</h2><p>Hình minh họa track từ fixture, không phải cuộc gọi thật.</p><div className="meeting-call meeting-call--inline"><MeetingStage participants={participants}/></div><button onClick={()=>setShare(!share)}>Đổi trạng thái chia sẻ</button></section>;
}
function Fixture(){
 const assignment=(mode==='mentor'?mentor:hr) as WorkspaceAssignment;
 if(mode==='meeting')return <MediaFixture/>;
 if(mode==='student')return <InternshipTasksPage me={{...me,memberships:[{role:'STUDENT',organizationId:ids.school}]}}/>;
 if(mode==='freelance')return <FreelanceWorkspace userId={ids.user} initialRecordId={input.get('record')||undefined} initialResourceType={input.get('type')||undefined}/>;
 if(mode==='grades')return <SchoolEvaluations schoolId={ids.school} termId={ids.term} canPublish canPolicy denied={()=>{}}/>;
 if(mode==='closure')return <CaseOperations scope={{mode:'school',userId:ids.user,schoolId:ids.school,termId:ids.term,permissions:['t3:cases:close']}} initialCaseId={ids.case}/>;
 return <GroupWorkspaceDetail assignment={assignment} cohort={cohort} group={group} live back={()=>{}} denied={()=>{}}
  members={mode==='hr'?<HrGroupManagement assignment={assignment} group={group} groups={[group]} changed={()=>{}}/>:<p>Hồ sơ trong nhóm đang được phân công: {group.caseIds.length}</p>}
  tasks={<TaskBoard assignment={assignment} group={group} initialView="board" showReports={false}/>} mentors={null}/>;
}
createRoot(document.getElementById('root')!).render(input.has('shell')
 ? <div className={mode==='student'?'workspace workspace-student':'workspace workspace-native-t3'}>
   <aside className="sidebar" aria-hidden="true" />
   <div className="workspace-main"><main className="content" id="main-content"><div className="app-page-stage"><Fixture/></div></main></div>
 </div>
 : <main style={{padding:24,maxWidth:1600,margin:'auto',minWidth:0}}><Fixture/></main>);
