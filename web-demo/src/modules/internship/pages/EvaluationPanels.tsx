import '../../workspace-ui/enterprise-workspace.css';
import { EvaluationView } from './EvaluationView';
export { EvaluationView } from './EvaluationView';
export { SchoolEvaluations, VisibilityEditor } from './SchoolGradePanels';
import { useEffect, useId, useState } from 'react';
import { evaluationStateLabel } from '../displayLabels';
import { gradeAccessLost, previewTotal, rubricValid, scoreValid, scoresValid, toDraft, wireScores,
  type Evaluation, type MentorTemplate, type ScoreDraft } from '../evaluation';
import { workflowError, workflowPages, workflowRead } from '../workflow-api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { validVersion, type ReportFile } from '../workflow';
import { ReportEvidence } from './ReportEvidence';
import { FileDropzone } from '../../../ui/FileDropzone';
import { MentorTemplateEditor } from './MentorTemplateEditor';
import './mentor-templates.css';
import './mentor-evaluation-workbench.css';
import {
  consumeAutofill,
  subscribeAutofill,
  suggestEvaluationDraftForCriteria,
  type EvaluationTaskMetric,
} from '../../../ui/formAutofill';
import '../../../ui/form-autofill.css';

type Scope = { caseId: string; contextId?: string; denied: () => void };

export function MentorEvaluation({ caseId, termId, contextId, denied }: Scope & { termId: string }) {
  const [value,setValue]=useState<Evaluation | null>(null), [templates,setTemplates]=useState<MentorTemplate[]>([]);
  const [templateEditor,setTemplateEditor]=useState<{existing?:MentorTemplate}|null>(null), [templateBusy,setTemplateBusy]=useState(false);
  const [templateKey,setTemplateKey]=useState(''), [scores,setScores]=useState<ScoreDraft[]>([]), [dirty,setDirty]=useState(false);
  const [loading,setLoading]=useState(true), [error,setError]=useState(''), [refresh,setRefresh]=useState(0);
  const [historical,setHistorical]=useState<Evaluation | null>(null), [history,setHistory]=useState<Evaluation[]>([]), [version,setVersion]=useState('');
  const [evidenceCriterion, setEvidenceCriterion] = useState(0);
  const [tab,setTab]=useState<'scores'|'evidence'|'history'>('scores');
  const [assistBusy,setAssistBusy]=useState(false);
  const [assistNote,setAssistNote]=useState('');
  const formId=useId(), tabsId=useId();
  const command=useWorkflowCommand(contextId,denied,gradeAccessLost);
  useEffect(()=>{
    if(!dirty && !command.pending && !command.busy)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty,command.pending,command.busy]);
  useEffect(() => {
    const c=new AbortController();setLoading(true);setError('');setValue(null);setHistorical(null);setHistory([]);
    void (async () => {
      const current=await workflowRead<Evaluation | undefined>('/t3/evaluations?caseId='+caseId,contextId,c.signal);
      if (c.signal.aborted) return;
      if (current) {
        if (current.caseId!==caseId || !rubricValid(current.template)) {denied();return;}
        setValue(current);
        if (!dirty) setScores(toDraft(current).sort((a,b)=>current.template.criteria.findIndex(c=>c.criterionCode===a.criterionCode)-current.template.criteria.findIndex(c=>c.criterionCode===b.criterionCode)));
        const list=await workflowPages<Evaluation>('/t3/evaluations/'+current.evaluationId+'/history',contextId,c.signal);
        if (c.signal.aborted) return;
        if (list.some(v=>v.caseId!==caseId || v.evaluationId!==current.evaluationId)) {denied();return;}
        setHistory(list);
        if (version) {
          const old=await workflowRead<Evaluation>('/t3/evaluations/'+current.evaluationId+'?version='+version,contextId,c.signal);
          if (c.signal.aborted) return;
          if (old.caseId!==caseId || old.evaluationId!==current.evaluationId || old.version!==Number(version)) {denied();return;}
          setHistorical(old);
        }
      }
      {
        const list=await workflowPages<MentorTemplate>('/t3/mentor-evaluation-templates?caseId='+caseId,contextId,c.signal);
        if (c.signal.aborted) return;
        if (list.some(t=>!rubricValid(t.template) || t.caseId && t.caseId!==caseId)) {setError('Mẫu đánh giá không hợp lệ. Liên hệ người phụ trách.');return;}
        setTemplates(list);
      }
    })().catch(e=>{if (!c.signal.aborted) {setValue(null);setHistory([]);setHistorical(null);if(gradeAccessLost(e)) denied();else setError(workflowError(e));}})
      .finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return ()=>c.abort();
  },[caseId,termId,contextId,refresh,version]);
  const selectedTemplate=templates.find(t=>t.template.templateId+':'+t.template.templateVersion===templateKey);
  const template=value?.template || selectedTemplate?.template;
  const valid=!!template && scoresValid(template,scores);
  const completed=template?.criteria.filter((_,i)=>scores[i] && scoreValid(scores[i].score)).length || 0;
  const total=template ? previewTotal(template,scores) : null;
  const editing=!version && !!template && (!value || value.state==='DRAFT');
  const blocked=loading || !!error || command.busy || command.pending || templateBusy || !!templateEditor;
  const openTemplate=(existing?:MentorTemplate)=>{
    if(blocked || value&&dirty || !value&&dirty && !window.confirm('Điểm và nhận xét chưa lưu. Bỏ các thay đổi để chỉnh mẫu đánh giá?'))return;
    setTemplateEditor({existing});
  };
  const done=()=>{setDirty(false);setVersion('');setAssistNote('');setRefresh(n=>n+1);};
  const change=(index:number,patch:Partial<ScoreDraft>)=>{setDirty(true);setScores(old=>old.map((s,i)=>i===index?{...s,...patch}:s));};
  const suggestFromProgress = async () => {
    if (!template || assistBusy) return;
    setAssistBusy(true);
    setAssistNote('');
    try {
      const page = await workflowRead<{ content: { dueAt: string; assignments: { caseId: string; state: string }[] }[] }>(
        '/t3/tasks?caseId=' + encodeURIComponent(caseId) + '&page=0&size=100',
        contextId,
        new AbortController().signal,
      );
      const metrics: EvaluationTaskMetric = { total: 0, completed: 0, submitted: 0, inProgress: 0, revision: 0, overdue: 0 };
      const nowMs = Date.now();
      for (const task of page?.content || []) {
        const dueMs = Date.parse(task.dueAt);
        for (const a of task.assignments || []) {
          if (a.caseId !== caseId) continue;
          metrics.total++;
          if (a.state === 'COMPLETED') metrics.completed++;
          else if (a.state === 'SUBMITTED') metrics.submitted++;
          else if (a.state === 'REVISION_REQUIRED') metrics.revision++;
          else metrics.inProgress++;
          if (Number.isFinite(dueMs) && dueMs < nowMs && !['COMPLETED', 'SUBMITTED'].includes(a.state)) {
            metrics.overdue++;
          }
        }
      }
      const drafted = suggestEvaluationDraftForCriteria(template.criteria, metrics);
      const byCode = new Map(drafted.scores.map(item => [item.criterionCode, item]));
      setScores(current => template.criteria.map((c, idx) => {
        const existing = current[idx] || { criterionCode: c.criterionCode, score: '', comment: '', evidenceFileIds: [] };
        const rec = byCode.get(c.criterionCode);
        if (!rec) return existing;
        return {
          ...existing,
          score: existing.score.trim() ? existing.score : rec.score,
          comment: existing.comment.trim() ? existing.comment : rec.comment,
        };
      }));
      setDirty(true);
      setAssistNote(drafted.summary);
    } catch {
      setAssistNote('Chưa đọc được tiến độ nhiệm vụ của sinh viên để gợi ý. Bạn vẫn có thể nhập điểm thủ công.');
    } finally {
      setAssistBusy(false);
    }
  };
  useEffect(() => {
    if (!editing || !template) return;
    if (consumeAutofill('mentor-evaluation')) {
      void suggestFromProgress();
    }
    return subscribeAutofill('mentor-evaluation', () => {
      void suggestFromProgress();
    });
  }, [editing, template?.templateId, template?.templateVersion]);
  return <section className="stack enterprise-workspace mew" aria-label="Mentor chấm đánh giá"><div className="t3-card-heading"><div><span className="mew-eyebrow">ĐÁNH GIÁ CỦA MENTOR</span><h2>Chấm đánh giá thực tập</h2></div>
    <button type="button" className="secondary" disabled={command.busy || command.pending || !!templateEditor} onClick={()=>setRefresh(n=>n+1)}>Tải lại đánh giá</button></div>
    {loading && <p role="status">Đang tải đánh giá…</p>}{error && <p role="alert">{error}</p>}<CommandFeedback command={command}/>
    {!loading && !error && <>
      <div className="mew-overview"><div><span className={'mew-status state-'+(value?.state||'DRAFT')}>{value?evaluationStateLabel(value.state):'Chưa có đánh giá'}</span><p>{value?'Lần đánh giá '+value.revisionNo+' · Bản lưu '+value.version:'Chọn mẫu, nhập điểm và lưu bản nháp để bắt đầu.'}{template?' · Mẫu phiên bản '+template.templateVersion:''}</p><small>{editing?completed+'/'+template!.criteria.length+' tiêu chí đã có điểm hợp lệ':'Đánh giá đã nộp chỉ được xem; kết quả cần nhà trường công bố.'}</small></div><div className="mew-total"><span>{editing?'Điểm dự kiến':'Điểm tổng'}</span><strong>{editing?total??'—':value?.total100.toFixed(2)??'—'}<small> / 100</small></strong></div></div>
      {value && <ol className="mew-progress" aria-label="Tiến trình đánh giá">{[['DRAFT','Soạn đánh giá'],['SUBMITTED','Đã nộp'],['PUBLISHED','Đã công bố']].map(([state,label],i)=><li key={state} aria-current={value.state===state?'step':undefined}><span>{i+1}</span>{label}</li>)}</ol>}
      <details className="mt-catalogue" open={!value||undefined}><summary>{value?'Quản lý mẫu đánh giá của nhóm':'Chọn hoặc tạo mẫu đánh giá'}</summary>
      {value&&<p className="mt-snapshot-note">Đánh giá hiện tại giữ nguyên mẫu phiên bản {value.template.templateVersion}. Mẫu mới chỉ dùng cho đánh giá mới.{dirty?' Lưu điểm và nhận xét trước khi quản lý mẫu.':''}</p>}
      <div className="mt-template-toolbar"><label>{value?'Mẫu trong phạm vi được giao':'Mẫu đánh giá áp dụng'}<select value={templateKey} disabled={blocked||!!value&&dirty} onChange={e=>{
        if(!value&&dirty && !window.confirm('Điểm và nhận xét chưa lưu. Bỏ các thay đổi để chọn mẫu khác?'))return;
        const t=templates.find(t=>t.template.templateId+':'+t.template.templateVersion===e.target.value)?.template;setTemplateKey(e.target.value);
        if(!value){setDirty(false);setScores(t?.criteria.map(c=>({criterionCode:c.criterionCode,score:'',comment:'',evidenceFileIds:[]})) || []);}
      }}><option value="">Chọn mẫu đánh giá…</option>{templates.map(t=><option key={t.template.templateId+':'+t.template.templateVersion} value={t.template.templateId+':'+t.template.templateVersion}>{t.name} · Phiên bản {t.template.templateVersion}{t.groupId?' · Nhóm được giao':' · Nhà trường'}</option>)}</select></label>
        <button type="button" disabled={blocked||!!value&&dirty} onClick={()=>openTemplate()}>+ Tạo mẫu đánh giá</button>
        {selectedTemplate?.managed && <button type="button" className="secondary" disabled={blocked||!!value&&dirty} onClick={()=>openTemplate(selectedTemplate)}>Tạo phiên bản mới</button>}
      </div></details>
      {!value && templates.length===0 && <div className="mt-empty"><h3>Chưa có mẫu đánh giá phù hợp</h3><p>Bạn có thể tạo mẫu ngay cho nhóm được phân công, không cần yêu cầu cấp quyền riêng. Sau khi lưu mẫu, nhập điểm và nhận xét cho sinh viên.</p></div>}
      {!value && selectedTemplate && <p className="mt-snapshot-note">Mỗi tiêu chí chấm từ 0 đến 5. Mẫu được giữ nguyên khi lưu đánh giá; các phiên bản mẫu mới chỉ dùng cho đánh giá mới.</p>}
      {template && <div className="mew-tabs" role="tablist" aria-label="Các phần đánh giá">{([['scores','Chấm điểm'],['evidence','Minh chứng'],['history','Lịch sử']] as const).map(([key,label])=><button key={key} type="button" role="tab" id={tabsId+'-'+key} aria-controls={tabsId+'-panel-'+key} aria-selected={tab===key} disabled={blocked||key==='history'&&!value} onClick={()=>setTab(key)}>{label}{key==='evidence'&&<span>{scores.reduce((n,s)=>n+s.evidenceFileIds.length,0)}</span>}</button>)}</div>}
      {value && <div role="tabpanel" id={tabsId+'-panel-history'} aria-labelledby={tabsId+'-history'} hidden={tab!=='history'} className="mew-history"><h3>Lịch sử và phiên bản đánh giá</h3><p>Chọn bản lưu để đối chiếu. Bản trong lịch sử chỉ được xem.</p><label>Lịch sử đánh giá<select value={version} disabled={blocked} onChange={e=>{
        if(dirty&&!window.confirm('Điểm và nhận xét chưa lưu. Bỏ thay đổi để xem bản lưu khác?'))return;
        setDirty(false);setVersion(e.target.value);
      }}>
        <option value="">Bản hiện tại</option>{history.map(v=><option key={v.version} value={v.version}>Bản lưu {v.version} · Lần đánh giá {v.revisionNo} · {evaluationStateLabel(v.state)}</option>)}</select></label>
        <EvaluationView mentorView value={historical || value} contextId={contextId} denied={denied}/></div>}
      {tab==='scores' && (version || value&&value.state!=='DRAFT') && <div role="tabpanel" id={tabsId+'-panel-scores'} aria-labelledby={tabsId+'-scores'}>{version?<p>Đang xem bản lưu trong lịch sử. <button type="button" className="secondary" disabled={blocked} onClick={()=>setVersion('')}>Về bản hiện tại</button></p>:<EvaluationView mentorView hideEvidence value={value!} contextId={contextId} denied={denied}/>}</div>}
      {value && !editing && <div role="tabpanel" id={tabsId+'-panel-evidence'} aria-labelledby={tabsId+'-evidence'} hidden={tab!=='evidence'} className="mew-evidence"><h3>Minh chứng đã lưu</h3><p>Các tệp gắn với đúng bản đánh giá đang xem.</p>{(historical||value).template.criteria.map(c=><article className="mew-readonly-evidence" key={c.criterionCode}><h4>{c.label}</h4><ReportEvidence evaluation reportId={value.evaluationId} contextId={contextId} denied={denied} fileIds={(historical||value).scores.find(s=>s.criterionCode===c.criterionCode)?.evidenceFileIds||[]} editable={false} disabled={blocked} changed={()=>{}}/></article>)}</div>}
      {!version && template && (!value || value.state==='DRAFT') && <>
        <form id={formId} role="region" aria-label="Nội dung đánh giá" onSubmit={e=>{e.preventDefault();if(blocked || !valid || !template)return;
          command.run<Evaluation>(value?'/t3/evaluations/'+value.evaluationId:'/t3/evaluations',value?
            {expectedVersion:value.version,scores:wireScores(scores)}:{caseId,templateId:template.templateId,templateVersion:template.templateVersion,scores:wireScores(scores)},
            saved=>{if(saved.caseId!==caseId || value && saved.evaluationId!==value.evaluationId){denied();return;}done();},value?'PUT':'POST');
        }}><fieldset disabled={blocked} className="mew-fields"><legend className="mew-sr-only">{value?'Sửa bản nháp đánh giá':'Chấm theo mẫu đánh giá mới'}</legend>
          <footer className="mew-actions" hidden={tab==='history'}>
            <div><strong>{dirty?'Có thay đổi chưa lưu':value?'Đã lưu bản nháp':'Chưa lưu đánh giá'}</strong><small>{dirty&&value?'Lưu thay đổi trước khi nộp đánh giá.':'Sau khi nộp, đánh giá chuyển sang chỉ xem.'}</small></div>
            <div className="button-row">
              <button disabled={blocked || !valid || !!value && !dirty}>{value?'Lưu đánh giá':'Tạo bản nháp đánh giá'}</button>
              {value && <button type="button" className="secondary" disabled={blocked || dirty || !validVersion(value.version)}
                onClick={()=>command.run('/t3/evaluations/'+value.evaluationId+'/submit',{expectedVersion:value.version},done)}>Nộp đánh giá</button>}
            </div>
          </footer>
          <div role="tabpanel" id={tabsId+'-panel-scores'} aria-labelledby={tabsId+'-scores'} hidden={tab!=='scores'}><div className="mew-section-heading"><div><h3>Điểm và nhận xét</h3><p>Chấm từ 0 đến 5. Điểm tổng được tính theo trọng số.</p></div><span>{template.criteria.length} tiêu chí</span></div>
          <div className="utb-autofill-box" role="region" aria-label="Gợi ý đánh giá từ tiến độ">
            <div className="utb-autofill-head">
              <strong>Gợi ý điểm và nhận xét từ tiến độ thực tập <span className="utb-autofill-badge">Tự điền nhanh</span></strong>
              <button type="button" className="secondary" disabled={blocked || assistBusy} onClick={() => void suggestFromProgress()}>
                {assistBusy ? 'Đang tổng hợp…' : 'Điền gợi ý vào các ô trống'}
              </button>
            </div>
            {assistNote && <p className="utb-autofill-status" role="status">{assistNote}</p>}
          </div>
          <div className="mew-criteria">
          {template.criteria.map((c,index)=><div className="t3-criterion-card mew-criterion" key={c.criterionCode}>
            <div className="t3-criterion-head">
              <h3><span className="mew-number">{index+1}</span>{c.label} <span className="t3-weight">Trọng số {c.weight}%</span></h3>
              <label className="t3-criterion-score"><span>Điểm (0–5)</span><input type="text" inputMode="decimal" required aria-label={'Điểm ' + c.label + ' (0–5)'} placeholder="0–5" value={scores[index]?.score || ''} onChange={e=>change(index,{score:e.target.value})}/></label>
            </div>
            <label className="mew-comment">Nhận xét {c.label}<textarea rows={2} maxLength={2000} placeholder="Ghi nhận xét dựa trên công việc và minh chứng…" aria-label={'Nhận xét '+c.label} value={scores[index]?.comment || ''} onChange={e=>change(index,{comment:e.target.value})}/><small>{scores[index]?.comment.length||0}/2.000 ký tự</small></label>
          </div>)}</div></div>
          <div role="tabpanel" id={tabsId+'-panel-evidence'} aria-labelledby={tabsId+'-evidence'} hidden={tab!=='evidence'} className="mew-evidence"><h3>Minh chứng theo tiêu chí</h3>{!value?<p>Lưu bản nháp đánh giá trước để tải minh chứng lên.</p>:<><p>Chọn tiêu chí cần bổ sung. Tệp đã tải cần được kiểm tra sạch; lưu đánh giá để ghi nhận các thay đổi.</p><label>Tiêu chí nhận minh chứng<select value={evidenceCriterion} onChange={e=>setEvidenceCriterion(Number(e.target.value))}>{template.criteria.map((c,i)=><option key={c.criterionCode} value={i}>{c.label} · {scores[i]?.evidenceFileIds.length||0} tệp</option>)}</select></label>
          {template.criteria.map((c,index)=><div className="t3-criterion-evidence" key={c.criterionCode} hidden={index!==evidenceCriterion}>
              {scores[index] && <ReportEvidence evaluation reportId={value.evaluationId} contextId={contextId} denied={denied}
                fileIds={scores[index].evidenceFileIds} editable disabled={blocked} changed={ids=>change(index,{evidenceFileIds:ids})}/>}
              {scores[index] && <EvaluationUploads value={value} score={scores[index]} command={command}
                denied={denied} blocked={blocked} changed={ids=>change(index,{evidenceFileIds:ids})}/>}
          </div>)}</>}</div>

        </fieldset></form>
      </>}
    </>}
    {templateEditor && <MentorTemplateEditor caseId={caseId} contextId={contextId} existing={templateEditor.existing} denied={denied} forFuture={!!value}
      close={()=>setTemplateEditor(null)} boundary={setTemplateBusy} saved={saved=>{
        setTemplates(old=>[saved,...old.filter(t=>t.template.templateId!==saved.template.templateId)]);
        setTemplateKey(saved.template.templateId+':'+saved.template.templateVersion);
        if(!value){setScores(saved.template.criteria.map(c=>({criterionCode:c.criterionCode,score:'',comment:'',evidenceFileIds:[]})));setDirty(false);}
        setTemplateEditor(null);
      }}/>}
  </section>;
}

function EvaluationUploads({ value, score, changed, denied, command, blocked }: {
  value: Evaluation; score: ScoreDraft; changed: (ids: string[]) => void; denied: () => void;
  command: ReturnType<typeof useWorkflowCommand>; blocked: boolean;
}) {
  const [file,setFile]=useState<File|null>(null), [reset,setReset]=useState(0);
  const valid=!!file && file.size>0 && file.size<=10*1024*1024 && ['application/pdf','image/png','image/jpeg'].includes(file.type);
  function upload() {
    if (!file || !valid || blocked || score.evidenceFileIds.length >= 20) return;
    command.upload<ReportFile>(value.evaluationId,file,result=>{
      if(result.resource.resourceId!==value.evaluationId || result.resource.resourceType!=='EVALUATION' || result.purpose!=='EVIDENCE'){denied();return;}
      changed([...new Set([...score.evidenceFileIds,result.fileId])]);setFile(null);setReset(n=>n+1);
    },{resourceType:'EVALUATION',purpose:'EVIDENCE'});
  }
  return <div className="stack t3-rubric-upload">
    <FileDropzone key={reset} label="Tệp minh chứng đánh giá" aria-label="Tệp minh chứng đánh giá"
      hint="PDF, PNG, JPEG · Tối đa 10 MiB" maxBytes={10*1024*1024} accept=".pdf,.png,.jpg,.jpeg" file={file}
      disabled={blocked || score.evidenceFileIds.length >= 20} state={command.busy ? 'processing' : 'selected'}
      onChange={e=>setFile(e.target.files?.[0] || null)}/>
    <small>Tối đa 20 tệp mỗi tiêu chí. Lưu đánh giá sau khi tải lên.</small>
    <button type="button" className="secondary" disabled={blocked || !valid || score.evidenceFileIds.length>=20} onClick={upload}>Tải tệp đánh giá</button>
  </div>;
}
