import {useState} from 'react';
import {Badge,Empty,Icon} from '../workspace-ui';
import {formatDateTimeDMY} from '../../ui/dateFormat';
import {stateLabel,type PlanOption} from './types';
import {screeningContext,screeningLabel,screeningRoundLabel,type ScreeningReference} from './screeningLabels';

export function ScreeningPlanPicker({options,selectedId,disabled,hasMore,onSelect,onMore,references}:{options:PlanOption[];selectedId:string;disabled:boolean;hasMore:boolean;onSelect:(id:string)=>void;onMore:()=>void;references:Record<string,ScreeningReference>}){
  const [query,setQuery]=useState(''),[state,setState]=useState('ALL');
  const rows=options.filter(option=>{
    const text=[screeningLabel(option.label,references[option.plan.cooperationId]),option.plan.id,option.plan.cooperationId,stateLabel[option.plan.state],screeningRoundLabel(option)].join(' ').toLocaleLowerCase('vi');
    return (state==='ALL'||option.plan.state===state)&&text.includes(query.trim().toLocaleLowerCase('vi'));
  });
  return <aside className="screening-plan-picker" aria-label="Danh sách kế hoạch tuyển chọn">
    <div className="screening-sidebar-heading"><h3>Kế hoạch và phân công</h3><Badge>{options.length}{hasMore?'+':''} kế hoạch</Badge></div>
    <p className="ws-field-note">Chọn kế hoạch để mở các vòng, phân công và ứng viên.</p>
    <div className="screening-picker-filters"><label>Tìm kế hoạch<input aria-label="Tìm kế hoạch" type="search" value={query} disabled={disabled} placeholder="Tên nhu cầu, trường hoặc mã…" onChange={e=>setQuery(e.target.value)}/></label>
      <label>Trạng thái kế hoạch<select aria-label="Trạng thái kế hoạch" value={state} disabled={disabled} onChange={e=>setState(e.target.value)}><option value="ALL">Tất cả trạng thái</option>{['DRAFT','PUBLISHED','CLOSED'].map(s=><option key={s} value={s}>{stateLabel[s]}</option>)}</select></label></div>
    <p className="screening-picker-coverage">Tìm và lọc trong {options.length} kế hoạch đã tải.</p>
    <ul className="screening-plan-list">{rows.map(option=>{
      const plan=option.plan,context=screeningContext(option.label),reference=references[plan.cooperationId],label=screeningLabel(option.label,reference);
      return <li key={plan.id}><button className={'secondary screening-plan-card '+(plan.id===selectedId?'is-selected':'')} aria-pressed={plan.id===selectedId} aria-label={label+' · '+screeningRoundLabel(option)+' · '+stateLabel[plan.state]} disabled={disabled} onClick={()=>onSelect(plan.id)}>
        <span className="screening-plan-card-top"><span className="screening-card-symbol"><Icon name={plan.method==='INTERVIEW'?'users':'file'} size={19}/></span><Badge tone={plan.state==='PUBLISHED'?'success':'neutral'}>{stateLabel[plan.state]}</Badge></span>
        <strong className="screening-plan-card-title">{reference?.title||context.title}</strong>
        {(reference?.school||context.enterprise)&&<span className="screening-plan-card-context">{[reference?.school||context.school,reference?.enterprise||context.enterprise].filter(Boolean).join(' · ')}</span>}
        <span className="screening-plan-card-method">{screeningRoundLabel(option)}</span>
        <span className="screening-plan-card-date">Mở {formatDateTimeDMY(plan.opensAt,'Asia/Ho_Chi_Minh')}</span>
        <span className="screening-plan-card-reference">Kế hoạch #{plan.id.slice(-8).toUpperCase()}{context.reference?' · Hợp tác #'+context.reference:''}</span>
        <span className="screening-record-open">{plan.id===selectedId?'Đang làm việc':'Mở kế hoạch'}<Icon name="arrow-right" size={15}/></span>
      </button></li>;
    })}</ul>
    {!options.length&&<Empty title="Chưa có kế hoạch được phân công" icon="layers">Tạo kế hoạch trong phạm vi được cấp quyền hoặc chờ phân công từ người phụ trách.</Empty>}
    {!!options.length&&!rows.length&&<Empty title="Không có kế hoạch khớp bộ lọc" icon="search"><button type="button" className="secondary" disabled={disabled} onClick={()=>{setQuery('');setState('ALL');}}>Xóa bộ lọc kế hoạch</button></Empty>}
    {hasMore&&<button type="button" className="secondary" disabled={disabled} onClick={onMore}>Xem thêm kế hoạch</button>}
  </aside>;
}
