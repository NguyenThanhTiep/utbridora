import {useAiPreview} from '../AiDraftPreview';
import {CommandFeedback, useWorkflowCommand} from '../useWorkflowCommand';
import {aiProviderLabel} from '../../../aiSource';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, Notice } from '../../../components';
import { DateInput } from '../../../ui/DateInput';
import { workflowError } from '../workflow-api';
import { api } from '../../../api';
import './ai-task-planner.css';
import {phaseDates,roadmapError,vietnamInstant,type RoadmapResponse} from './taskPlanning';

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
  checklist?: string[];
  dependencies?: string[];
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
  contextVersion?:string;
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
  phaseKey?: string;
  assigneeEdited?: boolean;
  sourceKey?:string;
};

const SAMPLE_TEXT = `Công việc tuần này:
- Hoàn thiện bản trình bày cho buổi họp nhóm (ưu tiên cao)
- Tổng hợp kết quả khảo sát vào một bảng
- Kiểm tra tài liệu và ghi lại những chỗ cần sửa
- Chuẩn bị báo cáo tiến độ trước thứ Sáu`;

function toDateTimeLocal(iso: string): string {
  const d = new Date(new Date(iso).toLocaleString('en-US',{timeZone:'Asia/Ho_Chi_Minh'}));
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type PlannerProps = {
  groupId:string;contextId:string;initialRawText?:string;autoRun?:boolean;compact?:boolean;
  onCommitted?:(result:AiCommitResponse,summaryText:string)=>void;onShareSummary?:(text:string)=>void;
  onViewBoard?:()=>void;onViewTask?:(taskId:string,assignmentId?:string)=>void;onClose?:()=>void;
};
export function AiTaskPlanner(props:PlannerProps) {
  return <ScopedAiTaskPlanner key={props.groupId} {...props}/>;
}
function ScopedAiTaskPlanner({
  groupId,
  contextId,
  initialRawText = '',
  autoRun = false,
  compact = false,
  onCommitted,
  onShareSummary,
  onViewBoard,
  onViewTask,
  onClose,
}: PlannerProps) {
  const [rawText, setRawText] = useState(initialRawText);
  const draftContext=useRef(contextId);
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
  const plannerElement=useRef<HTMLElement|null>(null);
  const [lastSavedTask,setLastSavedTask]=useState('');
  const [mode,setMode]=useState<'quick'|'roadmap'>('quick');
  const [expanded,setExpanded]=useState(true);
  const [setupOpen,setSetupOpen]=useState(true);
  const [context,setContext]=useState<{groupId:string;window:{startDate:string;endDate:string};members:AiMemberOption[];memberWindows?:Record<string,{startDate:string;endDate:string}>;warnings?:string[]}|null>(null);
  const [goal,setGoal]=useState(''),[project,setProject]=useState(''),[skills,setSkills]=useState('');
  const [start,setStart]=useState(''),[weeks,setWeeks]=useState(8),[recipients,setRecipients]=useState<string[]>([]);
  const [roadmap,setRoadmap]=useState<RoadmapResponse|null>(null),[phaseIndex,setPhaseIndex]=useState(0);
  const [actions,setActions]=useState<{key:string;label:string;reason:string;missing:string[];allowed:boolean;taskId:string|null;assignmentId:string|null;version:string}[]>([]);
  const [phasePreviews,setPhasePreviews]=useState<Record<string,AiPlanResponse&{previewKey:string}>>({});
  const [assignedKeys,setAssignedKeys]=useState<string[]>([]);
  const [guidance,setGuidance]=useState(''),[resolving,setResolving]=useState(false);
  const applying=useRef(false);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const currentScope=useRef(''); currentScope.current=JSON.stringify([groupId,contextId,mode,phaseIndex,goal,project,skills,start,weeks,recipients]);
  const identity=useRef('');identity.current=groupId+':'+contextId;
  const contextRequest=useRef(0);
  const frameworkProposal=useAiPreview<RoadmapResponse>([groupId,contextId,goal,project,skills,start,weeks,recipients],()=>setWriteAccessLost(true));
  const phase=mode==='roadmap'?roadmap?.framework.phases[phaseIndex]:undefined;
  const phaseKey=phase?String(phaseIndex):'quick';
  const phaseRange=phase&&roadmap?phaseDates(roadmap.window.startDate,phase):undefined;
  const selectedWindows=recipients.map(id=>context?.memberWindows?.[id]||context?.window).filter((v):v is {startDate:string;endDate:string}=>!!v);
  const selectedWindow=selectedWindows.length?{startDate:selectedWindows.map(w=>w.startDate).sort().at(-1)!,endDate:selectedWindows.map(w=>w.endDate).sort()[0]}:context?.window;
  const draftsHere=drafts.filter(d=>(d.phaseKey||'quick')===phaseKey);
  const autoRan = useRef(false);
  const proposal = useAiPreview<AiPlanResponse & {previewKey:string}>([groupId,contextId,rawText,strategy,defaultDueDate,phaseKey,phase,recipients],()=>{setWriteAccessLost(true);setError('Quyền truy cập đã thay đổi. Hãy mở lại nhóm.');});
  const planning = proposal.session.busy;
  const activePreview=proposal.session.preview?.result||phasePreviews[phaseKey];
  const activePreviewRef=useRef(activePreview);activePreviewRef.current=activePreview;
  useEffect(()=>{const preview=proposal.session.preview?.result;if(preview&&phaseKey!=='quick')setPhasePreviews(old=>old[phaseKey]===preview?old:{...old,[phaseKey]:preview});},[proposal.session.preview,phaseKey]);
  const [added, setAdded] = useState<string[]>([]);
  useEffect(()=>{
    if(!committing && !roadmap && drafts.length===0 && !goal && !rawText)return;
    const leave=(e:Event)=>{if(committing || !window.confirm('Nội dung chưa giao chỉ ở phiên này. Rời và bỏ bản nháp?'))e.preventDefault();},unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[committing,roadmap,drafts.length,goal,rawText]);

  async function readContext() {
    const who=identity.current,ticket=++contextRequest.current;
    try {
      const value=await api<NonNullable<typeof context>>(`/t3/groups/${encodeURIComponent(groupId)}/ai-roadmap-context`,{headers:{'X-Context-Assignment-Id':contextId}});
      if(!alive.current||who!==identity.current||ticket!==contextRequest.current)return;
      if(value.groupId!==groupId)throw Error('Nhóm đã thay đổi.');
      setContext(value);setRecipients(old=>context?old.filter(id=>value.members.some(m=>m.caseId===id)):value.members.map(m=>m.caseId));setStart(old=>old||value.window.startDate);
    }catch(e){if(alive.current&&who===identity.current&&ticket===contextRequest.current)setError(workflowError(e));}
  }
  async function createFramework() {
    const invalid=roadmapError(start,weeks,selectedWindow);
    if(invalid||!goal.trim()||!project.trim()||!recipients.length){setError(invalid||'Bổ sung mục tiêu, dự án và sinh viên.');return;}
    setError('');
    await frameworkProposal.generate({},signal=>api<RoadmapResponse>(`/t3/groups/${encodeURIComponent(groupId)}/ai-roadmap-draft`,{
      method:'POST',signal,headers:{'X-Context-Assignment-Id':contextId},body:JSON.stringify({goal,project,skills,startDate:start,weeks,caseIds:recipients}),
    }),()=>({}));
  }
  async function refreshActions() {
    const scope=currentScope.current;
    try {const result=await api<{groupId:string;actions:typeof actions;coverage:string}>(`/t3/groups/${encodeURIComponent(groupId)}/mentor-next-actions`,{headers:{'X-Context-Assignment-Id':contextId}});
      if(alive.current&&scope===currentScope.current && result.groupId===groupId){setActions(result.actions);setGuidance(result.coverage);}
    }catch(e){if(scope===currentScope.current){setActions([]);setGuidance('Cần cập nhật quyền hoặc dữ liệu nhóm. '+workflowError(e));}}
  }
  async function resolveAction(action:typeof actions[number]) {
    if(resolving||committing)return;const scope=currentScope.current;setResolving(true);
    try {const result=await api<typeof action>(`/t3/groups/${encodeURIComponent(groupId)}/mentor-next-actions/resolve?`+new URLSearchParams({key:action.key,version:action.version}),{headers:{'X-Context-Assignment-Id':contextId}});
      if(!alive.current||scope!==currentScope.current)return;
      if(result.key!==action.key||!result.allowed)throw Error('Gợi ý đã thay đổi. Hãy cập nhật.');
      if(result.taskId){if(drafts.length>0&&!window.confirm('Nháp chưa giao chỉ trong phiên. Mở nhiệm vụ và giữ nháp ở trợ lý?'))return;onViewTask?.(result.taskId,result.assignmentId||undefined);}
      else setExpanded(true);
    }catch(e){if(scope===currentScope.current){setActions([]);setGuidance('Cần cập nhật dữ liệu. '+workflowError(e));}}finally{setResolving(false);}
  }
  async function viewSavedTask() {
    if(!lastSavedTask||resolving||committing||!onViewTask)return;
    const scope=currentScope.current;setResolving(true);
    try {
      // Canonical Java Task read rechecks current scope, including tasks outside the advisory's first page.
      const task=await api<{taskId:string;groupId:string;assignments:{assignmentId:string}[]}>(`/t3/tasks/${encodeURIComponent(lastSavedTask)}`,{headers:{'X-Context-Assignment-Id':contextId}});
      if(!alive.current||scope!==currentScope.current)return;
      if(task.taskId!==lastSavedTask||task.groupId!==groupId||!task.assignments?.[0]?.assignmentId)throw Error('Cần cập nhật nhiệm vụ trong nhóm.');
      onViewTask(task.taskId,task.assignments[0].assignmentId);
    }catch(e){if(alive.current&&scope===currentScope.current)setGuidance('Không thể mở nhiệm vụ; cập nhật quyền hoặc dữ liệu nhóm. '+workflowError(e));}finally{setResolving(false);}
  }
  async function applySuggestion(task:AiDraftTask,preview:AiPlanResponse&{previewKey:string},key:string) {
    if(applying.current || added.includes(key))return;
    applying.current=true;const scope=currentScope.current;
    try {
      // Existing quick previews remain compatible; a standard current read rechecks their scope.
      const result=await api<{groupId:string}>(`/t3/groups/${encodeURIComponent(groupId)}/ai-task-plan/validate`,{method:'POST',headers:{'X-Context-Assignment-Id':contextId},
        body:JSON.stringify({rawText:'',strategy,...(phaseRange?{...phaseRange,caseIds:recipients,expectedContextVersion:preview.contextVersion}:{})})});
      if(!alive.current||scope!==currentScope.current||result.groupId!==groupId||activePreviewRef.current?.previewKey!==preview.previewKey)return;
      setPlan(preview);setAdded(old=>[...old,key]);setDrafts(old=>[...old,{...task,draftId:crypto.randomUUID(),phaseKey,sourceKey:key,selected:true,dueLocal:toDateTimeLocal(task.dueAt),caseIds:task.assignees.map(a=>a.caseId)}]);
    }catch(e){if(scope===currentScope.current)setError(workflowError(e));}finally{applying.current=false;}
  }
  async function applyFramework() {
    const preview=frameworkProposal.session.preview?.result;
    if(!preview||applying.current)return;
    applying.current=true;const scope=currentScope.current;
    try {
      await api(`/t3/groups/${encodeURIComponent(groupId)}/ai-task-plan/validate`,{method:'POST',headers:{'X-Context-Assignment-Id':contextId},
        body:JSON.stringify({rawText:'',strategy,caseIds:recipients,phaseStart:preview.window.startDate,phaseEnd:preview.window.endDate,expectedContextVersion:preview.contextVersion})});
      if(!alive.current||scope!==currentScope.current||frameworkProposal.session.preview?.result!==preview)return;
      if(roadmap&&drafts.some(d=>d.phaseKey!=='quick')&&!window.confirm('Thay khung và bỏ nhiệm vụ lộ trình chưa giao?'))return;
      setRoadmap(preview);setPhasePreviews({});setDrafts(old=>old.filter(d=>!d.phaseKey||d.phaseKey==='quick'));setPhaseIndex(0);setSetupOpen(false);frameworkProposal.cancel();
    }catch(e){if(alive.current&&scope===currentScope.current)setError(workflowError(e));}finally{applying.current=false;}
  }

  const runPlan = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? (phase?`${phase.name}\n${phase.goal}\nSản phẩm dự kiến: ${phase.deliverable}\nTiêu chí: ${phase.criteria}`:rawText)).trim();
    if (text.length < 5) {
      setError('Hãy mô tả ngắn những việc nhóm cần làm.');
      return;
    }
    setError('');
    setCommittedInfo(null);
    try {
      const payload: { rawText: string; strategy: string; defaultDueAt?: string;caseIds?:string[];phaseStart?:string;phaseEnd?:string;expectedContextVersion?:string } = { rawText: text, strategy };
      if(phaseRange){Object.assign(payload,phaseRange,{caseIds:recipients,expectedContextVersion:roadmap?.contextVersion});}
      if (defaultDueDate) {
        payload.defaultDueAt = vietnamInstant(defaultDueDate + 'T17:00:00');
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
  }, [rawText, strategy, defaultDueDate, groupId, contextId,phaseKey,phase,phaseRange?.phaseStart,phaseRange?.phaseEnd,recipients]);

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
      return { ...item, caseIds: next, assigneeEdited:true };
    }));
  };

  const removeDraft = (draftId: string) => {
    setDrafts(current => current.filter(item => item.draftId !== draftId));
  };

  const addManualDraft = () => {
    if (!plan) return;
    const sorted = [...plan.members].sort((a, b) => a.activeTasks - b.activeTasks);
    const fallbackDue = phaseRange ? `${phaseRange.phaseEnd}T17:00` : defaultDueDate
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
      phaseKey,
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
      const locked=current.filter(item=>item.selected&&item.assigneeEdited&&(item.phaseKey||'quick')===phaseKey);
      for(const item of locked)for(const id of item.caseIds){loads.set(id,(loads.get(id)||0)+priorityPoints(item.priority));counts.set(id,(counts.get(id)||0)+1);}
      const selectedIndices = current
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.selected)
        .sort((a, b) => priorityPoints(b.item.priority) - priorityPoints(a.item.priority));
      const next = [...current];
      for (const { item, idx } of selectedIndices) {
        const weight = priorityPoints(item.priority);
        if((item.phaseKey||'quick')!==phaseKey)continue;
        if(item.assigneeEdited)continue;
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

    const selectedDrafts = draftsHere.filter(d => d.selected);
  const canSubmitCommit = !!plan?.canCommit && selectedDrafts.length > 0 && selectedDrafts.length<=30
    && selectedDrafts.every(d => d.title.trim().length > 0 && d.title.trim().length<=200 && d.description.trim().length > 0 && d.description.trim().length<=10000 && d.caseIds.length > 0 && !!d.dueLocal
      && (!phaseRange || d.dueLocal.slice(0,10)>=phaseRange.phaseStart && d.dueLocal.slice(0,10)<=phaseRange.phaseEnd));

  async function commitPlan() {
    if (!canSubmitCommit || committing || writeAccessLost) return;
    setError('');
    try {
      const items = selectedDrafts.map(d => ({
        title: d.title.trim(),
        description: d.description.trim(),
        dueAt: vietnamInstant(d.dueLocal),
        priority: d.priority,
        caseIds: d.caseIds,
        lateAllowed: true,
      }));
      command.run<AiCommitResponse>(`/t3/groups/${encodeURIComponent(groupId)}/ai-task-plan/commit`, {tasks:items,...phaseRange,...(phaseRange?{expectedContextVersion:roadmap?.contextVersion,planningCaseIds:recipients}:{})},res=>{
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
      setLastSavedTask(res.tasks[0].taskId);
      const sent=new Set(selectedDrafts.map(d=>d.draftId));setDrafts(old=>old.filter(d=>!sent.has(d.draftId)));setAssignedKeys(old=>[...old,...selectedDrafts.flatMap(d=>d.sourceKey?[d.sourceKey]:[])]);
      window.dispatchEvent(new CustomEvent('utbridora:tasks-updated', {
        detail: { groupId, taskIds: res.tasks.map(t => t.taskId) },
      }));
      onCommitted?.(res, summary);
      });
    } catch (e) {
      setError(workflowError(e));
    }
  }

  function guideLocalDraft() {
    const selector=draftsHere.length?'.ai-draft-card [aria-invalid="true"], .ai-planner-preview':activePreview?'section[aria-label="Bản xem trước chia việc"]':phase?'select':mode==='roadmap'?'[aria-label="Mục tiêu thực tập"]':'.ai-planner-writing textarea';
    const target=plannerElement.current?.querySelector<HTMLElement>(selector);
    const detail=target?.closest('details');if(detail)detail.open=true;target?.scrollIntoView({block:'center'});target?.focus();
  }
  return <section ref={plannerElement} className={'ai-planner' + (compact ? ' is-compact' : '')} aria-label="Chia việc cho nhóm">
    <header className="ai-planner-header">
      <span className="ai-planner-header-icon"><Icon name="sparkles" size={24}/></span>
      <div>
        <h3>Chia việc cho nhóm</h3>
        <p>Nhập các việc cần làm. AI sẽ gợi ý người phụ trách và hạn nộp để bạn xem lại trước khi giao.</p>
        {(proposal.session.preview || plan) && <small>{aiProviderLabel(proposal.session.preview?.result.mode || plan!.mode)}</small>}
      </div>
      <button type="button" className="secondary" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Thu gọn trợ lý':'Mở trợ lý'}</button>
      {onClose && <button type="button" className="ai-planner-close" aria-label="Đóng trợ lý chia việc" disabled={committing} onClick={()=>{if(!drafts.length&&!roadmap||window.confirm('Bỏ nội dung chưa giao trong phiên?'))onClose();}}><Icon name="close" size={18}/></button>}
    </header>

    <div className="ai-planner-body" hidden={!expanded}>
    <CommandFeedback command={command}/>
    {contextId!==draftContext.current&&<Notice tone="info" message="Bạn đang xem ngữ cảnh khác. Nội dung cũ được giữ để đối chiếu; trở về phạm vi ban đầu hoặc mở lại nhóm phù hợp."/>}
    <fieldset hidden={contextId!==draftContext.current} aria-label="Soạn và xác nhận chia việc" disabled={committing||writeAccessLost||contextId!==draftContext.current} style={{border:0,margin:0,padding:0,minWidth:0,display:'grid',gap:16}}>
    <div className="actions"><button type="button" className="secondary" aria-pressed={mode==='quick'} onClick={()=>{setMode('quick');setCommittedInfo(null);}}>Chia việc nhanh</button>
      <button type="button" className="secondary" aria-pressed={mode==='roadmap'} onClick={()=>{setMode('roadmap');setCommittedInfo(null);}}>Lập lộ trình thực tập</button></div>
    {mode==='roadmap'&&<section className="stack" aria-label="Lộ trình thực tập">
      <p>Khung, checklist và phụ thuộc chỉ tham khảo trong phiên. Chỉ nhiệm vụ đã xác nhận mới được lưu. Thời gian: Việt Nam.</p>
      <button type="button" className="secondary" onClick={()=>void readContext()}>Đọc nhóm phụ trách</button>
      <button type="button" className="secondary" aria-expanded={setupOpen} onClick={()=>setSetupOpen(v=>!v)}>{setupOpen?'Thu gọn thiết lập':'Sửa thiết lập'}</button>
      <div hidden={!setupOpen} className="ai-draft-grid">
        <label>Mục tiêu thực tập<textarea aria-label="Mục tiêu thực tập" maxLength={1000} value={goal} onChange={e=>setGoal(e.target.value)}/></label>
        <label>Dự án hoặc yêu cầu công việc<textarea aria-label="Dự án hoặc yêu cầu công việc" maxLength={4000} value={project} onChange={e=>setProject(e.target.value)}/></label>
        <label>Công nghệ hoặc kỹ năng (nếu có)<input maxLength={500} value={skills} onChange={e=>setSkills(e.target.value)}/></label>
        <label>Ngày bắt đầu lộ trình<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>Số tuần<input aria-label="Số tuần" type="number" min={2} max={12} value={weeks} aria-invalid={!!roadmapError(start,weeks,selectedWindow)} onChange={e=>setWeeks(Number(e.target.value))}/>
          <small>{roadmapError(start,weeks,selectedWindow)}</small></label>
        <div className="ai-roadmap-members"><strong>Sinh viên trong phạm vi</strong>{context?.members.map(m=><label key={m.caseId}><input type="checkbox" checked={recipients.includes(m.caseId)} onChange={e=>setRecipients(old=>e.target.checked?[...old,m.caseId]:old.filter(id=>id!==m.caseId))}/>{m.displayLabel}</label>)}</div>
      </div>
      {context?.warnings?.map((w,i)=><p key={i} role="note">{w}</p>)}
      <button type="button" className="t5-btn-teal" disabled={frameworkProposal.session.busy||planning||!context||!recipients.length||!goal.trim()||!project.trim()||!!roadmapError(start,weeks,selectedWindow)} onClick={()=>void createFramework()}><Icon name="sparkles"/>{frameworkProposal.session.busy?'Đang tạo khung…':'Tạo khung lộ trình bằng AI'}</button>
      {frameworkProposal.session.error&&<Notice tone="error" message={frameworkProposal.session.error}/>}
      {frameworkProposal.session.preview&&<div aria-label="Xem trước khung lộ trình"><p>{aiProviderLabel(frameworkProposal.session.preview.result.mode)} · {frameworkProposal.session.preview.result.notice}</p>
        <strong>{frameworkProposal.session.preview.result.framework.name}</strong><ol>{frameworkProposal.session.preview.result.framework.phases.map((p,i)=><li key={i}>Tuần {p.fromWeek}–{p.toWeek}: {p.name}</li>)}</ol>
        <button type="button" className="secondary" onClick={()=>void applyFramework()}>Áp dụng khung vào phiên</button>
        <button type="button" className="secondary" onClick={frameworkProposal.cancel}>Hủy khung gợi ý</button></div>}
      {roadmap&&<><p>{aiProviderLabel(roadmap.mode)} {roadmap.notice}</p><h4>{roadmap.framework.name} · Chưa lưu</h4>
        <button type="button" className="secondary" onClick={()=>{if(!window.confirm('Bỏ khung và nhiệm vụ chưa giao trong phiên? Nhiệm vụ đã giao vẫn được lưu.'))return;proposal.cancel();frameworkProposal.cancel();setRoadmap(null);setPhasePreviews({});setDrafts(old=>old.filter(d=>!d.phaseKey||d.phaseKey==='quick'));setSetupOpen(true);setCommittedInfo(null);}}>Hủy lộ trình trong phiên</button>
        <label>Giai đoạn đang chuẩn bị<select value={phaseIndex} onChange={e=>{setPhaseIndex(Number(e.target.value));setCommittedInfo(null);}}>{roadmap.framework.phases.map((p,i)=><option key={i} value={i}>Tuần {p.fromWeek}–{p.toWeek} · {p.name}</option>)}</select></label>
        {phase&&<details open><summary>Chi tiết giai đoạn · chỉ tham khảo</summary><div className="ai-draft-grid">{(['name','goal','deliverable','criteria'] as const).map((field,i)=><label key={field}>{['Tên giai đoạn','Mục tiêu giai đoạn','Sản phẩm dự kiến','Tiêu chí nghiệm thu'][i]}<textarea value={phase[field]} maxLength={field==='name'?200:1000} onChange={e=>{proposal.cancel();setPhasePreviews(old=>{const next={...old};delete next[phaseKey];return next;});setRoadmap(old=>old?{...old,framework:{...old.framework,phases:old.framework.phases.map((p,n)=>n===phaseIndex?{...p,[field]:e.target.value}:p)}}:old);}}/></label>)}</div><small>{phaseRange?.phaseStart} — {phaseRange?.phaseEnd}; chỉ sinh nội dung giai đoạn này.</small></details>}
        <button type="button" className="t5-btn-teal" disabled={planning||!phase||!phase.goal.trim()||!phase.deliverable.trim()||!phase.criteria.trim()} onClick={()=>void runPlan()}><Icon name="sparkles"/>{planning?'Đang chuẩn bị nhiệm vụ…':'Tạo nhiệm vụ cho giai đoạn đã chọn'}</button>
      </>}
    </section>}
    <div className="ai-planner-input-card" hidden={mode!=='quick'}>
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
    {activePreview && <section className="stack" aria-label="Bản xem trước chia việc">
      <details open={!activePreview.tasks.every((_,i)=>added.includes(activePreview.previewKey+':'+i))}><summary>Gợi ý nhiệm vụ · {activePreview.tasks.length} mục</summary>
      <h4>Gợi ý để thêm vào danh sách</h4><p>{aiProviderLabel(activePreview.mode)} · Kiểm tra gợi ý trước khi thêm. Các nhiệm vụ đang sửa được giữ nguyên.</p>
      {activePreview.tasks.map((task,index)=>{
        const preview=activePreview, key=preview.previewKey+':'+index;
        return <div key={key}><strong>{task.title}</strong><p>{task.description}</p>
          <button type="button" className="secondary" disabled={added.includes(key)} onClick={()=>void applySuggestion(task,preview,key)}>{assignedKeys.includes(key)?'Đã giao gợi ý '+(index+1):added.includes(key)?'Đã thêm gợi ý '+(index+1):'Thêm gợi ý '+(index+1)}</button></div>;
      })}
      <button type="button" className="secondary" onClick={()=>{proposal.cancel();setPhasePreviews(old=>{const next={...old};delete next[phaseKey];return next;});}}>Hủy gợi ý</button>
      </details>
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
        <button type="button" className="secondary" onClick={() => { if(draftsHere.length&&!window.confirm('Bỏ các nhiệm vụ chưa giao của phần đang chọn?'))return;proposal.cancel();setPlan(null); setDrafts(old=>old.filter(d=>(d.phaseKey||'quick')!==phaseKey)); setRawText(''); setCommittedInfo(null); }}>
          Tạo đợt chia việc mới
        </button>
      </div>
    </div>}

    {plan && draftsHere.length > 0 && <div className="ai-planner-preview">
      <div className="ai-preview-bar">
        <div className="ai-preview-bar-left">
          <h4>Xem lại trước khi giao</h4>
          <span className="ai-selection-count">{selectedDrafts.length}/{draftsHere.length} việc đã chọn</span>
        </div>
        <div className="ai-preview-bar-right">
          <button type="button" className="secondary" onClick={addManualDraft}>+ Thêm nhiệm vụ</button>
          {plan.members.length > 1 && <button type="button" className="secondary" onClick={() => rebalanceDrafts('WEIGHTED')}>Cân bằng tải</button>}
          {plan.members.length > 1 && <button type="button" className="secondary" onClick={() => rebalanceDrafts('ROUND_ROBIN')}>Chia xoay vòng</button>}
          <button type="button" className="secondary" onClick={() => setDrafts(d => d.map(x => (x.phaseKey||'quick')===phaseKey?{ ...x, selected: true }:x))}>Chọn tất cả</button>
          <button type="button" className="secondary" onClick={() => setDrafts(d => d.map(x => (x.phaseKey||'quick')===phaseKey?{ ...x, selected: false }:x))}>Bỏ chọn</button>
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
        {draftsHere.map((draft, index) => <article key={draft.draftId} className={'ai-draft-card' + (draft.selected ? '' : ' is-unchecked')}>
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

          <details open={draftsHere.length===1?true:undefined}><summary>{draft.title||'Nhiệm vụ chưa có tiêu đề'} · Chỉnh sửa</summary><div className="ai-draft-grid">
            <label className="ai-draft-wide">
              Tiêu đề nhiệm vụ
              <input aria-label="Tiêu đề nhiệm vụ" aria-invalid={!draft.title.trim()} type="text" maxLength={200} value={draft.title} onChange={e => updateDraft(draft.draftId, { title: e.target.value })} />
              {!draft.title.trim()&&<small>Nhập tiêu đề nhiệm vụ trước khi giao.</small>}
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
              {(!draft.dueLocal || phaseRange&&(draft.dueLocal.slice(0,10)<phaseRange.phaseStart||draft.dueLocal.slice(0,10)>phaseRange.phaseEnd))&&<small>Nhập hạn hợp lệ trong giai đoạn đang chọn.</small>}
            </label>
            <label className="ai-draft-wide">
              Nội dung và kết quả cần đạt · được lưu khi giao (gồm mục tiêu, sản phẩm, tiêu chí đã xác nhận)
              <textarea aria-label="Nội dung và kết quả cần đạt" aria-invalid={!draft.description.trim()} rows={3} maxLength={10000} value={draft.description} onChange={e => updateDraft(draft.draftId, { description: e.target.value })} />
              {!draft.description.trim()&&<small>Bổ sung nội dung, sản phẩm và tiêu chí cần đạt trước khi giao.</small>}
            </label>
          </div>
          <div className="ai-draft-grid"><label>Checklist tham khảo · chỉ trong phiên<textarea aria-label={'Checklist tham khảo nhiệm vụ '+(index+1)} rows={2} maxLength={2400} value={draft.checklist?.join('\n')||''} onChange={e=>updateDraft(draft.draftId,{checklist:e.target.value.split('\n')})}/></label>
            <label>Phụ thuộc tham khảo · chỉ trong phiên<textarea aria-label={'Phụ thuộc tham khảo nhiệm vụ '+(index+1)} rows={2} maxLength={2400} value={draft.dependencies?.join('\n')||''} onChange={e=>updateDraft(draft.draftId,{dependencies:e.target.value.split('\n')})}/></label></div>
          <p>Chỉ tham khảo trong phiên · Checklist và phụ thuộc không được lưu, không tự khóa nhiệm vụ.</p>

          {draft.warnings.length > 0 && <div className="ai-draft-warnings" role="note">
            {draft.warnings.map((w, i) => <span key={i}>{w}</span>)}
          </div>}

          <div className="ai-draft-assignees">
            <span className="ai-draft-assignees-label">Sinh viên phụ trách ({draft.caseIds.length} đã chọn):</span>
            {draft.caseIds.length===0&&<small>Chọn ít nhất một sinh viên trong phạm vi được phép.</small>}
            {draft.assigneeEdited&&<span>Đã chỉnh người nhận · giữ khi cân bằng. <button type="button" className="secondary" onClick={()=>updateDraft(draft.draftId,{assigneeEdited:false})}>Cho phép đề xuất lại người nhận</button></span>}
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
          </details>
        </article>)}
      </div>

      <footer className="ai-planner-footer">
        <span className="ai-planner-footer-hint">{selectedDrafts.length} việc đã chọn</span>
        {!canSubmitCommit&&<span role="note">Chọn 1–30 nhiệm vụ có đủ tiêu đề, nội dung, người nhận và hạn hợp lệ trong giai đoạn; cần quyền giao việc.</span>}
        {plan.canCommit ? <button type="button" className="t5-btn-teal ai-commit-btn" disabled={!canSubmitCommit || committing} onClick={() => void commitPlan()}>
          {committing ? 'Đang giao việc…' : `Giao ${selectedDrafts.length} việc đã chọn`}
        </button> : <button type="button" className="secondary ai-commit-btn" disabled={selectedDrafts.length === 0} onClick={() => void copyPlanForMentor()}>
          {copiedForMentor ? 'Đã sao chép đề xuất gửi Mentor' : `Sao chép ${selectedDrafts.length} nhiệm vụ gửi Mentor`}
        </button>}
      </footer>
    </div>}
    {roadmap&&committedInfo&&phaseIndex<roadmap.framework.phases.length-1&&<button type="button" className="secondary" onClick={()=>{setPhaseIndex(v=>v+1);setCommittedInfo(null);}}>Chuẩn bị giai đoạn tiếp theo</button>}
    <section className="stack" aria-label="Gợi ý bước tiếp theo"><h4>Gợi ý bước tiếp theo</h4>
      <p>{!roadmap&&mode==='roadmap'?'Nhập mục tiêu và tạo khung; chưa có nhiệm vụ được lưu.':draftsHere.length&&!canSubmitCommit?'Cần bổ sung thông tin, chọn nhiệm vụ hoặc kiểm tra quyền trước khi giao.':activePreview?'Đã có gợi ý chỉ trong phiên; kiểm tra nội dung và chọn phần sẽ giao.':phase&&!draftsHere.length?'Chọn giai đoạn và chuẩn bị nhiệm vụ; khung chỉ trong phiên.':'Chọn nhóm phụ trách và chia việc nhanh khi cần.'}</p>
      <button type="button" className="secondary" onClick={guideLocalDraft}>{draftsHere.length&&!canSubmitCommit?'Hoàn thiện thông tin nhiệm vụ':draftsHere.length?`Kiểm tra ${draftsHere.length} nhiệm vụ`:activePreview?`Kiểm tra ${activePreview.tasks.length} nhiệm vụ gợi ý`:phase?'Chọn giai đoạn chuẩn bị':mode==='roadmap'?'Nhập mục tiêu lộ trình':'Chuẩn bị chia việc nhanh'}</button>
      {lastSavedTask&&onViewTask&&<button type="button" className="secondary" disabled={resolving} onClick={()=>void viewSavedTask()}>Xem nhiệm vụ vừa giao</button>}
      <button type="button" className="secondary" onClick={()=>void refreshActions()}>Cập nhật gợi ý từ nhóm</button>
      {guidance&&<p>{guidance}</p>}{actions.map(a=><div key={a.key}><strong>{a.label}</strong><p>{a.reason} {a.missing.join('. ')}</p><button type="button" className="secondary" disabled={!a.allowed||resolving||!!a.taskId&&!onViewTask} onClick={()=>void resolveAction(a)}>{a.label}</button></div>)}
    </section>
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
