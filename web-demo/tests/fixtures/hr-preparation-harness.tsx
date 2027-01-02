// Test entry only. Never imported by the production application.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {HrCohortManagement} from '../../src/modules/internship/pages/HrCohortActions';
import type {WorkspaceAssignment,Cohort} from '../../src/modules/internship/types';
import '../../src/style.css';
export const hrFixtureId=(n:number)=>'50000000-0000-4000-8000-'+String(n).padStart(12,'0');
function Fixture(){
  const [scope,setScope]=useState('1'),[cohortNumber,setCohortNumber]=useState('1'),[locked,setLocked]=useState(false),[denied,setDenied]=useState(false),[notice,setNotice]=useState('');
  const assignment:WorkspaceAssignment={id:hrFixtureId(10+Number(scope)),userId:hrFixtureId(1),kind:'HR',active:true,version:1,scope:{enterpriseOrgId:hrFixtureId(2+Number(scope)),schoolOrgId:hrFixtureId(4+Number(scope)),termId:hrFixtureId(6+Number(scope)),groupId:null,caseId:null},validFrom:'2026-01-01T00:00:00Z',validUntil:'2030-01-01T00:00:00Z',grantedBy:hrFixtureId(9),decisionRef:'SYNTHETIC'};
  const cohort:Cohort={cohortId:hrFixtureId(20+Number(cohortNumber)),enterpriseOrgId:assignment.scope.enterpriseOrgId!,schoolOrgId:assignment.scope.schoolOrgId,termId:assignment.scope.termId,code:'SYN-'+cohortNumber,name:'Đợt thực tập mô phỏng '+cohortNumber,version:1};
  return <main style={{padding:20,maxWidth:1440,margin:'auto'}}><p style={{background:'#eef5f7',padding:8}}>Dữ liệu mô phỏng · Phương án nội bộ · Không kết nối provider hoặc database thật</p><h1>Chuẩn bị đợt thực tập</h1>
    <div className="panel" style={{display:'flex',gap:20,marginBottom:16}}><label>Trường và kỳ mô phỏng<select aria-label="Trường và kỳ mô phỏng" disabled={locked} value={scope} onChange={e=>setScope(e.target.value)}><option value="1">Trường A · Kỳ 2027-1 · Doanh nghiệp A</option><option value="2">Trường B · Kỳ 2027-2 · Doanh nghiệp B</option></select></label><label>Đợt thực tập mô phỏng<select aria-label="Đợt thực tập mô phỏng" disabled={locked} value={cohortNumber} onChange={e=>setCohortNumber(e.target.value)}><option value="1">Đợt mô phỏng 1</option><option value="2">Đợt mô phỏng 2</option></select></label></div>
    {denied?<p role="alert">Quyền HR không còn hiệu lực. Chọn lại phân công được phép.</p>:<section className="panel"><h2>{cohort.name}</h2><HrCohortManagement key={assignment.id+':'+cohort.cohortId} assignment={assignment} cohort={cohort} section="groups" changed={()=>setNotice('Đã mở danh sách nhóm chuẩn.')} versionChanged={()=>{}} denied={()=>setDenied(true)} lockChanged={setLocked} onIntake={()=>setNotice('Đã mở luồng tiếp nhận chuẩn đúng đợt.')} onOpenSentInvitations={()=>setNotice('Đã mở quản lý lời mời đúng phạm vi.')}/></section>}{notice&&<p role="status">{notice}</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
