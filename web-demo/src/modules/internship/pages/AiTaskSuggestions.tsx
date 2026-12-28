import {useId} from 'react';
import {Icon} from '../../../components';
import {aiProviderLabel} from '../../../aiSource';
import type {AiDraftTask, AiPlanResponse} from './AiTaskPlanner';

type Props = {
  preview: AiPlanResponse & {previewKey:string};
  addedKeys: readonly string[];
  assignedKeys: readonly string[];
  draftCount: number;
  onAdd: (task:AiDraftTask, index:number) => void;
  onCancel: () => void;
  onReview: () => void;
};

const priorities = {HIGH:'Ưu tiên cao', NORMAL:'Bình thường', LOW:'Ưu tiên thấp'};

function dueLabel(value:string) {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Chưa có hạn';
  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone:'Asia/Ho_Chi_Minh', day:'2-digit', month:'2-digit', year:'numeric',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }).formatToParts(new Date(value));
  const part = (name:Intl.DateTimeFormatPartTypes) => parts.find(p=>p.type===name)?.value || '';
  return `${part('day')}/${part('month')}/${part('year')} · ${part('hour')}:${part('minute')}`;
}

/** Plain text stays plain text; line breaks and bullet lists remain readable. */
function TaskDescription({text}:{text:string}) {
  const blocks:{list:boolean; lines:string[]}[] = [];
  for (const line of text.split(/\r?\n/).map(value=>value.trim()).filter(Boolean)) {
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    if (bullet && blocks.at(-1)?.list) blocks.at(-1)!.lines.push(bullet[1]);
    else blocks.push({list:!!bullet, lines:[bullet ? bullet[1] : line]});
  }
  return <div className="ai-suggestion-description">{blocks.map((block,index)=>block.list
    ? <ul key={index}>{block.lines.map((line,n)=><li key={n}>{line}</li>)}</ul>
    : <p key={index}>{block.lines[0]}</p>)}</div>;
}

/** Presentation only. Applying still goes through the parent's existing scoped validator. */
export function AiTaskSuggestions({preview,addedKeys,assignedKeys,draftCount,onAdd,onCancel,onReview}:Props) {
  const headingId = useId();
  const count = preview.tasks.filter((_,index)=>addedKeys.includes(preview.previewKey+':'+index)).length;
  const assignedCount = preview.tasks.filter((_,index)=>assignedKeys.includes(preview.previewKey+':'+index)).length;
  const modelSource = /gemini|ollama/.test(preview.mode);
  return <section className="ai-suggestions" aria-label="Bản xem trước chia việc">
    <header className="ai-suggestions-header">
      <div className="ai-suggestions-heading">
        <span className="ai-suggestions-icon"><Icon name="sparkles" size={21}/></span>
        <div><h4>Gợi ý để thêm vào danh sách</h4><p>Chọn việc phù hợp, rồi kiểm tra bản soạn trước khi giao.</p></div>
      </div>
      <span className={'ai-suggestions-source'+(modelSource?' is-model':'')}>
        <Icon name={modelSource?'sparkles':'shield'} size={14}/>{aiProviderLabel(preview.mode).replace(/\.$/,'')}
      </span>
    </header>

    <details className="ai-suggestions-content" open={count!==preview.tasks.length}>
      <summary><span>Gợi ý nhiệm vụ · {preview.tasks.length} mục</span><span className="ai-suggestions-count" aria-live="polite">{count}/{preview.tasks.length} đã thêm</span><Icon name="chevron-down" size={18}/></summary>
      <div className="ai-suggestion-grid">
        {preview.tasks.map((task,index)=>{
          const key=preview.previewKey+':'+index, added=addedKeys.includes(key), assigned=assignedKeys.includes(key);
          const checklist=task.checklist||[], dependencies=task.dependencies||[];
          return <article key={key} className={'ai-suggestion-card'+(added?' is-added':'')} aria-labelledby={headingId+'-'+index}>
            <div className="ai-suggestion-topline">
              <span className="ai-suggestion-number">{String(index+1).padStart(2,'0')}</span>
              <span className={'ai-suggestion-priority priority-'+task.priority.toLowerCase()}>{priorities[task.priority]}</span>
              {added&&<span className="ai-suggestion-added"><Icon name="check" size={14}/>{assigned?'Đã giao':'Đã thêm'}</span>}
            </div>
            <h5 id={headingId+'-'+index}>{task.title}</h5>
            <TaskDescription text={task.description}/>
            <dl className="ai-suggestion-meta">
              <div><dt><Icon name="users" size={15}/>Người phụ trách</dt><dd>{task.assignees.length
                ? <span className="ai-suggestion-people">{task.assignees.map(person=><span key={person.caseId}>{person.displayLabel}</span>)}</span>
                : <span className="ai-suggestion-missing">Cần chọn trong bản soạn</span>}</dd></div>
              <div><dt><Icon name="calendar" size={15}/>Hạn hoàn thành</dt><dd>{dueLabel(task.dueAt)}<small>Giờ Việt Nam</small></dd></div>
            </dl>
            {(checklist.length>0||dependencies.length>0||task.reason)&&<details className="ai-suggestion-extra">
              <summary><Icon name="file" size={15}/><span>Chi tiết gợi ý</span>{checklist.length>0&&<small>{checklist.length} mục checklist</small>}<Icon name="chevron-down" size={16}/></summary>
              <div>
                {checklist.length>0&&<section><h6>Checklist tham khảo</h6><ul className="ai-suggestion-checklist">{checklist.map((item,n)=><li key={n}><Icon name="check" size={14}/><span>{item}</span></li>)}</ul></section>}
                {dependencies.length>0&&<section><h6>Phụ thuộc tham khảo</h6><ul>{dependencies.map((item,n)=><li key={n}>{item}</li>)}</ul></section>}
                {(checklist.length>0||dependencies.length>0)&&<p className="ai-suggestion-reference">Checklist và phụ thuộc chỉ tham khảo trong phiên.</p>}
                {task.reason&&<p className="ai-suggestion-reason">{task.reason}</p>}
              </div>
            </details>}
            {task.warnings.length>0&&<div className="ai-suggestion-warnings" role="note">{task.warnings.map((warning,n)=><p key={n}><Icon name="alert" size={15}/><span>{warning}</span></p>)}</div>}
            <footer className="ai-suggestion-card-footer">
              <small>{added?'Có thể chỉnh sửa trong bản soạn':'Thêm để chọn người nhận và kiểm tra hạn'}</small>
              <button type="button" className={'ai-suggestion-add'+(added?' is-added':'')} disabled={added} onClick={()=>onAdd(task,index)}>
                <Icon name={added?'check':'plus'} size={17}/>{assigned?'Đã giao gợi ý '+(index+1):added?'Đã thêm gợi ý '+(index+1):'Thêm gợi ý '+(index+1)}
              </button>
            </footer>
          </article>;
        })}
      </div>
    </details>

    <footer className="ai-suggestions-footer">
      <p><Icon name="shield" size={17}/><span><strong>{assignedCount ? `${assignedCount} gợi ý đã giao.` : 'Chưa giao nhiệm vụ.'}</strong> Thêm gợi ý chỉ đưa nội dung vào bản soạn.</span></p>
      <div>{draftCount>0&&<button type="button" className="ai-suggestions-review" onClick={onReview}>Xem bản soạn ({draftCount})<Icon name="arrow-right" size={16}/></button>}
        <button type="button" className="secondary" onClick={onCancel}>Hủy gợi ý</button></div>
    </footer>
  </section>;
}
