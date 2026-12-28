import {ScreeningEditorSurface} from './ScreeningEditor';
import {useState} from 'react';
import {storageLabel} from './aiUx';
import {Icon} from '../../components';
import {useScreeningDirty} from './useScreeningDirty';
import {planRounds} from './PlanRounds';
import {ScreeningAiPreview,useScreeningAi} from './ScreeningAiPreview';
import {contentFields,draftLabel,planContext,type AiContentRequest,type AiContext,type DraftFields} from './aiDraft';
import type {Commands,DirtyChange} from './ScreeningWorkspace';
import type {PlanOption} from './types';

export function ScreeningAiStaff({option,commands,disabled,onDirty}:{option:PlanOption;commands:Commands;disabled:boolean;onDirty:DirtyChange}){
  const [part,setPart]=useState<'QUESTIONS'|'SCORING'>(option.capabilities.includes('INTERVIEW')?'QUESTIONS':'SCORING'),[round,setRound]=useState(1),[duration,setDuration]=useState(30),[drafts,setDrafts]=useState<Record<string,DraftFields>>({});
  const dirty=useScreeningDirty('ai-staff:'+option.plan.id,onDirty,()=>{setDrafts({});});
  const candidates=planRounds(option.plan).filter(r=>part==='SCORING'||r.method==='INTERVIEW'),selected=candidates.find(r=>r.roundNo===round)||candidates[0];
  if(!selected)return null;
  const draftKey=part+':'+selected.roundNo,fields=drafts[draftKey]||{questions:'',scoring:''};
  return <ScreeningAiContent context={planContext(option.plan)} round={{roundNo:selected.roundNo,method:selected.method,durationMinutes:duration,templateId:selected.templateId,focus:selected.title}} fields={fields} change={p=>{setDrafts(old=>({...old,[draftKey]:{...fields,...p}}));dirty.setDirty(true);}} part={part} draftId={'ai-staff:'+option.plan.id} commands={commands} disabled={disabled}>
    <div className="screening-ai-grid"><label>Nội dung riêng<select aria-label="Loại nội dung AI" value={part} onChange={e=>setPart(e.target.value as typeof part)}>{option.capabilities.includes('INTERVIEW')&&<option value="QUESTIONS">Câu hỏi phỏng vấn</option>}{option.capabilities.includes('ASSESS')&&<option value="SCORING">Thang điểm gợi ý (không chấm)</option>}</select></label><label>Vòng cần soạn<select aria-label="Vòng cần soạn nội dung AI" value={selected.roundNo} onChange={e=>setRound(Number(e.target.value))}>{candidates.map(r=><option key={r.roundNo} value={r.roundNo}>{r.title} · Vòng {r.roundNo}</option>)}</select></label><label>Thời lượng vòng (phút)<input aria-label="Thời lượng nội dung AI" aria-invalid={!Number.isInteger(duration)||duration<15||duration>480} aria-describedby="screening-ai-duration-error" type="number" min={15} max={480} value={duration} onChange={e=>setDuration(Number(e.target.value))}/></label></div>
  </ScreeningAiContent>;
}

export function ScreeningAiContent({context,round,fields,change,part='QUESTIONS',template=false,draftId,commands,disabled,children}:{context:AiContext;round:AiContentRequest['round'];fields:DraftFields;change:(p:DraftFields)=>void;part?:AiContentRequest['part'];template?:boolean;draftId?:string;commands:Commands;disabled:boolean;children?:import('react').ReactNode}){
  const [open,setOpen]=useState(false),[requirements,setRequirements]=useState('');
  const request:AiContentRequest={context,round,part,requirements},key=JSON.stringify([request,disabled]);
  const ai=useScreeningAi(key,fields,change,request,'content',r=>contentFields(r,template),commands.denied);
  const invalidDuration=!Number.isInteger(round.durationMinutes)||round.durationMinutes<15||round.durationMinutes>480;
  const label=template?'Tạo đề bằng AI':part==='SCORING'?'Tạo thang điểm bằng AI':'Tạo câu hỏi phỏng vấn bằng AI';
  return <section className="screening-ai screening-ai-private" aria-label={template?'AI soạn đề':'AI nội dung riêng nhân sự'}><header><button type="button" className="t5-btn-teal" aria-expanded={open} disabled={disabled} onClick={()=>setOpen(!open)}><Icon name="sparkles" size={18}/>{label}</button><span>{template?'Soạn bản nháp đề · không sửa mẫu đã phát hành':'Nội dung riêng · cần quyền phỏng vấn/chấm tương ứng'}</span></header><ScreeningEditorSurface title={label} draftId={draftId} open={open} onClose={()=>setOpen(false)}><fieldset className="screening-ai-fields" disabled={disabled}>
    {children}{invalidDuration&&<p className="screening-ai-field-error" id="screening-ai-duration-error">Thời lượng phải là số nguyên 15–480 phút. Kiểm tra trường thời lượng của vòng đang chọn.</p>}<label>Yêu cầu cho vòng này<textarea aria-label="Yêu cầu nội dung AI" maxLength={3000} rows={2} value={requirements} onChange={e=>{ai.cancel();setRequirements(e.target.value);}} placeholder="Chỉ mô tả chuyên môn; không nhập dữ liệu cá nhân hoặc câu trả lời của ứng viên."/></label>
    <p>Chỉ sinh nội dung một vòng. Không tạo đáp án, tự chấm, kết luận hoặc gửi mời. {template?'Áp dụng sẽ điền vào form đề hiện tại; lưu/phát hành là thao tác riêng.':'Bản soạn riêng chỉ trong bộ nhớ phiên, không lưu vào tiêu chí công khai hoặc API ứng viên.'}</p>
    {!round.templateId&&round.method==='WRITTEN'&&<p role="alert">Chọn mẫu đề đã phát hành làm căn cứ trước khi soạn nội dung. Có thể tiếp tục nhập tay.</p>}
    <div className="screening-ai-actions"><button type="button" className="t5-btn-teal" disabled={disabled||ai.session.busy||ai.checking||invalidDuration||round.method==='WRITTEN'&&!round.templateId} onClick={()=>void ai.generate()}>{ai.session.busy?'Đang tạo gợi ý…':ai.session.preview?'Tạo lại gợi ý':'Xem trước nội dung'}</button><button type="button" className="secondary" onClick={ai.cancel}>Hủy gợi ý</button></div>
    <ScreeningAiPreview ai={ai} fields={fields} disabled={disabled}/>
    {!template&&<label>{draftLabel(part==='QUESTIONS'?'questions':'scoring')}<small>{storageLabel(part==='QUESTIONS'?'questions':'scoring')}</small><small>Thu gọn vẫn giữ dữ liệu. Khi bỏ thay đổi hoặc rời hồ sơ/phiên, nội dung này sẽ mất; hãy sao chép phần cần dùng trước.</small><textarea aria-label={draftLabel(part==='QUESTIONS'?'questions':'scoring')} rows={5} value={fields[part==='QUESTIONS'?'questions':'scoring']||''} onChange={e=>change({[part==='QUESTIONS'?'questions':'scoring']:e.target.value})}/></label>}
  </fieldset></ScreeningEditorSurface></section>;
}
