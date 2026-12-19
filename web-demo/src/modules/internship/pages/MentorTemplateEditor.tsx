import { useEffect, useState } from 'react';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { gradeAccessLost, rubricValid, type MentorTemplate } from '../evaluation';
import { textWithin } from '../workflow';
import './mentor-templates.css';

type Row = { code: string; label: string; weight: string };
export function MentorTemplateEditor({ caseId, contextId, existing, denied, saved, close, boundary, forFuture=false }: {
  caseId: string; contextId?: string; existing?: MentorTemplate; denied: () => void;
  saved: (value: MentorTemplate) => void; close: () => void; boundary: (busy: boolean) => void;forFuture?:boolean;
}) {
  const [name, setName] = useState(existing?.name || '');
  const [rows, setRows] = useState<Row[]>(existing?.template.criteria.map(c => ({code:c.criterionCode,label:c.label,weight:String(c.weight)})) || [{code:'C1',label:'',weight:''}]);
  const [dirty, setDirty] = useState(false);
  const command = useWorkflowCommand(contextId, denied, gradeAccessLost);
  const busy = command.busy || command.pending;
  const total = rows.reduce((sum,r) => sum + (/^(?:\d{1,3})(?:\.\d{1,2})?$/.test(r.weight) ? Math.round(Number(r.weight)*100) : 0),0);
  const criteria = rows.map(r=>({criterionCode:r.code,label:r.label.trim(),weight:Number(r.weight)}));
  const valid = textWithin(name,1,160) && rows.every(r=>textWithin(r.label,1,200) && /^\d{1,3}(?:\.\d{1,2})?$/.test(r.weight))
    && rubricValid({templateId:'preview',templateVersion:1,criteria});
  useEffect(()=>{boundary(busy);return()=>boundary(false);},[busy,boundary]);
  useEffect(()=>{
    const leave=(e:Event)=>{if(busy || dirty && !window.confirm('Mẫu đánh giá chưa lưu. Bỏ các thay đổi này?'))e.preventDefault();};
    const unload=(e:BeforeUnloadEvent)=>{if(busy||dirty){e.preventDefault();e.returnValue='';}};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[busy,dirty]);
  const dismiss=()=>{if(!busy && (!dirty || window.confirm('Mẫu đánh giá chưa lưu. Bỏ các thay đổi này?')))close();};
  function update(index:number,patch:Partial<Row>) {setDirty(true);setRows(old=>old.map((r,i)=>i===index?{...r,...patch}:r));}
  function submit() {
    if(!valid || busy)return;
    const body={caseId,name:name.trim(),criteria};
    command.run<MentorTemplate>(existing?'/t3/mentor-evaluation-templates/'+existing.template.templateId+'/versions':'/t3/mentor-evaluation-templates',
      existing?{...body,expectedVersion:existing.template.templateVersion}:body,
      value=>{
        if(!rubricValid(value.template) || !value.groupId || value.caseId && value.caseId!==caseId
          || existing && (value.template.templateId!==existing.template.templateId || value.template.templateVersion!==existing.template.templateVersion+1)){denied();return;}
        setDirty(false);saved(value);
      });
  }
  return <WorkflowDetailDialog label={existing?'Tạo phiên bản mẫu đánh giá':'Tạo mẫu đánh giá'} className="mentor-template-dialog" blocked={busy} onClose={close}>
    <header className="mt-heading"><div><span className="mt-eyebrow">MẪU ĐÁNH GIÁ THỰC TẬP</span><h2>{existing?'Tạo phiên bản mới':'Tạo mẫu đánh giá'}</h2>
      <p>Áp dụng trong {existing?.caseId?'hồ sơ được phân công':'nhóm được phân công'}. Mỗi tiêu chí chấm từ 0 đến 5.</p></div>
      <button type="button" className="secondary" disabled={busy} onClick={dismiss} aria-label="Đóng biểu mẫu">Đóng</button></header>
    <form onSubmit={e=>{e.preventDefault();submit();}}>
      <fieldset disabled={busy} className="mt-fields"><legend className="sr-only">Thông tin mẫu đánh giá</legend>
        <label>Tên mẫu đánh giá<input autoFocus value={name} required maxLength={160} placeholder="Ví dụ: Đánh giá thực hành Kỹ thuật xây dựng" onChange={e=>{setName(e.target.value);setDirty(true);}}/></label>
        <div className="mt-criteria-heading"><div><h3>Tiêu chí và trọng số</h3><p>Trọng số thể hiện mức đóng góp của từng tiêu chí vào điểm tổng.</p></div><strong className={total===10000?'mt-total is-valid':'mt-total'} aria-live="polite">Tổng {Number((total/100).toFixed(2))}% / 100%</strong></div>
        <div className="mt-criteria-list">{rows.map((r,i)=><div className="mt-criterion" key={r.code}>
          <span className="mt-number">{i+1}</span><label>Tên tiêu chí {i+1}<input value={r.label} required maxLength={200} placeholder="Kết quả công việc, phương pháp thực hiện…" onChange={e=>update(i,{label:e.target.value})}/></label>
          <label>Trọng số {i+1} (%)<input value={r.weight} type="text" inputMode="decimal" placeholder="0–100" required onChange={e=>update(i,{weight:e.target.value})}/></label>
          <button type="button" className="secondary" aria-label={'Bỏ tiêu chí '+(i+1)} disabled={rows.length===1} onClick={()=>{setDirty(true);setRows(old=>old.filter((_,n)=>n!==i));}}>Bỏ</button>
        </div>)}</div>
        <button type="button" className="secondary mt-add" disabled={rows.length>=100} onClick={()=>{setDirty(true);setRows(old=>[...old,{code:'C'+(Math.max(0,...old.map(r=>Number(r.code.slice(1))||0))+1),label:'',weight:''}]);}}>+ Thêm tiêu chí</button>
        {total!==10000 && <p className="mt-help">Điền đủ tên tiêu chí, trọng số lớn hơn 0 và tổng đúng 100% để lưu mẫu.</p>}
        <div className="mt-note">Mẫu mới không thay đổi điểm hay mẫu của các đánh giá đã lưu. Mentor vẫn cần gửi đánh giá; việc công bố điểm do nhà trường thực hiện.</div>
        <footer className="mt-actions"><span>{dirty?'Có thay đổi chưa lưu':'Phiên bản mẫu được lưu riêng'}</span><button type="button" className="secondary" onClick={dismiss}>Hủy</button><button disabled={!valid || !!existing&&!dirty}>{existing?'Lưu phiên bản mới':forFuture?'Lưu mẫu đánh giá':'Lưu mẫu và dùng để chấm'}</button></footer>
      </fieldset>
    </form><CommandFeedback command={command}/>
  </WorkflowDetailDialog>;
}
