import './pages/student-assist.css';
import {useEffect, useReducer, useRef, useState, type ReactNode} from 'react';
import {AiPreviewSession} from './AiPreviewSession';
import {accessLost, workflowError} from './workflow-api';
import {aiSourceLabel} from './aiFallback';
import {ApiError} from '../../api';
import {Icon} from '../../components';

export function useAiPreview<T>(scope: unknown[], denied: () => void, errorMessage: (error: unknown) => string = workflowError) {
  const [, redraw] = useReducer(n => n + 1, 0);
  const ref = useRef<AiPreviewSession<T> | null>(null);
  if (!ref.current) ref.current = new AiPreviewSession<T>();
  const session = ref.current, key = JSON.stringify(scope);
  session.syncScope(key);
  useEffect(() => () => session.cancel(), [session, key]);
  return {
    session, refresh: redraw,
    cancel() {session.cancel(); redraw();},
    revoke() {session.cancel(); denied(); redraw();},
    async generate(baseline: Record<string, string>, load: (signal: AbortSignal) => Promise<T>, fields: (result: T) => Record<string, string>, options?:{keepPreview?:boolean}) {
      if (session.busy) return;
      const ticket = session.begin(baseline,options?.keepPreview); redraw();
      try {const result = await load(ticket.signal); if (session.finish(ticket, result, fields(result))) redraw();}
      catch (error) {if (session.fail(ticket, errorMessage(error))) {if (accessLost(error)) {session.cancel(); denied();} redraw();}}
    },
  };
}

export function AiDraftFeedback({message}:{message:string}) {return message?<p className="student-assist-error" role="alert"><Icon name="alert" size={18}/><span>{message}</span></p>:null;}

export type AiReviewPreview = {mode: string; comment: string; privacySummary?: string; sourceRef?: string; sourceVersion?: number};
export function AiDraftPreview<T extends {mode: string}>({draft, values, labels, apply, regenerate, note, validField=()=>true, authorize, sourceLabel, emptyMessage,onGoToForm,showGenerationError=true}: {
  draft: ReturnType<typeof useAiPreview<T>>; values: Record<string, string>; labels: Record<string, string>;
  apply: (field: string, value: string) => void; regenerate: () => void; note?: ReactNode; sourceLabel?:string; emptyMessage?:string;onGoToForm?:()=>void;showGenerationError?:boolean;
  validField?: (field:string,value:string)=>boolean; authorize?:()=>Promise<boolean>;
}) {
  const s = draft.session, latest=useRef(values);latest.current=values;
  const [collapsed,setCollapsed]=useState(false),[applied,setApplied]=useState<Record<string,string>>({}),[checking,setChecking]=useState(false),[error,setError]=useState('');
  useEffect(()=>{setCollapsed(false);setApplied({});setError('');},[s.preview?.result]);
  const hasContent=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
  const valid=(field:string,value:unknown):value is string=>hasContent(value)&&validField(field,value);
  const eligible=(field:string,value:unknown)=>valid(field,value)&&value!==values[field]&&s.canApply(field,values[field]);
  const allEmpty=!!s.preview&&Object.values(s.preview.fields).every(value=>!hasContent(value));
  async function accept(fields:string[]){
    if(checking||!s.preview)return;const preview=s.preview;setChecking(true);setError('');
    try{if(authorize&&!await authorize())return;if(s.preview!==preview)return;
      const done:Record<string,string>={};for(const field of fields){const value=preview.fields[field];if(!valid(field,value)||value===latest.current[field])continue;const text=s.apply(field,latest.current[field]);if(text!==undefined){apply(field,text);done[field]=text;}}
      setApplied(old=>({...old,...done}));draft.refresh();
      if(Object.keys(done).length&&Object.entries(preview.fields).every(([f,v])=>!hasContent(v)||v===latest.current[f]||Object.hasOwn(done,f)||Object.hasOwn(applied,f)))setCollapsed(true);
    }catch(error){if(accessLost(error)||error instanceof ApiError&&error.status===404)draft.revoke();setError('Quyền hoặc dữ liệu đã thay đổi. Nội dung đang nhập được giữ; hãy tạo lại gợi ý.');}finally{setChecking(false);}
  }
  return <>
    {showGenerationError&&<AiDraftFeedback message={s.error}/>}{error&&<p role="alert">{error}</p>}
    {s.preview && <section className="student-assist" aria-label="Bản xem trước gợi ý">
      <div className="student-assist-heading"><strong>Bản xem trước gợi ý</strong><button type="button" className="secondary" aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>{collapsed?'Xem lại gợi ý':'Thu gọn gợi ý'}</button></div>
      <p className="muted">{sourceLabel||aiSourceLabel(s.preview.result.mode)}</p>{note&&<div className="ai-data-note">{note}</div>}
      <p className="muted">Chỉ cập nhật biểu mẫu; bạn tự lưu và nộp bằng nút riêng.</p>
      {Object.keys(applied).length>0&&<p role="status">Đã áp dụng {Object.keys(applied).length} trường vào biểu mẫu, chưa lưu.</p>}
      <div hidden={collapsed}>{allEmpty&&<div className="ai-empty" role="note"><strong>{emptyMessage||'Chưa có gợi ý có nội dung để áp dụng.'}</strong><p>Bạn có thể tự nhập trên biểu mẫu hoặc chọn lại ngữ cảnh. Nội dung đang soạn được giữ nguyên.</p></div>}
      <details className="ai-preview-fields" open={!allEmpty}><summary>{allEmpty?'Bổ sung gợi ý thủ công':'So sánh và chỉnh sửa gợi ý'}</summary><table className="ai-review-table"><thead><tr><th>Trường</th><th>Đang soạn</th><th>Gợi ý có thể chỉnh sửa</th><th>Thao tác</th></tr></thead><tbody>
      {Object.entries(s.preview.fields).map(([field,raw])=>{const value=typeof raw==='string'?raw:'',wasApplied=Object.hasOwn(applied,field);return <tr key={field} data-changed={eligible(field,value)}><th scope="row">{labels[field]}</th><td><div className="ai-current">{values[field]||'Chưa nhập'}</div></td><td><label>Gợi ý · {labels[field]}<textarea value={value} onChange={e=>{s.edit(field,e.target.value);draft.refresh();}}/></label></td><td>
        <button type="button" className="secondary" aria-label={'Áp dụng '+labels[field].toLocaleLowerCase('vi')} disabled={checking||!eligible(field,value)} onClick={()=>void accept([field])}>{wasApplied?<><Icon name="check" size={15}/>Đã áp dụng</>:'Áp dụng'}</button>
        <small>{wasApplied?(applied[field]===values[field]?'Đã áp dụng':'Đã áp dụng; bạn đã chỉnh sửa thêm'):!hasContent(value)?'Chưa có gợi ý cho trường này. Bạn có thể bổ sung thủ công nếu cần.':!valid(field,value)?'Cần bổ sung hoặc kiểm tra giới hạn ký tự':value===values[field]?'Không có thay đổi so với nội dung đang soạn':!s.canApply(field,values[field])?'Nội dung đang soạn đã đổi; giữ nguyên phần bạn sửa':'Có thay đổi · Sẵn sàng áp dụng'}</small>
      </td></tr>;})}
      </tbody></table></details><div className="actions"><button type="button" className="secondary" disabled={checking||!Object.entries(s.preview.fields).some(([f,v])=>eligible(f,v))} onClick={()=>void accept(Object.keys(s.preview!.fields))}>Áp dụng tất cả phần hợp lệ</button></div></div>
      <div className="actions"><button type="button" className="secondary" disabled={checking} onClick={draft.cancel}>Hủy gợi ý</button><button type="button" className="secondary" disabled={checking} onClick={regenerate}>Tạo lại gợi ý</button>{onGoToForm&&<button type="button" className="secondary" onClick={onGoToForm}>{Object.keys(applied).length?'Đến biểu mẫu chính':'Điền thủ công'}</button>}</div>
    </section>}
  </>;
}
