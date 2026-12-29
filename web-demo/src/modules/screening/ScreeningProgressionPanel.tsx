import { useEffect, useState } from 'react';
import { GuideSummary } from '../../ui/GuideSummary';
import type { Case, Plan } from './types';
import type { Commands, DirtyChange } from './ScreeningWorkspace';
import { useScreeningDirty } from './useScreeningDirty';

const messages:Record<string,string>={
 AWAITING_ACCEPTANCE:'Một lời mời cho toàn bộ kế hoạch. Đọc các vòng và thời hạn, sau đó xác nhận tham gia.',
 ACCEPT_CHANGES:'Kế hoạch đã bổ sung yêu cầu. Sinh viên cần đọc và xác nhận lại trước khi tiếp tục; bài làm và kết quả cũ được giữ.',
 READY:'Đã đạt các vòng trước. Vòng tiếp theo đang chờ được mở.',
 ROUND_IN_PROGRESS:'Tiếp tục vòng đang mở. Chưa cần nhận thêm lời mời cho các vòng trong kế hoạch đã xác nhận.',
 REVIEWING:'Một kết quả đang được xem xét lại. Tạm khóa vòng sau và quyết định tiếp nhận; giữ nguyên bài đã làm.',
 FAILED:'Chưa đạt một vòng bắt buộc. Các vòng sau không được mở; kết quả này chưa phải quyết định từ chối tiếp nhận.',
 COMPLETED:'Đã đạt tất cả vòng bắt buộc. Doanh nghiệp xem xét tiếp nhận khi hồ sơ và các điều kiện còn hiệu lực.',
 SOURCE_BLOCKED:'Chưa thể tiếp tục: kiểm tra thời hạn giữ chỗ, quyền chia sẻ, kết quả vòng trước và nguồn hồ sơ hiện hành.',
 ACTIVITY_CLOSED:'Đã hết hạn hoạt động. Không thể mở thêm vòng hoặc tự gia hạn nguồn hồ sơ.',
 STOPPED:'Việc tham gia kế hoạch đã dừng. Không tự mở thêm vòng; người quản lý cần xử lý và mời lại nếu phù hợp.',
 PLAN_CLOSED:'Kế hoạch đã đóng. Giữ lịch sử; không mở thêm vòng.'
};
export const progressionLabel=(mode?:string)=>mode==='AUTO'?'Tự động chuyển vòng khi đạt':mode==='MANAGER'?'Quản lý xác nhận chuyển vòng':'Mời riêng từng vòng';

export function ScreeningProgressionPanel({screenCase:c,plan,own,commands,disabled,navigationDisabled,onDirty,onOpenCase,accepted,changeAccepted}:{screenCase:Case;plan:Plan;own:boolean;commands:Commands;disabled:boolean;navigationDisabled:boolean;onDirty:DirtyChange;onOpenCase:(id:string)=>void;accepted:boolean;changeAccepted:(v:boolean)=>void}){
 const [reason,setReason]=useState('');
 const dirty=useScreeningDirty('case:'+c.id+':progression',onDirty,()=>setReason(''));
 useEffect(()=>{if(commands.outcome?.path==='/screening/cases/'+c.id+'/advance'){setReason('');dirty.setDirty(false);}},[commands.outcome?.serial]);
 if(!c.progressionMode||c.progressionMode==='EACH_ROUND')return null;
 const state=c.progressionState||'ROUND_IN_PROGRESS',needsAck=own&&(c.capabilities.includes('RESPOND')||c.capabilities.includes('ACCEPT_PLAN'));
 return <section className={'screening-plan-journey is-'+state.toLowerCase()} aria-label="Tham gia toàn bộ kế hoạch">
  <header><div><p className="section-kicker">MỘT KẾ HOẠCH · MỘT LẦN NHẬN LỜI</p><h4>{progressionLabel(c.progressionMode)}</h4></div><span className="screening-round-count">{c.roundCount||1} vòng bắt buộc</span></header>
  <p role="status">{messages[state]||'Theo dõi tiến trình tuyển chọn trong kế hoạch.'}</p>
  <p>Bài test chỉ tính giờ khi bấm <strong>Bắt đầu bài đánh giá</strong>. Phỏng vấn cần lịch họp riêng. Tự chuyển vòng không tự tiếp nhận thực tập.</p>
  <details className="guide-toggle"><summary><GuideSummary icon="file" title="Xem yêu cầu toàn bộ kế hoạch" hint="Các vòng, hình thức và tiêu chí của kế hoạch" /></summary><ol>{(plan.rounds||[]).map(r=><li key={r.roundNo}><strong>Vòng {r.roundNo} · {r.title} · {r.method==='WRITTEN'?'Bài test':'Phỏng vấn'}</strong><ul>{r.rubric.map((line,i)=><li key={i}>{line}</li>)}</ul></li>)}</ol><p>Các vòng dùng chung hạn hoạt động và hạn nguồn hiển thị ở trên. Đề bài chỉ mở theo quyền và thời điểm thực hiện.</p></details>
  {needsAck&&<label className="screening-plan-ack"><input type="checkbox" checked={accepted} disabled={disabled} onChange={e=>changeAccepted(e.target.checked)}/>Tôi đã đọc tất cả các vòng, hình thức và thời hạn; đồng ý tham gia toàn bộ kế hoạch hiện hành.</label>}
  {own&&c.capabilities.includes('ACCEPT_PLAN')&&<button disabled={disabled||!accepted} onClick={()=>void commands.command('/screening/cases/'+c.id+'/accept-plan',{expectedVersion:c.version,expectedPlanVersion:plan.version})}>Xác nhận thay đổi kế hoạch</button>}
  {!own&&c.capabilities.includes('ADVANCE')&&<fieldset disabled={disabled}><legend>Mở vòng tiếp theo</legend><label>Căn cứ cho tiếp tục<input maxLength={120} value={reason} placeholder="Ví dụ: Đã rà soát kết quả vòng trước" onChange={e=>{setReason(e.target.value);dirty.setDirty(true);}}/></label><button disabled={!reason.trim()} onClick={()=>void commands.command('/screening/cases/'+c.id+'/advance',{expectedVersion:c.version,reasonCode:'CONTINUE_APPROVED',decisionRef:reason.trim()})}>Cho tiếp tục vòng tiếp theo</button><p>Sinh viên đã nhận lời cho kế hoạch; không cần xác nhận tham gia lần nữa.</p></fieldset>}
  <div className="screening-round-shortcuts">{c.roundProgress?.filter(r=>r.caseId&&r.caseId!==c.id&&r.state!=='CANCELLED').map(r=><button key={r.roundNo} className="secondary" disabled={navigationDisabled||disabled||dirty.dirty} onClick={()=>onOpenCase(r.caseId!)}>Mở vòng {r.roundNo} · {r.method==='WRITTEN'?'Bài test':'Phỏng vấn'}</button>)}</div>
 </section>;
}
