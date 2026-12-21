import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {AiTaskPlanner} from '../../src/modules/internship/pages/AiTaskPlanner';
import {api} from '../../src/api';
import '../../src/style.css';
export const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function Fixture(){
  const [epoch,setEpoch]=useState(0),[group,setGroup]=useState(id(7)),[target,setTarget]=useState(''),[saved,setSaved]=useState<{taskId:string;title:string}[]>([]);
  return <main style={{maxWidth:1180,margin:'24px auto',padding:16}}><p role="note">Dữ liệu mô phỏng · provider giả · không gửi AI thật</p><h1>Không gian Mentor · Nhóm khảo sát</h1>
    <div className="actions"><button onClick={()=>setGroup(old=>old===id(7)?id(8):id(7))}>Đổi nhóm mô phỏng</button><button onClick={()=>{setEpoch(v=>v+1);setTarget('');}}>Đăng nhập lại mô phỏng</button>
      <button onClick={()=>void api<{taskId:string;title:string}[]>('/t3/mock-saved').then(setSaved)}>Đọc nhiệm vụ đã lưu mô phỏng</button></div>
    {target&&<p role="status">Đã mở đúng đối tượng: {target}</p>}
    <AiTaskPlanner key={epoch} groupId={group} contextId={id(6)} onViewTask={(task,assignment)=>setTarget(task+':'+(assignment||''))} onViewBoard={()=>setTarget('board')}/>
    {saved.length>0&&<section aria-label="Nhiệm vụ sau đăng nhập"><h2>Nhiệm vụ đã lưu</h2>{saved.map(t=><p key={t.taskId}>{t.title}</p>)}</section>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
