import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../../api';
import { newIdempotencyKey } from '../../student/api';
import type { Cohort, WorkspaceAssignment } from '../types';
import { CohortManagement } from './CohortManagement';
import { HrPreparation } from './HrPreparation';

type GroupingPlan = {
  planId: string; cohortVersion: number; expiresAt: string;
  groups: { ordinal: number; caseIds: string[]; defaultName?: string }[];
};

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    const hint = error.status === 409 ? ' Dữ liệu đã thay đổi; hãy tải lại đợt thực tập.' : '';
    return `${error.message}${hint}${error.requestId ? ` (mã hỗ trợ ${error.requestId})` : ''}`;
  }
  return 'Không kết nối được máy chủ. Vui lòng thử lại.';
}

// Keep the exact payload and key for a retry after a lost response.
function usePendingRequest() {
  const pending = useRef<{ body: string; key: string } | null>(null);
  return {
    request(body: object) {
      const encoded = JSON.stringify(body);
      if (pending.current?.body !== encoded) pending.current = { body: encoded, key: newIdempotencyKey() };
      return pending.current;
    },
    clear() { pending.current = null; }
  };
}

export function HrCreateCohort({ assignment, created, close, scopeSummary }: {
  assignment: WorkspaceAssignment; close?: () => void; scopeSummary?: string; created: (value: Cohort) => void;
}) {
  const [code, setCode] = useState(''), [name, setName] = useState('');
  const [busy, setBusy] = useState(false), [feedback, setFeedback] = useState('');
  const pending = usePendingRequest();
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setFeedback('');
    const request = pending.request({ termId: assignment.scope.termId, code: code.trim(), name: name.trim() });
    try {
      const cohort = await api<Cohort>('/t3/cohorts', {
        method: 'POST', body: request.body,
        headers: { 'X-Context-Assignment-Id': assignment.id, 'Idempotency-Key': request.key }
      });
      pending.clear(); setCode(''); setName(''); setFeedback('Đã tạo đợt thực tập.');
      created(cohort);
    } catch (error) { setFeedback(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <form className="panel stack t3-create-cohort" onSubmit={event => void submit(event)}>
    <div className="t3-card-heading">
      <div><h3>Tạo đợt thực tập</h3>{scopeSummary ? <p className="t3-create-scope-pill">{scopeSummary}</p> : <p className="muted">Trường và kỳ lấy từ phân công HR đang chọn.</p>}</div>
      {close && <button type="button" className="secondary" disabled={busy} onClick={close}>Đóng</button>}
    </div>
    <div className="t3-create-cohort-grid">
      <label>Mã đợt<input required maxLength={64} placeholder="VD: DOT-2026-CNTT" value={code} onChange={event => setCode(event.target.value)} /></label>
      <label>Tên đợt<input required maxLength={200} placeholder="VD: Đợt thực tập học kỳ 1 – Khối Kỹ thuật" value={name} onChange={event => setName(event.target.value)} /></label>
    </div>
    <div className="t3-create-cohort-actions">
      <button disabled={busy || !code.trim() || !name.trim()}>Tạo đợt</button>
    </div>
    {feedback && <p role="status">{feedback}</p>}
  </form>;
}

export function HrCohortManagement({ assignment, cohort, changed, versionChanged, denied=changed, section = 'all',lockChanged,onIntake,onOpenSentInvitations }: {
  assignment: WorkspaceAssignment; cohort: Cohort; changed: () => void;
  versionChanged: (version: number) => void; denied?:()=>void; section?: 'all' | 'cohorts' | 'groups';
  lockChanged?:(value:boolean)=>void;onIntake?:()=>void;onOpenSentInvitations?:()=>void;
}) {
  const [ids, setIds] = useState(''), [size, setSize] = useState(10);
  const [version, setVersion] = useState(cohort.version), [plan, setPlan] = useState<GroupingPlan | null>(null);
  const [groupNames, setGroupNames] = useState<Record<number, string>>({});
  const [result, setResult] = useState<BatchResult | null>(null);
  const [busy, setBusy] = useState(false), [feedback, setFeedback] = useState('');
  const pending = usePendingRequest();
  const path = `/t3/cohorts/${encodeURIComponent(cohort.cohortId)}`;
  const [preparationLocked,setPreparationLocked]=useState(false);
  const preparationLockChanged=useCallback((value:boolean)=>{setPreparationLocked(value);lockChanged?.(value);},[lockChanged]);

  useEffect(() => {
    setVersion(cohort.version);
    setPlan(null);
  }, [cohort.version]);

  async function send<T>(endpoint: string, body: object): Promise<T | undefined> {
    setBusy(true); setFeedback('');
    const request = pending.request(body);
    try {
      const value = await api<T>(endpoint, {
        method: 'POST', body: request.body,
        headers: { 'X-Context-Assignment-Id': assignment.id, 'Idempotency-Key': request.key }
      });
      pending.clear();
      return value;
    } catch (error) { if(error instanceof ApiError && [401,403,404].includes(error.status) && error.errorCode!=='CSRF_INVALID')denied();setFeedback(errorMessage(error)); return undefined; }
    finally { setBusy(false); }
  }
  async function intake(event: FormEvent) {
    event.preventDefault();
    const values = ids.split(/[\s,;]+/).map(id => id.trim()).filter(Boolean);
    if (!values.length || values.length > 1000 || values.some(id => !uuid.test(id)) || new Set(values).size !== values.length) {
      setFeedback('Nhập 1–1000 mã hồ sơ tiếp nhận dạng UUID, không trùng nhau.'); return;
    }
    const value = await send<BatchResult>(path + '/members:batch', {
      expectedVersion: version, placementIds: values, previewId: null, fileHash: null
    });
    if (value) { setVersion(value.version); versionChanged(value.version); setResult(value); setPlan(null); setIds(''); }
  }
  async function preview() {
    if (!Number.isInteger(size) || size < 1 || size > 1000) {
      setFeedback('Sĩ số nhóm phải là số nguyên từ 1 đến 1000.'); return;
    }
    const value = await send<GroupingPlan>(path + '/groups:auto', {
      mode: 'PREVIEW', groupSize: size, expectedCohortVersion: version
    });
    if (value) { setGroupNames({}); setPlan(value); }
  }
  async function confirm() {
    if (!plan) return;
    const names = plan.groups.map(({ ordinal }) => ({ ordinal, name: groupNames[ordinal]?.trim() || '' }))
      .filter(item => item.name);
    const value = await send<unknown[]>(path + '/groups:auto', {
      mode: 'CONFIRM', planId: plan.planId, expectedCohortVersion: plan.cohortVersion,
      ...(names.length > 0 ? { groupNames: names } : {}),
    });
    if (value) { setPlan(null); changed(); }
  }
  return <div className="stack t3-cohort-actions">
    <HrPreparation key={assignment.id+':'+cohort.cohortId} assignment={assignment} cohort={cohort} changed={changed} denied={denied} lockChanged={preparationLockChanged} onIntake={onIntake} onOpenSentInvitations={onOpenSentInvitations}/>
    <fieldset disabled={preparationLocked} style={{border:0,padding:0,margin:0}}>
    {(section === 'all' || section === 'cohorts') && <form className="panel stack" onSubmit={event => void intake(event)}>
      <h3>Nhận hồ sơ tiếp nhận vào {cohort.name}</h3>
      <p className="muted">Dán mã hồ sơ tiếp nhận đã được duyệt, mỗi dòng một mã. Hệ thống chỉ đối chiếu hồ sơ hợp lệ trong kỳ, không tạo mới.</p>
      <label>Mã hồ sơ tiếp nhận<textarea value={ids} onChange={event => setIds(event.target.value)} rows={4} placeholder="Mỗi dòng một mã hồ sơ tiếp nhận" /></label>
      <button disabled={busy || !ids.trim()}>Đối chiếu và nhận hồ sơ</button>
      {result && <ul aria-label="Kết quả nhận hồ sơ">{result.items.map(item => <li key={item.placementId}>
        {item.placementId}: {item.outcome === 'ADDED' ? 'Đã nhận' :
          item.outcome === 'ALREADY_PRESENT' ? 'Đã có trong đợt' : 'Không hợp lệ'}
        {item.reasonCode && !['NONE', 'ALREADY_PRESENT'].includes(item.reasonCode) ? ` (${item.reasonCode})` : ''}
      </li>)}</ul>}
    </form>}
    {(section === 'all' || section === 'groups') && <section className="panel t3-grouping-toolbar">
      <h3>Chia nhóm tự động</h3>
      <label>Số sinh viên mỗi nhóm<input id="hr-group-size" type="number" min="1" max="1000" step="1" value={size} disabled={busy}
        onChange={event => { setSize(Number(event.target.value)); setPlan(null); }} /></label>
      <button type="button" disabled={busy} onClick={() => void preview()}>Xem trước nhóm</button>
      {plan && <div className="t3-group-name-preview">
        <p>{plan.groups.length} nhóm dự kiến. Để trống nếu dùng tên mặc định.</p>
        <div className="t3-group-name-options">
          {plan.groups.map(group => {
            const defaultName = group.defaultName || 'Nhóm ' + group.ordinal;
            return <div className="t3-group-name-option" key={group.ordinal}>
              <div><strong>{defaultName}</strong><small>{group.caseIds.length} sinh viên</small></div>
              <label>Tên riêng của {defaultName}<input value={groupNames[group.ordinal] || ''} placeholder={defaultName}
                maxLength={100} disabled={busy}
                onChange={event => setGroupNames(previous => ({ ...previous, [group.ordinal]: event.target.value }))} /></label>
            </div>;
          })}
        </div>
        <small>Hết hạn lúc {new Date(plan.expiresAt).toLocaleString('vi-VN')}.</small>
        <button type="button" disabled={busy} onClick={() => void confirm()}>Xác nhận chia nhóm</button>
      </div>}
    </section>}
    {feedback && <p role="status">{feedback}</p>}
    </fieldset>
  </div>;
}

type BatchResult = {
  version: number;
  items: { placementId: string; caseId: string | null; outcome: string; reasonCode: string | null }[];
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
