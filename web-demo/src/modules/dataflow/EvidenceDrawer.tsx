import { useEffect, useId, useRef, useState } from 'react';
import type { Evidence, Overview, Plan, Selection, Work, WorkStatus } from './contracts';
import { codepoints, reasonError, statusLabel } from './model';
type Action = 'selection' | 'link' | 'resolve';
type Props = { evidence: Evidence | null; work: Work | null; overview: Overview; plan: Plan;
  onPlan: (plan: Plan) => void; onClose: () => void; disabled: boolean; returnFocus: HTMLElement | null };
export function EvidenceDrawer({ evidence, work, overview, plan, onPlan, onClose, disabled, returnFocus }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), id = useId();
  const [action, setAction] = useState<Action>('selection');
  const [reasons, setReasons] = useState<Record<Action,string>>({selection:'',link:'',resolve:''});
  const [error,setError] = useState(''),[notice,setNotice] = useState('');
  const [target,setTarget] = useState(evidence?.workId ?? ''),[status,setStatus] = useState<WorkStatus>('DONE');
  const reason = reasons[action], kind: Selection['targetKind'] = evidence ? 'EVIDENCE' : 'WORK';
  const targetId = evidence?.resultId ?? work!.workId;
  const selection = overview.currentSelection.find(item => item.targetKind === kind && item.targetId === targetId);
  const pending = plan.selectionDecisions.find(item => item.targetKind === kind && item.targetId === targetId);
  const excluded = pending ? pending.decision === 'EXCLUDE' : selection?.selection === 'EXCLUDED';
  const actionLabel = action === 'selection' ? excluded ? 'Khôi phục lựa chọn' : 'Loại khỏi báo cáo' : action === 'link' ? 'Liên kết công việc' : 'Giải quyết mâu thuẫn';
  useEffect(() => {
    const opener=returnFocus, previous=document.body.style.overflow;
    const fitViewport=()=>{
      const value=getComputedStyle(document.documentElement).getPropertyValue('zoom');
      const parsed=value.endsWith('%')?parseFloat(value)/100:parseFloat(value);
      const scale=Number.isFinite(parsed)&&parsed>0?parsed:1;
      // Bound the modal in layout units; text keeps the user's existing CSS/browser zoom.
      dialog.current?.style.setProperty('--dataflow-visible-height',`${window.innerHeight/scale}px`);
    };
    dialog.current?.showModal();fitViewport();document.body.style.overflow='hidden';
    window.addEventListener('resize',fitViewport);window.visualViewport?.addEventListener('resize',fitViewport);
    return () => {window.removeEventListener('resize',fitViewport);window.visualViewport?.removeEventListener('resize',fitViewport);
      document.body.style.overflow=previous;if(opener?.isConnected)opener.focus({preventScroll:true});};
  },[]);
  function close() {if(!disabled&&(!Object.values(reasons).some(value=>value.trim())||window.confirm('Bỏ nội dung quyết định chưa thêm vào đề xuất?')))onClose();}
  function apply() {
    const failure=reasonError(reason);
    if(failure){setError(failure);document.getElementById(id+'-reason')?.focus();return;}
    const normalized=reason.trim().normalize('NFC');
    if(action==='selection') {
      const decisions=plan.selectionDecisions.filter(item=>item.targetKind!==kind||item.targetId!==targetId);
      if(!excluded!==(selection?.selection==='EXCLUDED'))decisions.push({targetKind:kind,targetId,decision:excluded?'RESTORE':'EXCLUDE',expectedDecisionVersion:selection?.decisionVersion??0,reason:normalized});
      onPlan({...plan,selectionDecisions:decisions});
    } else if(action==='link'&&evidence) {
      const item=overview.works.find(item=>item.workId===target);
      if(!item){setError('Chọn công việc trong cùng hồ sơ.');return;}
      onPlan({...plan,links:[...plan.links.filter(link=>link.resultId!==evidence.resultId),{resultId:evidence.resultId,targetWorkId:item.workId,expectedWorkVersion:item.workVersion,reason:normalized}]});
    } else if(action==='resolve'&&work)onPlan({...plan,statusResolutions:[...plan.statusResolutions.filter(item=>item.workId!==work.workId),{workId:work.workId,expectedWorkVersion:work.workVersion,selectedStatus:status,reason:normalized}]});
    setReasons(previous=>({...previous,[action]:''}));setError('');setNotice('Đã thêm vào đề xuất. Chưa lưu — sẽ lưu khi xác nhận.');
  }
  return <dialog className="dataflow-drawer" ref={dialog} aria-labelledby={id+'-title'} onCancel={event=>{event.preventDefault();close();}} onKeyDown={event=>{
    if(event.key!=='Tab')return;
    const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')].filter(control=>control.getClientRects().length>0&&control.tabIndex>=0);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }}>
    <header className="dataflow-drawer-head"><div><p className="dataflow-kicker">{evidence?'Minh chứng':'Công việc'} · {evidence?.workRef??work?.workRef??'Chưa liên kết'}</p><h2 id={id+'-title'}>{evidence?.title??work?.title}</h2></div><button type="button" className="secondary" aria-label="Đóng chi tiết" disabled={disabled} onClick={close}>Đóng</button></header>
    <div className="dataflow-drawer-body">
      <dl className="dataflow-detail-list">
        {evidence&&<><div><dt>Nguồn</dt><dd>{evidence.originalLocator.kind==='CSV'?'Nhật ký CSV':'Nhiệm vụ JSON'}</dd></div><div><dt>Vị trí nguồn</dt><dd>{evidence.originalLocator.kind==='CSV'?`Dòng ${evidence.originalLocator.physicalStartLine}`:`Mục ${evidence.originalLocator.jsonPointer}`}</dd></div><div><dt>Trạng thái</dt><dd>{statusLabel[evidence.status]??'Chưa xác minh'}</dd></div></>}
        {work&&<div><dt>Trạng thái nguồn</dt><dd>{work.statuses.map(item=>statusLabel[item]).join(' / ')||'Chưa có minh chứng'}</dd></div>}
        <div><dt>Trong báo cáo</dt><dd>{excluded?'Đã loại':'Đang chọn'}</dd></div>
      </dl>
      <details><summary>Thông tin đối chiếu</summary><p>Chưa có tên tệp gốc, trích đoạn và lịch sử quyết định đầy đủ. Đối chiếu vị trí nguồn ở trên.</p><p>Phiên bản quyết định {selection?.decisionVersion??0}</p>{selection?.reason&&<blockquote>{selection.reason}</blockquote>}</details>
      <label className="dataflow-action-picker">Thao tác quyết định<select value={action} disabled={disabled} onChange={event=>{setAction(event.target.value as Action);setError('');setNotice('');}}><option value="selection">{excluded?'Khôi phục lựa chọn':'Loại khỏi báo cáo'}</option>{evidence&&<option value="link">Liên kết công việc</option>}{work&&<option value="resolve">Giải quyết mâu thuẫn</option>}</select></label>
      <form id={id+'-form'} className="dataflow-decision" onSubmit={event=>{event.preventDefault();if(!disabled)apply();}}>
        {action==='link'&&<label>Công việc đích<select value={target} onChange={event=>setTarget(event.target.value)} disabled={disabled}><option value="">Chọn công việc</option>{overview.works.map(item=><option key={item.workId} value={item.workId}>{item.workRef} · {item.title}</option>)}</select></label>}
        {action==='resolve'&&<label>Trạng thái được chọn<select value={status} onChange={event=>setStatus(event.target.value as WorkStatus)} disabled={disabled}>{(['OPEN','IN_PROGRESS','DONE'] as const).map(item=><option key={item} value={item}>{statusLabel[item]}</option>)}</select></label>}
        <label htmlFor={id+'-reason'}>Lý do quyết định</label><textarea id={id+'-reason'} value={reason} rows={3} onChange={event=>{setReasons(previous=>({...previous,[action]:event.target.value}));setNotice('');}} disabled={disabled} aria-invalid={!!error} aria-describedby={id+'-reason-help'}/>
        <p id={id+'-reason-help'} className="dataflow-muted">{codepoints(reason.trim().normalize('NFC'))}/500 ký tự · Lý do được giữ riêng cho thao tác đang chọn.</p>{error&&<p role="alert">{error}</p>}
      </form>
    </div>
    <footer className="dataflow-drawer-foot"><p role="status">{notice||'Chưa lưu — sẽ lưu khi xác nhận tại Báo cáo tuần.'}</p><button type="submit" form={id+'-form'} disabled={disabled||action==='link'&&!target}>{actionLabel}</button></footer>
  </dialog>;
}
