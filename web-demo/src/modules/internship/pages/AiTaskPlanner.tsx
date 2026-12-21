import {useAiPreview} from '../AiDraftPreview';
import {CommandFeedback, useWorkflowCommand} from '../useWorkflowCommand';
import {aiProviderLabel} from '../../../aiSource';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, Notice } from '../../../components';
import { DateInput } from '../../../ui/DateInput';
import { workflowError } from '../workflow-api';
import { api } from '../../../api';
import './ai-task-planner.css';

export type AiPlannedAssignee = { caseId: string; displayLabel: string };
export type AiDraftTask = {
  draftId: string;
  title: string;
  description: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  dueAt: string;
  assignees: AiPlannedAssignee[];
  reason: string;
  warnings: string[];
};
export type AiMemberOption = {
  caseId: string;
  displayLabel: string;
  activeTasks: number;
  revisionTasks: number;
  overdueTasks: number;
  weightedLoad?: number;
};
export type AiPlanResponse = {
  groupId: string;
  mode: string;
  modelUsed: string;
  canCommit: boolean;
  privacySummary: string;
  notice: string | null;
  termEndDate: string | null;
  members: AiMemberOption[];
  tasks: AiDraftTask[];
};
export type AiCommitResponse = {
  groupId: string;
  createdCount: number;
  tasks: { taskId: string; title: string; dueAt: string; priority: string; assignments: { caseId: string }[] }[];
};

type EditableDraft = AiDraftTask & {
  selected: boolean;
  dueLocal: string;
  caseIds: string[];
};

const SAMPLE_TEXT = `Công việc tuần này:
- Hoàn thiện bản trình bày cho buổi họp nhóm (ưu tiên cao)
- Tổng hợp kết quả khảo sát vào một bảng
- Kiểm tra tài liệu và ghi lại những chỗ cần sửa
- Chuẩn bị báo cáo tiến độ trước thứ Sáu`;

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AiTaskPlanner({
  groupId,
  contextId,
  initialRawText = '',
  autoRun = false,
  compact = false,
  onCommitted,
  onShareSummary,
  onViewBoard,
  onClose,
}: {
  groupId: string;
  contextId: string;
  initialRawText?: string;
  autoRun?: boolean;
  compact?: boolean;
  onCommitted?: (result: AiCommitResponse, summaryText: string) => void;
  onShareSummary?: (summaryText: string) => void;
  onViewBoard?: () => void;
  onClose?: () => void;
}) {
  const [rawText, setRawText] = useState(initialRawText);
  const [strategy, setStrategy] = useState<'BALANCED' | 'ROUND_ROBIN' | 'FOCUS_LIGHTEST' | 'GROUP_ALL'>('BALANCED');
  const [defaultDueDate, setDefaultDueDate] = useState('');
  const [error, setError] = useState('');
  const [writeAccessLost,setWriteAccessLost] = useState(false);
  const command = useWorkflowCommand(contextId,()=>{setWriteAccessLost(true);setError('Quyền truy cập đã đổi. Giữ nội dung và mở lại đúng nhóm.');});
  const committing=command.busy||command.pending;
  const [plan, setPlan] = useState<AiPlanResponse | null>(null);
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [committedInfo, setCommittedInfo] = useState<{
    count: number;
    summary: string;
    items: { title: string; assigneeText: string; dueLabel: string }[];
  } | null>(null);
  const [copiedForMentor, setCopiedForMentor] = useState(false);
  const autoRan = useRef(false);
  const proposal = useAiPreview<AiPlanResponse & {previewKey:string}>([groupId,contextId,rawText,strategy,defaultDueDate],()=>setError('Quyền truy cập đã thay đổi. Hãy mở lại nhóm.'));
  const planning = proposal.session.busy;
  const [added, setAdded] = useState<string[]>([]);
  useEffect(()=>{
    if(!committing)return;
    const leave=(e:Event)=>e.preventDefault(),unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[committing]);

  const runPlan = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? rawText).trim();
    if (text.length < 5) {
      setError('Hãy mô tả ngắn những việc nhóm cần làm.');
      return;
    }
    setError('');
    setCommittedInfo(null);
    try {
      const payload: { rawText: string; strategy: string; defaultDueAt?: string } = { rawText: text, strategy };
      if (defaultDueDate) {
        payload.defaultDueAt = new Date(defaultDueDate + 'T17:00:00').toISOString();
      }
      await proposal.generate({}, async signal => {
        const res = await api<AiPlanResponse>(`/t3/groups/${encodeURIComponent(groupId)}/ai-task-plan`, {
          method: 'POST', signal, headers: { 'X-Context-Assignment-Id': contextId }, body: JSON.stringify(payload),
        });
        if(res.groupId!==groupId) throw new Error('Nhóm trong gợi ý không còn phù hợp.');
        return {...res, previewKey:crypto.randomUUID()};
      },()=>({}));
    } catch (e) {
      setError(workflowError(e));
    }
  }, [rawText, strategy, defaultDueDate, groupId, contextId]);

  useEffect(() => {
    if (autoRun && initialRawText.trim().length >= 5 && !autoRan.current) {
      autoRan.current = true;
      void runPlan(initialRawText);
    }
  }, [autoRun, initialRawText, runPlan]);

  const updateDraft = (draftId: string, patch: Partial<EditableDraft>) => {
    setDrafts(current => current.map(item => item.draftId === draftId ? { ...item, ...patch } : item));
  };

  const toggleMember = (draftId: string, caseId: string) => {
    setDrafts(current => current.map(item => {
      if (item.draftId !== draftId) return item;
      const exists = item.caseIds.includes(caseId);
      const next = exists ? item.caseIds.filter(id => id !== caseId) : [...item.caseIds, caseId];
      return { ...item, caseIds: next };
    }));
  };

  const removeDraft = (draftId: string) => {
    setDrafts(current => current.filter(item => item.draftId !== draftId));
  };

  const addManualDraft = () => {
    if (!plan) return;
    const sorted = [...plan.members].sort((a, b) => a.activeTasks - b.activeTasks);
    const fallbackDue = defaultDueDate
      ? `${defaultDueDate}T17:00`
      : toDateTimeLocal(new Date(Date.now() + 3 * 86400_000).toISOString());
    const id = 'manual-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    setDrafts(current => [...current, {
      draftId: id,
      title: '',
      description: '',
      priority: 'NORMAL',
      dueAt: new Date(fallbackDue).toISOString(),
      dueLocal: fallbackDue,
      assignees: sorted[0] ? [{ caseId: sorted[0].caseId, displayLabel: sorted[0].displayLabel }] : [],
      caseIds: sorted[0] ? [sorted[0].caseId] : [],
      reason: 'Thêm thủ công',
      warnings: [],
      selected: true,
    }]);
  };

  const priorityPoints = (priority: 'LOW' | 'NORMAL' | 'HIGH') =>
    priority === 'HIGH' ? 3 : priority === 'LOW' ? 1 : 2;

  const baseMemberLoad = (m: AiMemberOption) =>
    m.weightedLoad ?? (m.activeTasks * 2 + m.revisionTasks + m.overdueTasks * 2);

  const rebalanceDrafts = (mode: 'WEIGHTED' | 'ROUND_ROBIN') => {
    if (!plan || plan.members.length === 0) return;
    const orderedMembers = [...plan.members].sort((a, b) => baseMemberLoad(a) - baseMemberLoad(b));
    const loads = new Map(orderedMembers.map(m => [m.caseId, mode === 'ROUND_ROBIN' ? 0 : baseMemberLoad(m)]));
    const counts = new Map(orderedMembers.map(m => [m.caseId, 0]));
    setDrafts(current => {
      const selectedIndices = current
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.selected)
        .sort((a, b) => priorityPoints(b.item.priority) - priorityPoints(a.item.priority));
      const next = [...current];
      for (const { item, idx } of selectedIndices) {
        const weight = priorityPoints(item.priority);
        let best = orderedMembers[0];
        for (const member of orderedMembers) {
          const curCount = counts.get(member.caseId) ?? 0;
          const bestCount = counts.get(best.caseId) ?? 0;
          const curLoad = loads.get(member.caseId) ?? 0;
          const bestLoad = loads.get(best.caseId) ?? 0;
          const better = mode === 'ROUND_ROBIN'
            ? (curCount < bestCount || (curCount === bestCount && curLoad < bestLoad))
            : (curLoad < bestLoad || (curLoad === bestLoad && curCount < bestCount));
          if (better) best = member;
        }
        loads.set(best.caseId, (loads.get(best.caseId) ?? 0) + weight);
        counts.set(best.caseId, (counts.get(best.caseId) ?? 0) + 1);
        const priLabel = item.priority === 'HIGH' ? 'Cao' : item.priority === 'LOW' ? 'Thấp' : 'Bình thường';
        next[idx] = {
          ...item,
          caseIds: [best.caseId],
          reason: mode === 'ROUND_ROBIN'
            ? `Chia xoay vòng đều trong đợt này (ưu tiên ${priLabel})`
            : `Cân bằng điểm tải theo độ ưu tiên (${priLabel}, +${weight}đ)`,
        };
      }
      return next;
    });
  };

  async function copyPlanForMentor() {
    if (!plan || selectedDrafts.length === 0) return;
    const memberMap = new Map(plan.members.map(m => [m.caseId, m.displayLabel]));
    const lines = selectedDrafts.map((d, i) => {
      const who = d.caseIds.map(id => memberMap.get(id) || 'Sinh viên').join(', ');
      const dueLabel = d.dueLocal ? new Date(d.dueLocal).toLocaleDateString('vi-VN') : 'chưa đặt hạn';
      const pri = d.priority === 'HIGH' ? 'Cao' : d.priority === 'LOW' ? 'Thấp' : 'Bình thường';
      return `${i + 1}. ${d.title.trim() || '(Chưa có tiêu đề)'} | Ưu tiên: ${pri} | Hạn: ${dueLabel} | Gợi ý: ${who}`;
    });
    const text = `Đề xuất chia ${selectedDrafts.length} nhiệm vụ cho nhóm (nhờ Mentor rà và giao):\n` + lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedForMentor(true);
      window.setTimeout(() => setCopiedForMentor(false), 3000);
    } catch {
      onShareSummary?.(text);
    }
  }

  const selectedDrafts = drafts.filter(d => d.selected);
  const canSubmitCommit = !!plan?.canCommit && selectedDrafts.length > 0
    && selectedDrafts.every(d => d.title.trim().length > 0 && d.description.trim().length > 0 && d.caseIds.length > 0 && !!d.dueLocal);

  async function commitPlan() {
    if (!canSubmitCommit || committing || writeAccessLost) return;
    setError('');
    try {
      const items = selectedDrafts.map(d => ({
        title: d.title.trim(),
        description: d.description.trim(),
        dueAt: new Date(d.dueLocal).toISOString(),
        priority: d.priority,
        caseIds: d.caseIds,
        lateAllowed: true,
      }));
      command.run<AiCommitResponse>(`/t3/groups/${encodeURIComponent(groupId)}/ai-task-plan/commit`, {tasks:items},res=>{
      if(res.groupId!==groupId || res.createdCount!==items.length || res.tasks.length!==items.length){setWriteAccessLost(true);setError('Biên nhận không khớp thao tác. Đối chiếu Bảng công việc trước khi tiếp tục.');return;}
      const memberMap = new Map((plan?.members || []).map(m => [m.caseId, m.displayLabel]));
      const createdItems = selectedDrafts.map(d => ({
        title: d.title.trim(),
        assigneeText: d.caseIds.map(id => memberMap.get(id) || 'Sinh viên').join(', '),
        dueLabel: d.dueLocal ? new Date(d.dueLocal).toLocaleDateString('vi-VN') : '',
      }));
      const lines = createdItems.map((item, i) =>
        `${i + 1}. ${item.title} (${item.assigneeText}${item.dueLabel ? ' · hạn ' + item.dueLabel : ''})`
      );
      const summary = `Đã giao ${res.createdCount} nhiệm vụ mới vào Bảng công việc:\n` + lines.join('\n');
      setCommittedInfo({ count: res.createdCount, summary, items: createdItems });
      setDrafts([]);setPlan(null);proposal.cancel();
      window.dispatchEvent(new CustomEvent('utbridora:tasks-updated', {
        detail: { groupId, taskIds: res.tasks.map(t => t.taskId) },
      }));
      onCommitted?.(res, summary);
      });
    } catch (e) {
      setError(workflowError(e));
    }
  }

  return <section className={'ai-planner' + (compact ? ' is-compact' : '')} aria-label="Chia việc cho nhóm">
    <header className="ai-planner-header">
      <span className="ai-planner-header-icon"><Icon name="layers" size={24}/></span>
      <div>
        <h3>Chia việc cho nhóm</h3>
        <p>Nhập các việc cần làm. AI sẽ gợi ý người phụ trách và hạn nộp để bạn xem lại trước khi giao.</p>
        {(proposal.session.preview || plan) && <small>{aiProviderLabel(proposal.session.preview?.result.mode || plan!.mode)}</small>}
      </div>
      {onClose && <button type="button" className="ai-planner-close" aria-label="Đóng trợ lý chia việc" disabled={committing} onClick={onClose}><Icon name="close" size={18}/></button>}
    </header>

    <div className="ai-planner-body">
    <CommandFeedback command={command}/>
    <fieldset aria-label="Soạn và xác nhận chia việc" disabled={committing||writeAccessLost} style={{border:0,margin:0,padding:0,minWidth:0,display:'grid',gap:16}}>
    <div className="ai-planner-input-card">
      <div className="ai-planner-writing">
      <div className="ai-planner-input-head">
        <label htmlFor={'ai-raw-' + groupId}>Những việc cần làm</label>
        <button type="button" className="ai-sample-btn" disabled={planning || committing} onClick={() => setRawText(SAMPLE_TEXT)}>
          <Icon name="file" size={15}/> Điền ví dụ
        </button>
      </div>
      <textarea
        id={'ai-raw-' + groupId}
        rows={compact ? 4 : 6}
        maxLength={6000}
        disabled={planning || committing}
        placeholder="Ví dụ: Hoàn thiện bản trình bày trước thứ Sáu, tổng hợp kết quả khảo sát và cập nhật báo cáo tiến độ."
        value={rawText}
        onChange={e => setRawText(e.target.value)}
      />
      <p className="ai-planner-privacy"><Icon name="shield" size={16}/> Thông tin cá nhân của sinh viên được che trước khi AI xử lý.</p>
      </div>
      <div className="ai-planner-controls">
        <label>
          Cách chia việc
          <select disabled={planning || committing} value={strategy} onChange={e => setStrategy(e.target.value as 'BALANCED' | 'ROUND_ROBIN' | 'FOCUS_LIGHTEST' | 'GROUP_ALL')}>
            <option value="BALANCED">Cân bằng tải hiện tại (theo độ ưu tiên)</option>
            <option value="ROUND_ROBIN">Chia xoay vòng đều trong đợt này</option>
            <option value="FOCUS_LIGHTEST">Ưu tiên sinh viên ít việc nhất</option>
            <option value="GROUP_ALL">Giao chung cho cả nhóm</option>
          </select>
        </label>
        <label>
          Hạn nộp dự phòng
          <DateInput type="date" aria-label="Hạn nộp dự phòng" value={defaultDueDate} onChange={e => setDefaultDueDate(e.target.value)} />
          <small>Dùng cho những việc bạn chưa ghi hạn.</small>
        </label>
        <button type="button" className="t5-btn-teal ai-analyze-btn" disabled={planning || committing || rawText.trim().length < 5} onClick={() => void runPlan()}>
          {planning ? 'Đang chuẩn bị gợi ý…' : plan || proposal.session.preview ? 'Tạo lại gợi ý' : 'Gợi ý chia việc'} <Icon name="arrow-right" size={16}/>
        </button>
      </div>
    </div>

    {error && <Notice tone="error" message={error} />}
    {proposal.session.error && <Notice tone="error" message={proposal.session.error}/>}
    {proposal.session.preview && <section className="stack" aria-label="Bản xem trước chia việc">
      <h4>Gợi ý để thêm vào danh sách</h4><p>{proposal.session.preview.result.privacySummary} {proposal.session.preview.result.notice} Các nhiệm vụ đang sửa được giữ nguyên.</p>
      {proposal.session.preview.result.tasks.map((task,index)=>{
        const preview=proposal.session.preview!.result, key=preview.previewKey+':'+index;
        return <div key={key}><strong>{task.title}</strong><p>{task.description}</p>
          <button type="button" className="secondary" disabled={added.includes(key)} onClick={()=>{
            setPlan(preview);setAdded(old=>[...old,key]);setDrafts(old=>[...old,{...task,draftId:crypto.randomUUID(),selected:true,dueLocal:toDateTimeLocal(task.dueAt),caseIds:task.assignees.map(a=>a.caseId)}]);
          }}>Thêm gợi ý {index+1}</button></div>;
      })}
      <button type="button" className="secondary" onClick={proposal.cancel}>Hủy gợi ý</button>
    </section>}
    {plan?.mode === 'fallback' && !committedInfo && <Notice tone="info" message="Các gợi ý được tạo từ danh sách bạn nhập. Hãy kiểm tra người phụ trách và hạn nộp trước khi giao." />}
    {proposal.session.preview?.result.tasks.length === 0 && <Notice tone="info" message="Chưa tìm thấy việc để chia. Hãy thử viết mỗi việc trên một dòng." />}

    {committedInfo && <div className="ai-planner-success" role="status">
      <div className="ai-planner-success-copy">
        <strong>Đã tạo thành công {committedInfo.count} nhiệm vụ vào Bảng công việc.</strong>
        <p>Sinh viên được phân công dưới đây đã có thể xem nhiệm vụ mới trên Bảng công việc của mình:</p>
        {committedInfo.items.length > 0 && <ul className="ai-planner-committed-list">
          {committedInfo.items.map((item, idx) => <li key={idx}>
            <span className="ai-committed-title">{item.title}</span>
            <small>{item.assigneeText}{item.dueLabel ? ` · Hạn ${item.dueLabel}` : ''}</small>
          </li>)}
        </ul>}
      </div>
      <div className="ai-planner-success-actions">
        {onViewBoard && <button type="button" className="t5-btn-teal" onClick={onViewBoard}>
          Xem trên Bảng công việc
        </button>}
        {onShareSummary && <button type="button" className="secondary" onClick={() => onShareSummary(committedInfo.summary)}>
          Gửi thông báo lịch việc vào nhóm
        </button>}
        <button type="button" className="secondary" onClick={() => { proposal.cancel();setPlan(null); setDrafts([]); setRawText(''); setCommittedInfo(null); }}>
          Tạo đợt chia việc mới
        </button>
      </div>
    </div>}

    {plan && drafts.length > 0 && !committedInfo && <div className="ai-planner-preview">
      <div className="ai-preview-bar">
        <div className="ai-preview-bar-left">
          <h4>Xem lại trước khi giao</h4>
          <span className="ai-selection-count">{selectedDrafts.length}/{drafts.length} việc đã chọn</span>
        </div>
        <div className="ai-preview-bar-right">
          <button type="button" className="secondary" onClick={addManualDraft}>+ Thêm nhiệm vụ</button>
          {plan.members.length > 1 && <button type="button" className="secondary" onClick={() => rebalanceDrafts('WEIGHTED')}>Cân bằng tải</button>}
          {plan.members.length > 1 && <button type="button" className="secondary" onClick={() => rebalanceDrafts('ROUND_ROBIN')}>Chia xoay vòng</button>}
          <button type="button" className="secondary" onClick={() => setDrafts(d => d.map(x => ({ ...x, selected: true })))}>Chọn tất cả</button>
          <button type="button" className="secondary" onClick={() => setDrafts(d => d.map(x => ({ ...x, selected: false })))}>Bỏ chọn</button>
        </div>
      </div>

      {plan.members.length > 0 && <div className="ai-balance-strip" aria-label="Phân bổ dự kiến theo thành viên">
        <span className="ai-balance-strip-label">Phân bổ dự kiến (Cao = 3đ, Bình thường = 2đ, Thấp = 1đ):</span>
        <div className="ai-balance-chips">
          {plan.members.map(member => {
            let addedCount = 0;
            let addedPoints = 0;
            for (const d of selectedDrafts) {
              if (d.caseIds.includes(member.caseId)) {
                addedCount++;
                addedPoints += priorityPoints(d.priority);
              }
            }
            return <span key={member.caseId} className={'ai-balance-chip' + (addedCount > 0 ? ' has-new' : '')}>
              <strong>{member.displayLabel}</strong>
              <small>hiện có {member.activeTasks} việc{addedCount > 0 ? ` · +${addedCount} mới (${addedPoints}đ)` : ' · +0 mới'}</small>
            </span>;
          })}
        </div>
      </div>}

      {!plan.canCommit && <div className="ai-hr-readonly-note" role="note">
        Người hướng dẫn phụ trách nhóm sẽ xác nhận và giao các việc này.
      </div>}

      <div className="ai-draft-list">
        {drafts.map((draft, index) => <article key={draft.draftId} className={'ai-draft-card' + (draft.selected ? '' : ' is-unchecked')}>
          <div className="ai-draft-top">
            <label className="ai-draft-check">
              <input type="checkbox" checked={draft.selected} onChange={e => updateDraft(draft.draftId, { selected: e.target.checked })} />
              <span>Nhiệm vụ {index + 1}</span>
            </label>
            <div className="ai-draft-top-right">
              {draft.reason && <span className="ai-draft-reason">{draft.reason}</span>}
              <button type="button" className="ai-draft-remove" aria-label={'Xóa nhiệm vụ ' + (index + 1)} onClick={() => removeDraft(draft.draftId)}>Xóa</button>
            </div>
          </div>

          <div className="ai-draft-grid">
            <label className="ai-draft-wide">
              Tiêu đề nhiệm vụ
              <input type="text" maxLength={200} value={draft.title} onChange={e => updateDraft(draft.draftId, { title: e.target.value })} />
            </label>
            <label>
              Mức ưu tiên
              <select value={draft.priority} onChange={e => updateDraft(draft.draftId, { priority: e.target.value as 'LOW' | 'NORMAL' | 'HIGH' })}>
                <option value="HIGH">Cao</option>
                <option value="NORMAL">Bình thường</option>
                <option value="LOW">Thấp</option>
              </select>
            </label>
            <label>
              Hạn hoàn thành
              <DateInput type="datetime-local" aria-label={'Hạn hoàn thành nhiệm vụ ' + (index + 1)} value={draft.dueLocal} onChange={e => updateDraft(draft.draftId, { dueLocal: e.target.value })} />
            </label>
            <label className="ai-draft-wide">
              Nội dung và kết quả cần đạt
              <textarea rows={3} maxLength={10000} value={draft.description} onChange={e => updateDraft(draft.draftId, { description: e.target.value })} />
            </label>
          </div>

          {draft.warnings.length > 0 && <div className="ai-draft-warnings" role="note">
            {draft.warnings.map((w, i) => <span key={i}>{w}</span>)}
          </div>}

          <div className="ai-draft-assignees">
            <span className="ai-draft-assignees-label">Sinh viên phụ trách ({draft.caseIds.length} đã chọn):</span>
            <div className="ai-assignee-chips">
              {plan.members.map(member => {
                const picked = draft.caseIds.includes(member.caseId);
                return <button
                  key={member.caseId}
                  type="button"
                  className={'ai-assignee-chip' + (picked ? ' is-picked' : '')}
                  aria-pressed={picked}
                  onClick={() => toggleMember(draft.draftId, member.caseId)}
                >
                  <span>{member.displayLabel}</span>
                  <small>{member.activeTasks} việc chưa xong</small>
                </button>;
              })}
            </div>
          </div>
        </article>)}
      </div>

      <footer className="ai-planner-footer">
        <span className="ai-planner-footer-hint">{selectedDrafts.length} việc đã chọn</span>
        {plan.canCommit ? <button type="button" className="t5-btn-teal ai-commit-btn" disabled={!canSubmitCommit || committing} onClick={() => void commitPlan()}>
          {committing ? 'Đang giao việc…' : `Giao ${selectedDrafts.length} việc đã chọn`}
        </button> : <button type="button" className="secondary ai-commit-btn" disabled={selectedDrafts.length === 0} onClick={() => void copyPlanForMentor()}>
          {copiedForMentor ? 'Đã sao chép đề xuất gửi Mentor' : `Sao chép ${selectedDrafts.length} nhiệm vụ gửi Mentor`}
        </button>}
      </footer>
    </div>}
    </fieldset>
    </div>
  </section>;
}

export type GroupTaskAlert = {
  taskId: string;
  title: string;
  dueAt: string;
  assigneeLabel: string;
  state: string;
  overdue: boolean;
};

export type GroupPendingReview = {
  taskId: string;
  title: string;
  dueAt: string;
  assigneeLabel: string;
};

export type GroupProgressSummary = {
  groupId: string;
  totalAssignments: number;
  newCount: number;
  inProgressCount: number;
  submittedCount: number;
  revisionCount: number;
  completedCount: number;
  overdueCount: number;
  summaryText: string;
  reminderDraft?: string;
  students: {
    caseId: string;
    displayLabel: string;
    openCount: number;
    submittedCount: number;
    revisionCount: number;
    completedCount: number;
    overdueCount: number;
  }[];
  dueAlerts?: GroupTaskAlert[];
  pendingReviews?: GroupPendingReview[];
};

export function readGroupAiProgress(groupId: string, contextId: string, signal?: AbortSignal) {
  return api<GroupProgressSummary>(`/t3/groups/${encodeURIComponent(groupId)}/ai-progress`, {
    headers: { 'X-Context-Assignment-Id': contextId },
    signal,
  });
}
