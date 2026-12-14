import '../../workspace-ui/enterprise-workspace.css';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../components';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { recordRow } from '../../cooperation/ui/recordRow';
import { gradeAccessLost, type Evaluation, type VisibilityPolicy } from '../evaluation';
import { newAttempt, workflowError, workflowPages, workflowRead } from '../workflow-api';
import { BulkReview, type BulkJob } from './BulkReview';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { textWithin, validVersion, uuidPattern } from '../workflow';
import { formatEntityShort } from '../displayLabels';
import { EvaluationView } from './EvaluationView';
import './school-grades.css';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';

const stateNames = { DRAFT: 'Bản nháp', SUBMITTED: 'Chờ công bố', PUBLISHED: 'Đã công bố' };
const evaluationSubject = (value: Evaluation) => value.studentName?.trim() || 'Hồ sơ ' + formatEntityShort(value.caseId);

function HrVisibilityConditions({ policy }: { policy: VisibilityPolicy }) {
  const inherited = policy.scope === 'CASE' && policy.version === 0;
  const hrStatus = inherited ? 'Kế thừa toàn kỳ' : policy.enabled ? 'Đang bật' : 'Đang tắt';
  return <section className="ev-gates" aria-label="Ba điều kiện hiển thị điểm">
    <div className="ev-gates__head">
      <h4>3 điều kiện hiển thị điểm cho sinh viên</h4>
      <span className="ev-gates__note">{!inherited && !policy.enabled
        ? 'Chính sách HR đang tắt quyền xem điểm trong phạm vi này.'
        : 'Kết quả chỉ hiển thị khi cả 3 điều kiện đều đạt.'}</span>
    </div>
    <div className="ev-gate-grid">
      <div className="ev-gate-card" data-tone="sky">
        <div className="ev-gate-top">
          <span className="ev-gate-num">01</span>
          <span className="ev-gate-pill">Theo từng hồ sơ</span>
        </div>
        <strong>Đánh giá đã công bố</strong>
        <p>Nhà trường công bố đánh giá của từng hồ sơ.</p>
      </div>
      <div className="ev-gate-card" data-tone="indigo">
        <div className="ev-gate-top">
          <span className="ev-gate-num">02</span>
          <span className="ev-gate-pill">Do nhà trường quản lý</span>
        </div>
        <strong>Chính sách nhà trường</strong>
        <p>Nhà trường cho phép xem điểm trong kỳ thực tập.</p>
      </div>
      <div className="ev-gate-card" data-tone={inherited ? 'slate' : policy.enabled ? 'teal' : 'amber'}>
        <div className="ev-gate-top">
          <span className="ev-gate-num">03</span>
          <span className="ev-gate-pill" data-active={(!inherited && policy.enabled) ? 'true' : 'false'}>{hrStatus}</span>
        </div>
        <strong>Quyền hiển thị của HR</strong>
        <p>{policy.scope === 'CASE' ? 'Áp dụng cho hồ sơ đã chọn.' : 'Áp dụng cho các hồ sơ trong kỳ chưa có chính sách riêng.'}</p>
      </div>
    </div>
  </section>;
}

/** Mounted by scope: drafts survive refresh, but never another school/term/assignment. */
export function VisibilityEditor(props: {
  path: string; contextId?: string; validate: (p: VisibilityPolicy) => boolean; denied: () => void; title: string;
}) {
  return <ScopedVisibilityEditor key={props.path + ':' + (props.contextId || '')} {...props} />;
}
function ScopedVisibilityEditor({ path, contextId, validate, denied, title }: Parameters<typeof VisibilityEditor>[0]) {
  const [policy, setPolicy] = useState<VisibilityPolicy | null>(null), [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(''), [refresh, setRefresh] = useState(0), [saved, setSaved] = useState(false);
  const dirty = useRef(false);
  const command = useWorkflowCommand(contextId, denied, gradeAccessLost);
  useEffect(() => {
    const c = new AbortController(); setPolicy(null); setError('');
    void workflowRead<VisibilityPolicy>(path, contextId, c.signal).then(p => {
      if (c.signal.aborted) return;
      if (!validate(p) || typeof p.enabled !== 'boolean' || !Number.isSafeInteger(p.version) || p.version < 0) { denied(); return; }
      setPolicy(p); if (!dirty.current) setEnabled(p.enabled);
    }).catch(e => { if (!c.signal.aborted) { if (gradeAccessLost(e)) denied(); else setError(workflowError(e)); } });
    return () => c.abort();
  }, [path, contextId, refresh]);
  return <section className={'panel stack t3-school-grades' + (contextId ? ' ev-policy-card' : ' school-visibility-panel')} aria-label={title}>
    <div className="t3-card-heading ev-policy-head"><div><h3>{title}</h3>
      <p>Kết quả đã công bố chỉ hiển thị khi cả nhà trường và doanh nghiệp cho phép.</p></div>
      <button type="button" className="secondary ev-reload-btn" disabled={command.busy || command.pending} onClick={() => { command.setMessage(''); setRefresh(n => n + 1); }}><Icon name="refresh" size={14} />Tải lại chính sách</button>
    </div>
    {error && <p role="alert">{error}</p>}{!policy && !error && <p role="status">Đang xác nhận quyền và chính sách…</p>}
    {saved && <p role="status" className="ev-saved-note">Đã lưu quyền xem điểm.</p>}
    {contextId && policy && <HrVisibilityConditions policy={policy} />}
    {policy && <form className={contextId ? 'ev-toggle-form' : undefined} onSubmit={e => {
      e.preventDefault(); command.run<VisibilityPolicy>(path, { expectedVersion: policy.version, enabled }, p => {
        if (!validate(p) || typeof p.enabled !== 'boolean' || !validVersion(p.version)) { denied(); return; }
        dirty.current = false; setSaved(true); setRefresh(n => n + 1);
      }, 'PUT');
    }}><fieldset className={contextId ? 'ev-toggle-fieldset' : 'school-visibility-controls'} disabled={command.busy || command.pending} aria-label="Quyền hiển thị kết quả">
      <div className="ev-toggle-left">
        <label className="ev-toggle-label">
          <input type="checkbox" checked={enabled} onChange={e => { dirty.current = true; setSaved(false); setEnabled(e.target.checked); }} />
          <span>Cho phép sinh viên xem điểm</span>
        </label>
        <p className="ev-toggle-sub">
          {policy.scope !== 'CASE' || policy.version > 0
            ? `Trạng thái đã lưu: ${policy.enabled ? 'Đang bật' : 'Đang tắt'}`
            : 'Hồ sơ đang dùng chính sách doanh nghiệp và kỳ. Lưu “Tắt” sẽ tạo ngoại lệ riêng.'}
          {dirty.current ? ' · Có thay đổi chưa lưu.' : ''}
        </p>
      </div>
      <button className="ev-save-btn" disabled={policy.version > 0 && enabled === policy.enabled}>Lưu quyền xem điểm</button>
    </fieldset></form>}<CommandFeedback command={command} />
  </section>;
}

export function SchoolEvaluations(props: {
  schoolId: string; termId: string; denied: () => void; canPublish: boolean; canPolicy: boolean;
}) {
  return <SchoolGradeScope key={props.schoolId + ':' + props.termId} {...props} />;
}
function SchoolGradeScope({ schoolId, termId, denied, canPublish, canPolicy }: Parameters<typeof SchoolEvaluations>[0]) {
  const focusedCase=useNoticeFocus('result');
  const [rows, setRows] = useState<Evaluation[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0), [selected, setSelected] = useState(''), [state, setState] = useState('');
  const [caseInput, setCaseInput] = useState(''), [caseFilter, setCaseFilter] = useState('');
  const [notice, setNotice] = useState(''), [locked, setLocked] = useState(false);
  const [batchIds,setBatchIds]=useState<string[]>([]),[batchRef,setBatchRef]=useState(''),[batch,setBatch]=useState<BulkJob[]|null>(null),[search,setSearch]=useState('');
  const visibleRows=rows.filter(r=>(evaluationSubject(r)+' '+r.caseId).toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));
  useEffect(()=>{if(focusedCase){setCaseInput(focusedCase);setCaseFilter(focusedCase);}},[focusedCase]);
  useEffect(()=>{if(focusedCase){const item=rows.find(r=>r.caseId===focusedCase);if(item)setSelected(item.evaluationId);}},[focusedCase,rows]);
  const listPath = '/t3/school/evaluations?termId=' + termId;
  useEffect(() => {
    if (!canPublish) return;
    const c = new AbortController(); setRows([]); setBatchIds([]); setLoading(true); setError('');
    void workflowPages<Evaluation>(listPath + (state ? '&state=' + state : '') + (caseFilter ? '&caseId=' + caseFilter : ''), undefined, c.signal)
      .then(v => { if (!c.signal.aborted) setRows(v); })
      .catch(e => { if (!c.signal.aborted) { if (gradeAccessLost(e)) denied(); else setError(workflowError(e)); } })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [listPath, state, caseFilter, refresh, canPublish]);
  const value = rows.find(v => v.evaluationId === selected);
  const openEvaluation = (id: string) => { setSelected(id); setNotice(''); };
  return <div className="stack t3-school-grades">
    {canPolicy && <VisibilityEditor title="Chính sách nhà trường" path={'/t3/schools/' + schoolId + '/terms/' + termId + '/result-visibility'}
      validate={p => p.schoolOrgId === schoolId && p.termId === termId} denied={denied} />}
    {canPublish && <section className="panel stack school-grade-publish" aria-label="Danh sách đánh giá nhà trường">
      <header className="school-grade-list-heading"><h2>Công bố đánh giá</h2>
        {!loading && !error && <span>{rows.length.toLocaleString('vi-VN')} đánh giá</span>}</header>
      <div className="t3-grade-toolbar">
        <label>Tìm sinh viên hoặc mã hồ sơ<input value={search} disabled={locked} onChange={e=>{setSearch(e.target.value);setBatchIds([]);}}/></label>
        <label>Lọc trạng thái đánh giá<select disabled={locked} value={state} onChange={e => { setState(e.target.value); setSelected(''); }}>
          <option value="">Tất cả</option>{Object.entries(stateNames).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
        <form onSubmit={e => { e.preventDefault(); setCaseFilter(caseInput.trim().toLowerCase()); setSelected(''); }}>
          <label>Lọc theo mã hồ sơ<input value={caseInput} disabled={locked} placeholder="Nhập mã hồ sơ được cấp" onChange={e => setCaseInput(e.target.value)} /></label>
          <button className="secondary" disabled={locked || !!caseInput.trim() && !uuidPattern.test(caseInput.trim())}>Áp dụng bộ lọc</button>
        </form>
        <button type="button" className="secondary" disabled={locked || loading} onClick={() => setRefresh(n => n + 1)}>Tải danh sách đánh giá</button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {!loading&&!error&&!!visibleRows.length&&<div className="case-directory-selection"><strong>Đã chọn {batchIds.length} đánh giá chờ công bố</strong>
        <button type="button" className="secondary" disabled={locked} onClick={()=>setBatchIds(visibleRows.filter(r=>r.state==='SUBMITTED').map(r=>r.evaluationId))}>Chọn tất cả đánh giá chờ công bố ({visibleRows.filter(r=>r.state==='SUBMITTED').length})</button>
        <button type="button" className="secondary" disabled={locked} onClick={()=>setBatchIds([])}>Bỏ chọn</button></div>}
      {!!batchIds.length&&<div className="case-directory-actions"><label>Căn cứ công bố các đánh giá đã chọn<input value={batchRef} maxLength={120} onChange={e=>setBatchRef(e.target.value)}/></label>
        <p>Kiểm tra điểm và nhận xét từng sinh viên trước khi xác nhận. Mỗi bản được công bố với phiên bản hiện hành; hồ sơ thay đổi sẽ báo lỗi riêng.</p>
        <button type="button" disabled={locked||!textWithin(batchRef,1,120)} onClick={()=>setBatch(rows.filter(r=>batchIds.includes(r.evaluationId)).map(r=>({id:r.evaluationId,label:evaluationSubject(r)+' · '+r.total100.toFixed(2)+'/100',
          prepare:async()=>({note:'Chờ công bố · '+r.total100.toFixed(2)+'/100 · bản '+r.version,attempt:newAttempt('/t3/evaluations/'+r.evaluationId+'/publish','POST',{expectedVersion:r.version,decisionRef:batchRef.trim()})}),
          validate:v=>!!v&&typeof v==='object'&&'evaluationId'in v&&v.evaluationId===r.evaluationId&&'caseId'in v&&v.caseId===r.caseId})))}>Xem trước công bố {batchIds.length} đánh giá</button></div>}
      {loading && <p role="status">Đang tải danh sách…</p>}{error && <p role="alert">{error}</p>}
      {!loading && !error && <>
        {rows.length === 0 && <p className="school-grade-empty">Chưa có đánh giá trong phạm vi này.</p>}
        {!!rows.length && <div className="school-grade-table" role="region" aria-label="Danh sách kết quả" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Chọn</th><th scope="col">Sinh viên</th><th scope="col">Trạng thái</th><th scope="col" aria-label="Điểm trên 100">Điểm <span className="school-grade-scale">/ 100</span></th><th scope="col" aria-label="Chi tiết" /></tr></thead>
            <tbody>{visibleRows.map(item => <tr key={item.evaluationId} {...recordRow(() => openEvaluation(item.evaluationId), locked)} tabIndex={-1}>
              <td onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><input type="checkbox" aria-label={'Chọn đánh giá '+evaluationSubject(item)} disabled={locked||item.state!=='SUBMITTED'} checked={batchIds.includes(item.evaluationId)} onChange={e=>setBatchIds(old=>e.target.checked?[...old,item.evaluationId]:old.filter(id=>id!==item.evaluationId))}/></td>
              <th scope="row">{evaluationSubject(item)}</th>
              <td><span className={'school-grade-state state-' + item.state}>{stateNames[item.state]}</span></td>
              <td>{item.total100.toFixed(2)}</td>
              <td><button type="button" className="school-grade-open" aria-haspopup="dialog" disabled={locked}
                aria-label={evaluationSubject(item) + ' · ' + stateNames[item.state]}
                title="Xem chi tiết đánh giá" onClick={() => openEvaluation(item.evaluationId)}>
                <Icon name="chevron-right" size={18} />
              </button></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </>}
      {selected && <SchoolDecision key={selected} evaluationId={selected} value={value} loading={loading} error={error}
        denied={denied} locked={setLocked} close={() => setSelected('')} reload={() => setRefresh(n => n + 1)} done={message => {
          setNotice(message); setSelected(''); setRefresh(n => n + 1);
        }} />}
      {batch&&<BulkReview title="Công bố nhiều đánh giá" jobs={batch} denied={denied} close={()=>{setBatch(null);setBatchIds([]);setRefresh(n=>n+1);}}/>}
    </section>}
  </div>;
}

function SchoolDecision({ evaluationId, value, loading, error, denied, locked, close, reload, done }: {
  evaluationId: string; value?: Evaluation; loading: boolean; error: string; denied: () => void;
  locked: (v: boolean) => void; close: () => void; reload: () => void; done: (message: string) => void;
}) {
  const [decision, setDecision] = useState(''), [reason, setReason] = useState('');
  const command = useWorkflowCommand(undefined, denied, gradeAccessLost);
  useEffect(() => { locked(command.busy || command.pending); return () => locked(false); }, [command.busy, command.pending, locked]);
  const blocked = loading || !!error || !value || !validVersion(value.version) || command.busy || command.pending;
  const execute = (revision: boolean) => {
    if (blocked || !value) return;
    command.run<Evaluation>('/t3/evaluations/' + evaluationId + (revision ? '/revisions' : '/publish'),
      { expectedVersion: value.version, decisionRef: decision.trim(), ...(revision ? { reasonCode: reason } : {}) }, result => {
        if (result.evaluationId !== evaluationId || result.caseId !== value.caseId) { denied(); return; }
        done(revision ? 'Đã tạo bản chỉnh sửa. Mentor cần nộp lại trước khi công bố.' : 'Đã công bố điểm. Sinh viên xem được khi cả nhà trường và doanh nghiệp cho phép.');
      });
  };
  return <WorkflowDetailDialog label="Chi tiết đánh giá" className="school-grade-dialog" blocked={command.busy || command.pending} onClose={close} compact>
    <header className="candidate-dialog-header"><div><h2>Chi tiết đánh giá</h2>
      {value && <p className="school-grade-subject">{evaluationSubject(value)}</p>}</div>
      <div className="school-grade-dialog-actions">
        <button type="button" className="secondary" aria-label="Tải lại đánh giá đang chọn" title="Tải lại đánh giá"
          disabled={command.busy || command.pending || loading} onClick={() => { command.setMessage(''); reload(); }}><Icon name="refresh" size={17} /></button>
        <button type="button" className="secondary" disabled={command.busy || command.pending} onClick={close}><Icon name="close" size={16} />Đóng</button>
      </div>
    </header>
    <section className="stack school-grade-dialog-content" aria-label="Quyết định công bố">
    {loading && <p role="status">Đang tải đánh giá…</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && !value && <p>Đánh giá không còn trong bộ lọc hiện tại. Hãy kiểm tra lại danh sách.</p>}
    {value && !loading && !error && <>
      <EvaluationView value={value} denied={denied} compactSchool />
      {value.state === 'DRAFT' && <p className="school-grade-draft-note">Đang chờ Mentor hoàn thiện và nộp đánh giá.</p>}
    </>}
    {(!value || ['SUBMITTED', 'PUBLISHED'].includes(value.state)) && <fieldset className="school-grade-decision" disabled={blocked}>
      <legend>Xử lý đánh giá</legend>
      <div className="school-grade-decision-row"><label>Căn cứ quyết định
        <input value={decision} placeholder="Số hoặc mã quyết định" onChange={e => setDecision(e.target.value)} />
      </label>
      {value?.state === 'SUBMITTED' && <button type="button" disabled={!textWithin(decision, 1, 120)} onClick={() => execute(false)}>Công bố điểm</button>}
      {decision.trim().length > 120 && <small role="alert">Căn cứ quyết định tối đa 120 ký tự.</small>}
      </div><div className="school-grade-decision-row"><label>Mã lý do chỉnh sửa
        <input value={reason} placeholder="Ví dụ: CORRECTION" onChange={e => setReason(e.target.value.toUpperCase())} aria-describedby="t3-reason-help" />
      </label>
      <button type="button" className="secondary" disabled={!textWithin(decision, 1, 120) || !/^[A-Z0-9_]{3,64}$/.test(reason)} onClick={() => execute(true)}>Tạo bản chỉnh sửa</button>
      <small id="t3-reason-help">Từ 3 đến 64 ký tự, gồm chữ hoa, số hoặc dấu gạch dưới.</small>
      {value?.state === 'PUBLISHED' && <p>Điểm đã công bố được giữ đến khi trường công bố bản mới.</p>}</div>
    </fieldset>}<CommandFeedback command={command} />
    </section>
  </WorkflowDetailDialog>;
}
