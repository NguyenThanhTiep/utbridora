import {useEffect,useState} from 'react';
import {api} from '../../../api';
import {Icon} from '../../../components';
import {useAiPreview} from '../AiDraftPreview';
import type {TaskAssignment} from '../workflow';
import {aiSourceLabel} from '../aiFallback';
import './student-assist.css';

type Draft={caseId:string;taskId:string;taskVersion:number;assignmentVersion:number;mode:string;steps:string[];notice:string};
export function StudentChecklist({taskId,taskVersion,assignment,userId,denied,taskTitle,onPrepare}:{taskId:string;taskVersion:number;assignment:TaskAssignment;userId?:string;denied:()=>void;taskTitle?:string;onPrepare?:()=>void}) {
  const ai=useAiPreview<Draft>([userId,assignment.caseId,taskId,taskVersion,assignment.assignmentId,assignment.version,assignment.state],denied);
  const [checked,setChecked]=useState<number[]>([]),[collapsed,setCollapsed]=useState(false),[notice,setNotice]=useState('');
  useEffect(()=>{setChecked([]);setCollapsed(false);setNotice('');},[ai.session.preview?.result]);
  const allowed=['NEW','IN_PROGRESS','REVISION_REQUIRED'].includes(assignment.state);
  async function generate(){if(!allowed||ai.session.busy)return;
    if(checked.length&&!window.confirm('Tạo lại sẽ thay các bước và phần tự kiểm tra hiện tại nếu có gợi ý mới. Bạn muốn tiếp tục?'))return;
    const previous=ai.session.preview?.result;setNotice('');await ai.generate({},async signal=>{
    const result=await api<Draft>('/t3/cases/'+assignment.caseId+'/tasks/'+taskId+'/checklist-draft',{method:'POST',signal,body:JSON.stringify({taskVersion,assignmentVersion:assignment.version})});
    if(result.caseId!==assignment.caseId||result.taskId!==taskId||result.taskVersion!==taskVersion||result.assignmentVersion!==assignment.version||!Array.isArray(result.steps)||result.steps.length<3||result.steps.length>8||result.steps.some(s=>typeof s!=='string'||!s.trim()))throw Error('Gợi ý đã thay đổi; hãy kiểm tra lại nhiệm vụ.');
    if(previous&&result.mode==='local-fallback'){setNotice('Provider chưa trả được gợi ý mới. Đã giữ các bước và phần tự kiểm tra hiện tại.');return previous;}
    return result;
  },()=>({}),{keepPreview:true});}
  if(!allowed)return null;
  const draft=ai.session.preview?.result,total=draft?.steps.length||0,done=checked.length,percent=total?Math.round(done*100/total):0;
  return <section className="student-assist" aria-label="Checklist cá nhân">
    <div className="student-assist-heading"><strong><Icon name="sparkles" size={18}/> Các bước thực hiện</strong><button type="button" className="secondary" disabled={ai.session.busy} onClick={()=>void generate()}><Icon name="sparkles" size={16}/>{ai.session.busy?'Đang chia nhỏ…':'Chia nhỏ công việc bằng AI'}</button></div>
    {taskTitle&&<h4 className="student-checklist-title">{taskTitle}</h4>}<p className="muted">Đánh dấu các bước không làm thay đổi trạng thái nhiệm vụ. Chỉ tự theo dõi trong phiên.</p>
    {ai.session.error&&<p role="alert">Chưa tạo được checklist mới. Nội dung hiện tại được giữ nếu còn quyền; bạn có thể tiếp tục làm việc hoặc thử lại.</p>}
    {notice&&<p role="note">{notice}</p>}
    {draft&&<><div className="student-assist-heading"><span>{['gemini','ollama'].includes(draft.mode)?aiSourceLabel(draft.mode):'Gợi ý từ hệ thống · Nội bộ'}</span><button type="button" className="secondary" aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>{collapsed?'Xem lại checklist':'Thu gọn checklist'}</button></div>
      <p role="status">Đã tự kiểm tra {done}/{total} bước · {percent}%. Nhiệm vụ {assignment.state==='NEW'?'chưa bắt đầu':'chưa hoàn thành'}.</p>
      <progress className="student-checklist-progress" aria-label="Tiến độ tự kiểm tra cá nhân" max={100} value={percent}/>
      {total>0&&done===total&&<div className="student-checklist-ready"><p>Bạn đã tự kiểm tra đầy đủ các bước. Hãy rà soát bài làm và nộp khi sẵn sàng.</p>{assignment.state==='IN_PROGRESS'&&onPrepare&&<button type="button" className="secondary" onClick={onPrepare}>Chuẩn bị nộp bài</button>}{assignment.state!=='IN_PROGRESS'&&<p>{assignment.state==='NEW'?'Hãy bấm Bắt đầu làm theo luồng chuẩn trước khi nộp.':'Hãy xem nhận xét và bắt đầu bản sửa theo luồng chuẩn trước khi nộp lại.'}</p>}</div>}
      <div hidden={collapsed}><ul className="student-checklist">{draft.steps.map((step,i)=><li key={i} data-checked={checked.includes(i)}><label><input type="checkbox" disabled={ai.session.busy} checked={checked.includes(i)} onChange={e=>setChecked(v=>e.target.checked?[...new Set([...v,i])]:v.filter(n=>n!==i))}/><span>{step}</span></label></li>)}</ul><small>{draft.notice}</small></div>
      <div className="actions"><button type="button" className="secondary" onClick={ai.cancel}>Hủy checklist</button><button type="button" className="secondary" disabled={ai.session.busy} onClick={()=>void generate()}>Tạo lại checklist</button></div>
    </>}
  </section>;
}
