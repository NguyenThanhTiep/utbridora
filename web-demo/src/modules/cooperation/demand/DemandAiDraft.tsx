import {useEffect,useId,useReducer,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {api,ApiError} from '../../../api';
import {AiPreviewSession} from '../../../ai/AiPreviewSession';
import {aiProviderLabel} from '../../../aiSource';
import {Icon,Notice} from '../../../components';
import {useTaxonomySkillNames,useMajorNames} from '../referenceNames';
import type {Demand} from '../types';
import {validateDemandForm,type FormData} from './form';
import {catalogSelectionFields,compatibleDraft,demandAiExample,draftDurationConflict,draftFields,draftLabels,draftRowState,draftSkills,formValues,setDraftFields,draftDateText,draftDateValue,type CatalogSuggestion,type DemandDraft,type DraftScope,type DraftRowState} from './aiDraft';
import './demand-ai.css';

const rowLabels:Record<DraftRowState,string>={applied:'Đã áp dụng',changed:'Dữ liệu đang nhập đã đổi',missing:'Thiếu thông tin gợi ý',review:'Cần kiểm tra giá trị',same:'Không thay đổi',pending:'Có thay đổi'};
const rowHints:Partial<Record<DraftRowState,string>>={changed:'Giữ nội dung bạn đang sửa. Tạo lại gợi ý nếu cần đối chiếu.',missing:'Bổ sung nội dung gợi ý hoặc điền trực tiếp trên biểu mẫu.',review:'Kiểm tra giới hạn, nhóm kỹ năng và khoảng ngày trước khi áp dụng.'};
const labelList=(fields:string[])=>fields.map(f=>draftLabels[f]||f).join(', ');
const dateLabel=(date:string)=>date.split('-').reverse().join('/');

export function DemandAiDraft({organizationId,existing,form,setForm,locked,onGoToForm}:{organizationId:string;existing:Demand|null;form:FormData;setForm:Dispatch<SetStateAction<FormData>>;locked:boolean;onGoToForm?:(field?:'dates')=>void}) {
  const [open,setOpen]=useState(false),[text,setText]=useState(''),[checking,setChecking]=useState(false),[notice,setNotice]=useState('');
  const [expandedText,setExpandedText]=useState<Record<string,boolean>>({});
  const [choices,setChoices]=useState<Record<string,string>>({}),[confirmed,setConfirmed]=useState<Record<string,string>>({});
  const [reviewOpen,setReviewOpen]=useState(true),[editPrompt,setEditPrompt]=useState(false),[collapseAfterApply,setCollapseAfterApply]=useState(false),[keptDates,setKeptDates]=useState('');
  const [,redraw]=useReducer(n=>n+1,0),session=useRef(new AiPreviewSession<DemandDraft>()).current;
  const names=useTaxonomySkillNames(),id=useId();
  const scope:DraftScope={schoolOrgId:form.schoolOrgId,termId:form.termId,academicCatalogVersion:form.academicCatalogVersion,taxonomyVersion:form.taxonomyVersion,demandId:existing?.demandId||null,expectedVersion:existing?.version??null};
  const {majorNames}=useMajorNames({side:'enterprise',org:organizationId,schoolOrgId:scope.schoolOrgId,termId:scope.termId});
  const key=JSON.stringify([organizationId,scope,locked]),current=useRef(key),operation=useRef(0),applying=useRef(false),latest=useRef(form);current.current=key;latest.current=form;session.syncScope(key);
  const values=formValues(form),ready=!!(scope.schoolOrgId&&scope.termId&&scope.academicCatalogVersion&&scope.taxonomyVersion);
  useEffect(()=>{setChecking(false);applying.current=false;setNotice('');setReviewOpen(true);setCollapseAfterApply(false);setKeptDates('');return()=>{operation.current++;session.cancel();};},[key,session]);

  async function generate(){
    if(locked||session.busy||checking||!ready||!text.trim()||text.length>6000)return;
    const ticket=session.begin(formValues(form));setChoices({});setConfirmed({});setNotice('');setReviewOpen(true);setCollapseAfterApply(false);setKeptDates('');redraw();
    try{
      const result=await api<DemandDraft>('/enterprise/demands/ai-draft',{method:'POST',signal:ticket.signal,headers:{'X-Organization-Id':organizationId},body:JSON.stringify({scope,description:text})});
      if(session.finish(ticket,result,draftFields(result,form))){setEditPrompt(false);redraw();}
    }catch(e){if(session.fail(ticket,(e instanceof ApiError?e.message:'Không thể tạo gợi ý.')+' Biểu mẫu được giữ nguyên; bạn có thể tiếp tục nhập tay.'))redraw();}
  }
  async function apply(field?:string){
    const preview=session.preview,scopeAtStart=key;
    if(!preview||applying.current||locked)return;
    const sequence=++operation.current;applying.current=true;setChecking(true);setNotice('');
    try{
      await api('/enterprise/demands/ai-draft/validate-context',{method:'POST',headers:{'X-Organization-Id':organizationId},body:JSON.stringify({scope,contextVersion:preview.result.contextVersion})});
      if(current.current!==scopeAtStart||operation.current!==sequence||session.preview!==preview)return;
      const before=formValues(latest.current),selected=Object.fromEntries(Object.entries(preview.fields).filter(([k,v])=>(!field||field===k)&&draftRowState(session,latest.current,k,v)==='pending'));
      if(!compatibleDraft(latest.current,selected)){setNotice('Giá trị xung đột với biểu mẫu hiện tại. Hãy kiểm tra nhóm kỹ năng và ngày.');return;}
      Object.keys(selected).forEach(k=>session.apply(k,before[k]));
      setForm(previous=>{
        const now=formValues(previous),unchanged=Object.fromEntries(Object.entries(selected).filter(([k])=>now[k]===before[k]));
        return compatibleDraft(previous,unchanged)?setDraftFields(previous,unchanged):previous;
      });
      if(!field&&Object.keys(selected).length)setCollapseAfterApply(true);
      setNotice(Object.keys(selected).length?'Đã chuyển gợi ý vào biểu mẫu để bạn kiểm tra. Chưa lưu hoặc gửi.':'Không còn trường có thể áp dụng; nội dung đang nhập được giữ nguyên.');redraw();
    }catch(e){if(current.current===scopeAtStart&&operation.current===sequence){session.cancel();setCollapseAfterApply(false);session.error=e instanceof ApiError?e.message:'Chưa xác minh được quyền và danh mục. Biểu mẫu được giữ nguyên.';redraw();}}
    finally{if(operation.current===sequence){applying.current=false;setChecking(false);}}
  }
  const cancel=()=>{operation.current++;applying.current=false;setChecking(false);session.cancel();setNotice('');setReviewOpen(true);setCollapseAfterApply(false);setKeptDates('');redraw();};
  const preview=session.preview;
  const suggestions=preview?.result.suggestions||[];
  function selectSuggestion(suggestion:CatalogSuggestion){
    if(!preview||locked||checking)return;
    const selection=choices[suggestion.kind+suggestion.code],fields=catalogSelectionFields(latest.current,preview.fields,suggestion,selection);
    if(!fields||Object.keys(fields).some(field=>!session.canApply(field,formValues(latest.current)[field]))){setNotice('Lựa chọn đã có hoặc nhóm/ngành đang nhập đã đổi. Giữ dữ liệu hiện tại; tạo lại gợi ý nếu cần.');return;}
    Object.entries(fields).forEach(([field,value])=>session.edit(field,value));setConfirmed(v=>({...v,[suggestion.kind+suggestion.code]:selection}));setCollapseAfterApply(false);setNotice('Đã xác nhận lựa chọn vào bản xem trước. Bấm Áp dụng để chuyển vào biểu mẫu; chưa lưu.');redraw();
  }
  const order=['title','quantity','location','majorCodes','deadline','startDate','endDate','description','required','preferred','benefits'];
  const rows=preview?Object.entries(preview.fields).sort(([a],[b])=>order.indexOf(a)-order.indexOf(b)).map(([field,value])=>({field,value,state:draftRowState(session,form,field,value)})):[];
  const validFields=Object.fromEntries(rows.filter(r=>r.state==='pending').map(r=>[r.field,r.value]));
  const conflict=draftDurationConflict(form,preview?.result.durationWeeks??null),dateReview=!!conflict&&conflict.key!==keptDates;
  const proposedDuration=draftDurationConflict({startDate:preview?.fields.startDate||form.startDate,endDate:preview?.fields.endDate||form.endDate},preview?.result.durationWeeks??null);
  const missingOnForm=preview?.result.missing.filter(f=>!values[f]?.trim())||[],alreadyOnForm=preview?.result.missing.filter(f=>!!values[f]?.trim())||[];
  const catalogWarnings=preview?.result.notices.filter(n=>/Chưa tìm thấy|Chưa đối chiếu được|Đã tìm thấy thông tin ngành|Danh mục kỹ năng mới đọc|Chưa có đề xuất bổ sung/.test(n))||[];
  const needsAttention=rows.some(r=>!['applied','same'].includes(r.state))||suggestions.some(s=>!confirmed[s.kind+s.code])||dateReview||!!proposedDuration&&proposedDuration.key!==conflict?.key||!!preview?.result.conflicts.length||catalogWarnings.length>0||validateDemandForm(form).length>0;
  const summaryCounts=[
    [rows.filter(r=>r.state==='same').length,'trường đã khớp'],
    [rows.filter(r=>['review','missing'].includes(r.state)).length,'trường cần kiểm tra'],
    [missingOnForm.length,'trường chưa có thông tin'],
    [rows.filter(r=>r.state==='changed').length,'trường bạn đã chỉnh sửa'],
    [catalogWarnings.length,'cảnh báo danh mục'],
    [preview?.result.conflicts.length||0,'nội dung mâu thuẫn'],
  ].filter(([count])=>Number(count)>0).map(([count,label])=>`${count} ${label}`);
  useEffect(()=>{
    if(collapseAfterApply&&!checking&&preview&&!needsAttention){setReviewOpen(false);setCollapseAfterApply(false);}
  },[collapseAfterApply,checking,preview,needsAttention]);

  function skillBadges(value:string){
    const displayNames={...names,...Object.fromEntries(suggestions.filter(s=>s.kind==='SKILL').map(s=>[s.code,s.name]))};
    const skills=draftSkills(value,displayNames);
    return skills===null?<span>Cần kiểm tra dữ liệu kỹ năng</span>:skills.length?<div className="demand-ai-skills">{skills.map(s=><span className="demand-ai-skill" key={s.code}>{s.name}{s.detail&&<small>{s.detail}</small>}{!names[s.code]&&<small>Mã tham chiếu: {s.code}</small>}</span>)}</div>:<span className="muted">Chưa chọn</span>;
  }
  function majorBadges(value:string){return <div className="demand-ai-skills">{value.split(/[,;]+/).map(s=>s.trim()).filter(Boolean).map(code=><span className="demand-ai-skill" key={code}>{majorNames[code]||'Chưa tải được tên ngành'}{!majorNames[code]&&<small>Mã tham chiếu: {code}</small>}</span>)}</div>;}
  const dateDisplay=(field:string,value:string)=>!value?'Chưa nhập':field==='deadline'?dateLabel(value.slice(0,10))+' '+value.slice(11,16):dateLabel(value);
  function textEditor(field:string,value:string){const long=(field==='description'||field==='benefits')&&value.length>160;return <><textarea aria-label={'Gợi ý '+draftLabels[field]} rows={long?(expandedText[field]?Math.min(18,Math.max(6,value.split('\n').length+3)):3):1} value={value} readOnly={session.appliedValue(field)!==undefined} onChange={e=>{session.edit(field,e.target.value);setCollapseAfterApply(false);redraw();}}/>{long&&<button type="button" className="secondary demand-ai-text-toggle" aria-expanded={!!expandedText[field]} onClick={()=>setExpandedText(v=>({...v,[field]:!v[field]}))}>{expandedText[field]?'Thu gọn nội dung':'Xem đầy đủ nội dung'}</button>}</>;}
  return <section className="demand-ai" aria-label="Tạo nhu cầu bằng AI">
    <div className="demand-ai-heading">
      <button type="button" className="t5-btn-teal demand-ai-launch" disabled={locked} aria-expanded={open} aria-controls={id+'-assistant'} onClick={()=>setOpen(!open)}><Icon name="sparkles" size={18}/>Tạo bằng AI<Icon name="chevron-down" size={15}/></button>
      <span className="muted">Gợi ý có kiểm chứng · Bạn quyết định nội dung lưu.</span>
      {open&&<button type="button" className="secondary demand-ai-collapse" aria-controls={id+'-assistant'} aria-expanded={open} onClick={()=>setOpen(false)}>Thu gọn trợ lý</button>}
    </div>
    {open&&<div id={id+'-assistant'}>
      {(!preview||editPrompt)&&<>
        <label className="demand-ai-prompt">Mô tả nhu cầu bằng tiếng Việt<textarea aria-label="Mô tả nhu cầu bằng tiếng Việt" rows={3} maxLength={6000} placeholder={demandAiExample} value={text} disabled={locked} onChange={e=>{cancel();setText(e.target.value);}}/></label>
        <p className="field-hint">Nêu vị trí, công việc, số lượng, thời lượng và quyền lợi đã xác nhận. Không nhập thông tin liên hệ hoặc dữ liệu cá nhân.</p>
      </>}
      {!ready&&<Notice message="Chọn trường, kỳ và tải danh mục trước khi tạo gợi ý. Bạn vẫn có thể điền biểu mẫu thủ công."/>}
      <div className="demand-ai-toolbar">
        <button type="button" className={preview?'secondary':'t5-btn-teal'} disabled={locked||session.busy||checking||!ready||!text.trim()} onClick={()=>void generate()}>{session.busy?'Đang tạo gợi ý…':preview?'Tạo lại gợi ý':'Xem trước gợi ý'}</button>
        {preview&&<button type="button" className="secondary" aria-expanded={editPrompt} onClick={()=>setEditPrompt(!editPrompt)}>Sửa mô tả đầu vào</button>}
        <button type="button" className="secondary" onClick={cancel}>Hủy gợi ý</button>
        {preview&&<span className="demand-ai-source">{preview.result.mode==='local-java'?'Đang sử dụng bộ xử lý nội bộ. Bạn có thể kiểm tra và bổ sung thông tin.':aiProviderLabel(preview.result.mode)}{preview.result.mode==='ollama'&&' Kênh dự phòng theo cấu hình.'}</span>}
      </div>
      {session.busy&&<p role="status">Đang xử lý; bạn có thể tiếp tục chỉnh sửa biểu mẫu.</p>}
      <Notice message={session.error} tone="error"/>
      {notice&&<p className="demand-ai-notice" role="status">{notice}</p>}
      {preview&&<>
        <div className="demand-ai-summary">
          <strong aria-live="polite">{session.appliedCount>0?`Đã áp dụng ${session.appliedCount} trường.`:rows.length>0&&rows.every(r=>r.state==='same')?'Các trường đã khớp, không có thay đổi cần áp dụng.':'Đã tạo gợi ý, chưa áp dụng.'}</strong><span>{summaryCounts.length>0&&summaryCounts.join(' · ')+'. '}Vui lòng kiểm tra trước khi lưu bản nháp. Chưa lưu hoặc gửi hợp tác.</span>
          <button type="button" className="secondary" aria-expanded={reviewOpen} aria-controls={id+'-preview'} onClick={()=>{setReviewOpen(!reviewOpen);setCollapseAfterApply(false);}}>{reviewOpen?'Thu gọn gợi ý':'Xem lại gợi ý'}</button>
          {onGoToForm&&<button type="button" className="secondary" onClick={()=>onGoToForm()}>Đến biểu mẫu chính<Icon name="arrow-right" size={15}/></button>}
        </div>
        {reviewOpen&&<div id={id+'-preview'} aria-label="So sánh nhu cầu hiện tại và gợi ý" role="region">
          <div className="demand-ai-facts">
            {preview.result.durationWeeks!=null&&<span>Thời lượng đã nêu: <strong>{preview.result.durationWeeks} tuần</strong></span>}
            {preview.result.supportVndPerMonth!=null&&<span>Mức hỗ trợ đã nêu: <strong>{preview.result.supportVndPerMonth.toLocaleString('vi-VN')} VND/tháng</strong></span>}
          </div>
          {proposedDuration&&proposedDuration.key!==conflict?.key&&<div className="demand-ai-warning" role="alert">Thời lượng gợi ý chưa khớp: hai ngày là {proposedDuration.days} ngày, mô tả nêu {preview.result.durationWeeks} tuần = {proposedDuration.expectedDays} ngày. Hãy kiểm tra ngày trước khi áp dụng.</div>}
          {conflict&&<div className={'demand-ai-warning'+(dateReview?'':' is-reviewed')} role={dateReview?'alert':'status'}>
            <strong>{dateReview?'Thời lượng chưa khớp':'Đã chọn giữ ngày trên biểu mẫu'}</strong>
            <p>{dateLabel(form.startDate)}–{dateLabel(form.endDate)} là {conflict.days} ngày (tính cả ngày bắt đầu và kết thúc); mô tả nêu {preview.result.durationWeeks} tuần = {conflict.expectedDays} ngày. Ngày tháng chưa bị thay đổi.</p>
            {dateReview&&<div className="button-row"><button type="button" className="secondary" onClick={()=>setKeptDates(conflict.key)}>Giữ ngày trên biểu mẫu</button>{onGoToForm&&<button type="button" className="secondary" onClick={()=>onGoToForm('dates')}>Chỉnh ngày thủ công</button>}</div>}
          </div>}
          {!!preview.result.conflicts.length&&<div className="demand-ai-warning" role="alert"><strong>Cần lựa chọn trước khi áp dụng</strong><ul>{preview.result.conflicts.map((v,i)=><li key={i}>{v}</li>)}</ul></div>}
          {catalogWarnings.length>0&&<div className="demand-ai-warning" role="status"><strong>Cần đối chiếu danh mục</strong><ul>{catalogWarnings.map((v,i)=><li key={i}>{v}</li>)}</ul></div>}
          {missingOnForm.length>0&&<p className="demand-ai-missing">Chưa nêu trong mô tả và chưa có trên biểu mẫu: {labelList(missingOnForm)}. Hãy bổ sung thủ công; địa điểm không bắt buộc.</p>}
          {alreadyOnForm.length>0&&<p className="field-hint">Chưa nêu trong mô tả, đã có trên biểu mẫu: {labelList(alreadyOnForm)}. Giữ nguyên thông tin đang nhập.</p>}
          {preview.result.notices.filter(n=>n.includes('chỉ lưu ngày')).map(n=><p key={n} className="field-hint">{n}</p>)}
          {suggestions.length>0&&<section className="demand-ai-suggestions" aria-label="Đề xuất bổ sung">
            <h4>Đề xuất bổ sung · Cần bạn xác nhận</h4><p>Đây là đề xuất ngoài yêu cầu đã nêu. Chọn ngành hoặc nhóm kỹ năng rồi thêm vào gợi ý. Áp dụng tất cả chỉ nhận phần bạn đã xác nhận; không tự đặt mức độ hay kinh nghiệm.</p>
            {suggestions.map(s=>{const key=s.kind+s.code,selected=confirmed[key],group=choices[key]||'';return <div className="demand-ai-suggestion" key={key}>
              <div><strong>{s.name}</strong><small>{s.reason}</small></div>
              {selected?<span role="status">Đã chọn vào gợi ý · {draftLabels[selected]}. Chưa tự lưu.</span>:<><label>{s.kind==='SKILL'?'Phân loại':'Xác nhận'} {s.name}<select aria-label={(s.kind==='SKILL'?'Phân loại ':'Xác nhận ngành ')+s.name} value={group} disabled={locked||checking} onChange={e=>setChoices(v=>({...v,[key]:e.target.value}))}><option value="">Chưa chọn</option>{s.kind==='SKILL'?<><option value="required">Bắt buộc</option><option value="preferred">Ưu tiên</option></>:<option value="majorCodes">Chọn ngành này</option>}</select></label><button type="button" className="secondary" disabled={!group||locked||checking} onClick={()=>selectSuggestion(s)}>Thêm {s.name} vào gợi ý</button></>}
            </div>;})}
          </section>}
          <table className="demand-ai-table"><thead><tr><th>Trường</th><th>Đang nhập</th><th>Gợi ý (có thể chỉnh sửa)</th><th>Thao tác</th></tr></thead><tbody>{rows.map(({field,value,state})=>{
            const structured=field==='required'||field==='preferred',applied=state==='applied',major=field==='majorCodes',date=field==='startDate'||field==='endDate'||field==='deadline';
            return <tr key={field} className={'is-'+state} data-state={state}>
              <th scope="row">{draftLabels[field]}<small className="demand-ai-row-state">{state!=='applied'&&rowLabels[state]}</small></th>
              <td><div className="demand-ai-current">{structured?skillBadges(values[field]):major?majorBadges(values[field]):date?dateDisplay(field,values[field]):values[field]||<span className="muted">Chưa nhập</span>}</div></td>
              <td>{structured?skillBadges(value):major?majorBadges(value):date?<><input aria-label={'Gợi ý '+draftLabels[field]} type="text" placeholder={field==='deadline'?'dd/MM/yyyy HH:mm':'dd/MM/yyyy'} value={draftDateText(field,value)} readOnly={session.appliedValue(field)!==undefined} onChange={e=>{session.edit(field,draftDateValue(field,e.target.value));redraw();}}/><small>{field==='deadline'?'Giờ Việt Nam':'Định dạng ngày/tháng/năm'}</small></>:textEditor(field,value)}</td>
              <td>{state==='same'?<span><Icon name="check" size={15}/> Đã khớp</span>:<button type="button" className="secondary demand-ai-apply" aria-label={(applied?'Đã áp dụng ':'Áp dụng ')+draftLabels[field].toLocaleLowerCase('vi')} disabled={locked||checking||state!=='pending'} onClick={()=>void apply(field)}>{applied?<><Icon name="check" size={15}/>Đã áp dụng</>:'Áp dụng'}</button>}{rowHints[state]&&<small>{rowHints[state]}</small>}{applied&&<small>Chỉnh sửa tiếp trên biểu mẫu chính.</small>}</td>
            </tr>;
          })}</tbody></table>
          <div className="demand-ai-toolbar"><button type="button" className="t5-btn-teal" disabled={locked||checking||!Object.keys(validFields).length||!compatibleDraft(form,validFields)} onClick={()=>void apply()}>Áp dụng tất cả trường hợp lệ</button>{checking&&<span role="status">Đang kiểm tra quyền và danh mục…</span>}{!Object.keys(validFields).length&&needsAttention&&<span className="muted">Kiểm tra các cảnh báo hoặc hoàn thiện biểu mẫu.</span>}</div>
          <details className="demand-ai-notes"><summary>Lưu ý nhận diện dữ liệu</summary><ul>{preview.result.notices.map((v,i)=><li key={i}>{v}</li>)}</ul></details>
        </div>}
      </>}
    </div>}
  </section>;
}
