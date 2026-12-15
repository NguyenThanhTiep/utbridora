import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon, Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import { DateInput } from '../../../ui/DateInput';
import { formatDateDMY, formatDateTimeDMY } from '../../../ui/dateFormat';
import type { ContractPage } from '../../student/types';
import type { Demand } from '../types';
import type { SchoolProposal, SharedProfile } from './types';
import { scopedRead, workflowError } from './api';
import { useWorkflowCommand } from './useWorkflowCommand';
import { WorkspaceHandoff } from './WorkspaceHandoff';
import { useStudentIdentities } from './useStudentIdentities';
import { WorkflowDetailDialog } from '../ui/WorkflowDetailDialog';
import { recordRow } from '../ui/recordRow';
import { placementStateLabels } from './placementLabels';
import { useSharedProfile } from './useSharedProfile';
import { PlacementBatchActions } from './PlacementBatchActions';
import {canLeaveDemand} from '../navigation';

type Placement = { placementId: string; schoolOrgId: string; enterpriseOrgId: string; cooperationId: string; proposalItemId: string;
  state: string; version: number; effectiveAt: string; startDate: string; endDate: string };
type Summary = { demandId: string; cooperationId: string | null; target: number; placed: number; pending: number; remaining: number };
type Link = { state: 'WAITING_HANDOFF' | 'AVAILABLE'; route: string | null; caseId?: string | null };
const states = placementStateLabels;
const statusGuides: Record<string, { school: string; enterprise: string }> = {
  PENDING_APPROVAL: {
    school: 'Doanh nghiệp đã đồng ý tiếp nhận. Nhà trường kiểm tra thời hạn hiệu lực, chỉ tiêu còn lại rồi thực hiện phê duyệt tiếp nhận.',
    enterprise: 'Hồ sơ tiếp nhận đã được khởi tạo và đang chờ Nhà trường phê duyệt chính thức trước khi chuyển sang giai đoạn thực tập.',
  },
  APPROVED: {
    school: 'Có thể kích hoạt thực tập khi đến thời điểm có hiệu lực.',
    enterprise: 'Đã phê duyệt tiếp nhận. Kiểm tra bàn giao để chuẩn bị giao việc khi hồ sơ có hiệu lực.',
  },
  ACTIVE: {
    school: 'Sinh viên đang thực tập. Giao việc, nộp bài và đánh giá tại không gian thực tập.',
    enterprise: 'Sinh viên đang thực tập. Mở không gian thực tập để theo dõi công việc.',
  },
  COMPLETED: {
    school: 'Đợt thực tập đã hoàn tất và đóng hồ sơ theo quy định.',
    enterprise: 'Đợt thực tập đã hoàn thành. Có thể tra cứu lại hồ sơ thực tập đã lưu trữ trên Không gian thực tập.',
  },
  CANCELLED: {
    school: 'Hồ sơ tiếp nhận này đã bị hủy và giải phóng chỉ tiêu tương ứng.',
    enterprise: 'Hồ sơ tiếp nhận này đã dừng/hủy theo quyết định đã ghi nhận.',
  },
};
const lifecycleSteps = [
  { key: 'PENDING_APPROVAL', label: 'Tạo chờ duyệt' },
  { key: 'APPROVED', label: 'Trường phê duyệt' },
  { key: 'ACTIVE', label: 'Đang thực tập' },
  { key: 'COMPLETED', label: 'Hoàn tất / Đóng' },
];
function stepRank(state: string): number {
  if (state === 'PENDING_APPROVAL') return 0;
  if (state === 'APPROVED') return 1;
  if (state === 'ACTIVE') return 2;
  if (state === 'COMPLETED') return 3;
  return -1;
}

/** Consumer of DEV10's CP-T5UI1 routes. No local state transition substitutes for an unavailable API. */
export function PlacementWorkspace({ org, school, cooperationId, demand, candidates = [], locked = false, changed, pendingChanged, initialCandidateId }: {
  org: string; school: boolean; cooperationId: string; demand: Demand; candidates?: SchoolProposal[]; locked?: boolean;
  changed?: () => void; pendingChanged?: (pending: boolean) => void; initialCandidateId?: string;
}) {
  const [result, setResult] = useState<ContractPage<Placement> | null>(null), [summary, setSummary] = useState<Summary | null>(null);
  const [page, setPage] = useState(0), [filter, setFilter] = useState(''), [search, setSearch] = useState(''), [revision, setRevision] = useState(0), [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [selected, setSelected] = useState('');
  const { startDate: start, endDate: end } = demand.data.required.dateRange;
  const [effective, setEffective] = useState('');
  const datesHintId = useId();
  const [decision, setDecision] = useState<{ item: Placement; action: string } | null>(null), [reference, setReference] = useState(''), [reason, setReason] = useState('');
  const [links, setLinks] = useState<Record<string, Link>>({}), [now, setNow] = useState(Date.now());
  const [expandedPlacement, setExpandedPlacement] = useState<string | null>(null);
  const pendingRef = useRef(pendingChanged); pendingRef.current = pendingChanged;
  const side = school ? 'school' : 'enterprise';
  useEffect(()=>{
    if(!expandedPlacement)return;const item=result?.content.find(p=>p.placementId===expandedPlacement);
    if(!item||!['APPROVED','ACTIVE','COMPLETED'].includes(item.state))return;
    const c=new AbortController();void scopedRead<Link>(org,`/${side}/placements/${item.placementId}/internship-link`,c.signal).then(link=>{
      if(c.signal.aborted)return;if(link.state==='AVAILABLE'&&(!link.route||!/^\/workspace\/cases\/[0-9a-f-]{36}$/i.test(link.route)))throw new Error('Invalid internship route');
      setLinks(old=>({...old,[item.placementId]:link}));
    }).catch(e=>{if(!c.signal.aborted)setError(workflowError(e));});return()=>c.abort();
  },[expandedPlacement,org,side,revision]);
  const notifyProgress = () => window.setTimeout(() => window.dispatchEvent(new Event('placement-updated')), 0);
  const command = useWorkflowCommand<Placement>(org, value => {
    setDecision(null); setSelected(''); setNotice(`Đã ghi nhận: ${states[value.state] || value.state}.`);setRevision(n => n + 1);changed?.();notifyProgress();
  }, error => {
    // State/scope conflicts invalidate the selected version; schema errors keep the entered decision.
    if (error instanceof ApiError && [401, 403, 404, 409].includes(error.status)) {setDecision(null);setSelected('');}
    setError(workflowError(error));setRevision(n => n + 1);changed?.();notifyProgress();
  });
  const refreshRef = useRef(changed);refreshRef.current = changed;
  useEffect(() => { pendingRef.current?.(command.blocked);return () => pendingRef.current?.(false); }, [command.blocked]);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && !locked && !command.blocked && !decision) {
        setRevision(n => n + 1);refreshRef.current?.();
      }
    };
    window.addEventListener('focus', refresh);document.addEventListener('visibilitychange', refresh);
    return () => {window.removeEventListener('focus', refresh);document.removeEventListener('visibilitychange', refresh);};
  }, [locked, command.blocked, decision]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const c = new AbortController();setLoading(true);setResult(null);setSummary(null);setLinks({});setError('');
    const query = new URLSearchParams({ cooperationId, demandId: demand.demandId, termId: demand.data.termId, schoolOrgId: demand.data.schoolOrgId,
      page: String(page), size: '25', ...(filter ? { state: filter } : {}), ...(search ? { q: search } : {}) });
    void Promise.all([
      scopedRead<ContractPage<Placement>>(org, `/${side}/placements?${query}`, c.signal),
      scopedRead<Summary>(org, `/${side}/placements/summary?demandId=${encodeURIComponent(demand.demandId)}`, c.signal),
    ]).then(([list, totals]) => {
      if (c.signal.aborted) return;
      if (list.content.some(p => p.cooperationId !== cooperationId || (school ? p.schoolOrgId : p.enterpriseOrgId) !== org)
          || totals.demandId !== demand.demandId || totals.cooperationId !== null && totals.cooperationId !== cooperationId) throw new Error('Scope mismatch');
      if (page > 0 && page >= list.totalPages) {setPage(Math.max(0, list.totalPages - 1));return;}
      setResult(list);setSummary(totals);
    }).catch(error => { if (!c.signal.aborted) setError(error instanceof ApiError && [403, 404, 503].includes(error.status)
      ? 'Chưa truy cập được chức năng tiếp nhận thực tập. Kiểm tra quyền hoặc chờ chức năng sẵn sàng rồi tải lại.' : workflowError(error)); })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [org, school, side, cooperationId, demand.demandId, demand.data.termId, demand.data.schoolOrgId, page, filter, search, revision]);
  const ready = candidates.filter(item => item.state === 'ENTERPRISE_ACCEPTED' && !item.placementId && item.shareIsActive && item.eligibilityVersion > 0);
  const candidateStudentByProposal = useMemo(
    () => Object.fromEntries(candidates.map(item => [item.proposalItemId, item.studentUserId])),
    [candidates],
  );
  const studentIds = useMemo(
    () => (school ? candidates.map(item => item.studentUserId) : []),
    [school, candidates],
  );
  const identities = useStudentIdentities(studentIds, school ? demand.data.termId : undefined);
  const enterpriseProposalKey = !school ? (result?.content || []).map(item => item.proposalItemId).filter(Boolean).join(',') : '';
  const [enterpriseIdentities, setEnterpriseIdentities] = useState<Record<string, { displayName?: string; studentCode?: string; checked: boolean }>>({});
  useEffect(() => {
    if (school || !enterpriseProposalKey) { setEnterpriseIdentities({}); return; }
    const ids = [...new Set(enterpriseProposalKey.split(',').filter(Boolean))];
    const c = new AbortController();
    void Promise.allSettled(ids.map(async proposalId => {
      const shared = await scopedRead<SharedProfile>(org, `/enterprise/proposals/${proposalId}/profile`, c.signal);
      const valid = Number.isFinite(Date.parse(shared.validUntil)) && Date.parse(shared.validUntil) > Date.now();
      return [proposalId, {
        displayName: valid && shared.allowedFields.includes('displayName') ? shared.data.displayName?.trim() || undefined : undefined,
        studentCode: valid && shared.allowedFields.includes('studentCode') ? shared.data.studentCode?.trim() || undefined : undefined,
        checked: true,
      }] as const;
    })).then(results => {
      if (c.signal.aborted) return;
      const next: Record<string, { displayName?: string; studentCode?: string; checked: boolean }> = {};
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') next[res.value[0]] = res.value[1];
        else next[ids[idx]] = { checked: true };
      });
      setEnterpriseIdentities(next);
    });
    return () => c.abort();
  }, [org, school, enterpriseProposalKey, revision]);
  useEffect(() => {
    if (initialCandidateId && candidates.some(item => item.proposalItemId === initialCandidateId && item.state === 'ENTERPRISE_ACCEPTED'
      && !item.placementId && item.shareIsActive && item.eligibilityVersion > 0)) setSelected(initialCandidateId);
  }, [initialCandidateId, candidates]);
  const blocked = locked || command.blocked || loading;
  const visibleItems = (result?.content || []).map((item, n) => ({ item, seq: page * 25 + n + 1 }));
  const schoolDetailId = expandedPlacement === '__none__' ? null
    : visibleItems.find(({ item }) => item.placementId === expandedPlacement)?.item.placementId;
  const modalItem = visibleItems.find(({ item }) => item.placementId === expandedPlacement);
  const { profile } = useSharedProfile(org, school ? null : modalItem?.item ?? null);
  const renderPlacementCard = (item: Placement, seq: number, inModal: boolean) => {
    const rank = stepRank(item.state);
    const guide = statusGuides[item.state]?.[school ? 'school' : 'enterprise'];
    const handoff = links[item.placementId];
    const studentId = candidateStudentByProposal[item.proposalItemId];
    const enterpriseIdent = !school ? enterpriseIdentities[item.proposalItemId] : undefined;
    const identity = school ? studentId ? identities[studentId] : null : profile ? {
      displayName: profile.allowedFields.includes('displayName') ? profile.data.displayName?.trim() : undefined,
      studentCode: profile.allowedFields.includes('studentCode') ? profile.data.studentCode?.trim() : undefined,
    } : enterpriseIdent ? {
      displayName: enterpriseIdent.displayName,
      studentCode: enterpriseIdent.studentCode,
    } : null;
    const titleId = `placement-detail-title-${item.placementId}`;
    return <article key={item.placementId} className={`placement-item-card state-${item.state.toLowerCase()}`}>
      <div className="placement-card-header">
        <div className="placement-title-group">
          {school && <span className="placement-seq-badge">#{seq}</span>}
          <h5 id={inModal ? titleId : undefined}>{school
            ? `Tiếp nhận ${seq} · ${states[item.state] || item.state}`
            : identity?.displayName ? `${identity.displayName} · Hồ sơ tiếp nhận #${seq}` : `Hồ sơ tiếp nhận #${seq}`}</h5>
        </div>
        <div className="placement-header-actions">
          <span className={`status-pill pill-${item.state.toLowerCase()}`}>
            <span className="pill-dot" />
            {states[item.state] || item.state}
          </span>
          {inModal && <button type="button" className="secondary placement-modal-close" aria-label="Đóng chi tiết tiếp nhận"
            disabled={blocked} onClick={() => { if (!blocked) setExpandedPlacement(null); }}>Đóng</button>}
        </div>
      </div>
      {school && item.state !== 'CANCELLED' && <ol className="placement-stepper" aria-label="Tiến trình vòng đời tiếp nhận">
        {lifecycleSteps.map((step, idx) => <li key={step.key} className={`placement-step ${idx < rank ? 'step-done' : idx === rank ? 'step-current' : 'step-upcoming'}`}>
          <span className="step-indicator">{idx < rank ? '✓' : idx + 1}</span>
          <span className="step-label">{step.label}</span>
        </li>)}
      </ol>}
      {school && guide && <div className={`placement-status-banner tone-${item.state.toLowerCase()}`} role="note">
        <p>{guide}</p>
      </div>}
      <div className="placement-meta-grid">
        <div className="placement-meta-item">
          <span className="placement-meta-label">Khoảng thời gian thực tập</span>
          <span className="placement-meta-value"><strong>{formatDateDMY(item.startDate)}</strong> đến <strong>{formatDateDMY(item.endDate)}</strong></span>
        </div>
        {(school || item.state === 'APPROVED') && <div className="placement-meta-item">
          <span className="placement-meta-label">Thời điểm có hiệu lực</span>
          <span className="placement-meta-value">{new Date(item.effectiveAt).toLocaleString('vi-VN')}</span>
        </div>}
        <div className="placement-meta-item">
          <span className="placement-meta-label">{identity?.displayName || identity?.studentCode ? 'Sinh viên thực tập' : 'Vị trí tiếp nhận'}</span>
          <span className="placement-meta-value">
            {identity?.displayName
              ? `${identity.displayName}${identity.studentCode ? ` (${identity.studentCode})` : ''}`
              : identity?.studentCode
                ? `MSSV ${identity.studentCode}`
                : demand.data.title}
          </span>
        </div>
      </div>
      {(school && (['PENDING_APPROVAL', 'APPROVED', 'ACTIVE', 'COMPLETED'].includes(item.state))) && <div className="button-row placement-card-actions">
        {item.state === 'PENDING_APPROVAL' && <button className="btn-action-approve" disabled={blocked} onClick={() => {setDecision({item, action: 'approve'});setReference('');setReason('SCHOOL_APPROVED');}}>Phê duyệt tiếp nhận</button>}
        {item.state === 'APPROVED' && <button className="btn-action-activate" disabled={blocked || now < Date.parse(item.effectiveAt)} onClick={() => {setDecision({item, action: 'activate'});setReference('');setReason('START_REQUESTED');}}>Kích hoạt thực tập</button>}
        {['PENDING_APPROVAL', 'APPROVED', 'ACTIVE'].includes(item.state) && <button className="secondary btn-action-cancel" disabled={blocked} onClick={() => {setDecision({item, action: 'cancel'});setReference('');setReason('');}}>Hủy tiếp nhận</button>}
        {['APPROVED', 'ACTIVE', 'COMPLETED'].includes(item.state) && <button className="secondary" disabled={blocked}
          aria-label="Kiểm tra bàn giao sang không gian thực tập" onClick={() => checkHandoff(item)}>Kiểm tra bàn giao</button>}
      </div>}
      {!school && ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(item.state) && handoff?.state !== 'AVAILABLE' && <div className="placement-card-actions">
        <button type="button" className="secondary" disabled={blocked} aria-label="Kiểm tra bàn giao sang không gian thực tập" onClick={() => checkHandoff(item)}>Kiểm tra bàn giao</button>
      </div>}
      {school && item.state === 'APPROVED' && now < Date.parse(item.effectiveAt) && <p className="placement-time-warning">Chưa đến thời điểm kích hoạt. Hồ sơ chưa cho phép giao hoặc nộp nhiệm vụ thực tập.</p>}
      {handoff && <WorkspaceHandoff link={handoff} placementId={item.placementId} placementState={item.state} effectiveAt={item.effectiveAt} locked={blocked}
        schoolOrgId={school ? org : undefined} termId={demand.data.termId} />}
    </article>;
  };
  const placedPct = summary && summary.target > 0 ? Math.min(100, Math.round((summary.placed / summary.target) * 100)) : 0;
  const pendingPct = summary && summary.target > 0 ? Math.min(100 - placedPct, Math.round((summary.pending / summary.target) * 100)) : 0;
  const quotaStatus = summary && (summary.target > 0 && summary.placed >= summary.target
    ? { code: 'FULL', label: 'Đủ chỉ tiêu' } : summary.placed < summary.target
      ? summary.pending > 0 ? { code: 'WAITING', label: 'Đang chờ tiếp nhận' } : { code: 'SHORT', label: 'Còn thiếu chỉ tiêu' }
      : null);
  const checkHandoff = (item: Placement) => {
    const controller = new AbortController();
    void scopedRead<Link>(org, `/${side}/placements/${item.placementId}/internship-link`, controller.signal).then(link => {
      if (link.state === 'AVAILABLE' && (!link.route || !/^\/workspace\/cases\/[0-9a-f-]{36}$/i.test(link.route))) throw new Error('Invalid internship route');
      setLinks(old => ({ ...old, [item.placementId]: link }));
    }).catch(error => setError(workflowError(error)));
  };
  return <section className={'proposal-placement' + (school ? '' : ' enterprise-placement-workspace')} aria-label="Tiếp nhận thực tập">
    <div className="placement-header-bar">
      <div>
        <h4>{school ? 'Tiếp nhận thực tập' : 'Hồ sơ tiếp nhận'}</h4>
        {school && <ol className="proposal-flow-pills" aria-hidden="true">
          <li>1. Tạo hồ sơ chờ duyệt</li>
          <li>2. Nhà trường phê duyệt</li>
          <li>3. Kích hoạt thực tập</li>
          <li>4. Bàn giao không gian thực tập</li>
        </ol>}
      </div>
      <button className="secondary" disabled={blocked} onClick={() => setRevision(n => n + 1)}>Tải lại tiếp nhận thực tập</button>
    </div>
    {!modalItem && !decision && <Notice message={error || command.message} tone="error" />}<p role="status">{notice}</p>
    {loading && <p className="rc-loading-state" role="status">Đang tải tiếp nhận thực tập…</p>}
    {command.retryable && !modalItem && !decision && <div className="button-row"><button disabled={command.busy} onClick={() => void command.retry()}>Thử lại thao tác tiếp nhận đã gửi</button></div>}
    {summary && <>
      <dl className="proposal-capacity">
        <div className="kpi-pending"><dt>Chỉ tiêu tiếp nhận</dt><dd>{summary.target}</dd></div>
        <div className="kpi-approved"><dt>Đã chốt</dt><dd>{summary.placed}</dd></div>
        <div className="kpi-warning"><dt>{school ? 'Chờ tạo hồ sơ' : 'Chờ tiếp nhận'}</dt><dd>{summary.pending}</dd></div>
        <div className="kpi-open"><dt>Còn thiếu chỉ tiêu</dt><dd>{summary.remaining}</dd></div>
      </dl>
      {school && quotaStatus && <p className={'placement-quota-status quota-' + quotaStatus.code.toLowerCase()} role="status"
        aria-label="Tình trạng chỉ tiêu tiếp nhận" data-state={quotaStatus.code}>{quotaStatus.label}</p>}
      <div className="placement-quota-bar" aria-label="Tiến độ lấp đầy chỉ tiêu tiếp nhận">
        <div className="placement-quota-legend">
          <span>Tiến độ lấp đầy chỉ tiêu: <strong>{summary.placed}/{summary.target}</strong> đã chốt ({placedPct}%)</span>
          <span>Chờ tạo hồ sơ: <strong>{summary.pending}</strong> · Còn thiếu: <strong>{summary.remaining}</strong></span>
        </div>
        <div className="placement-quota-track">
          <div className="placement-quota-fill placed" style={{ width: `${placedPct}%` }} />
          <div className="placement-quota-fill pending" style={{ width: `${pendingPct}%` }} />
        </div>
      </div>
    </>}
    {result && <>
      <div className="placement-filter-bar">
        {school&&<a className="button secondary" href="/school/internship-cases" aria-disabled={blocked} onClick={e=>{if(blocked||!canLeaveDemand())e.preventDefault();}}>Danh sách hồ sơ thực tập</a>}
        <label>Trạng thái tiếp nhận<select disabled={blocked} value={filter} onChange={e => {setFilter(e.target.value);setPage(0);}}>
          <option value="">Tất cả trạng thái</option>{Object.entries(states).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
        </select></label>
        <form onSubmit={event => {event.preventDefault();if (!blocked) {setSearch(searchInput.trim());setPage(0);}}}>
          <label>Tìm kiếm tiếp nhận<input type="search" maxLength={150} disabled={blocked} placeholder={school ? 'Tìm theo tên sinh viên, MSSV, vị trí tuyển…' : 'Nhập tên vị trí hoặc mã hồ sơ'} value={searchInput} onChange={e => setSearchInput(e.target.value)} /></label>
          <button className="secondary" disabled={blocked}>Tìm tiếp nhận</button>
        </form>
        {(filter || search) && <button type="button" className="secondary" disabled={blocked} onClick={() => { setFilter(''); setSearch(''); setSearchInput(''); setPage(0); }}>Xóa bộ lọc</button>}
      </div>
      {!school && !result.content.length && <p>{search ? 'Không tìm thấy hồ sơ tiếp nhận khớp từ khóa trong phạm vi được phép.' : 'Chưa có hồ sơ tiếp nhận trong nhóm trạng thái này.'}</p>}
      {!school && !!result.content.length && <div className="proposal-table enterprise-placement-scroll" role="region" tabIndex={0} aria-label="Danh sách hồ sơ tiếp nhận"><table><thead><tr><th>Hồ sơ tiếp nhận</th><th>Trạng thái</th><th>Thời gian thực tập</th><th aria-label="Chi tiết" /></tr></thead>
        <tbody>{visibleItems.map(({ item, seq }) => {
          const ident = enterpriseIdentities[item.proposalItemId];
          return <tr key={item.placementId} className={expandedPlacement === item.placementId ? 'table-row-selected' : undefined}
            {...recordRow(() => setExpandedPlacement(item.placementId), blocked || !!decision)}>
            <th scope="row">
              {ident?.displayName ? (
                <div className="proposal-student-ident">
                  <strong>{ident.displayName}</strong>
                  <small>Hồ sơ tiếp nhận #{seq}{ident.studentCode ? ` · MSSV ${ident.studentCode}` : ''}</small>
                </div>
              ) : ident?.studentCode ? (
                <div className="proposal-student-ident">
                  <strong>MSSV {ident.studentCode}</strong>
                  <small>Hồ sơ tiếp nhận #{seq}</small>
                </div>
              ) : ident?.checked ? (
                <div className="proposal-student-ident">
                  <strong>Hồ sơ tiếp nhận #{seq}</strong>
                  <small>Chưa cấp quyền hiển thị tên</small>
                </div>
              ) : (
                <span>Hồ sơ tiếp nhận #{seq}</span>
              )}
            </th>
            <td><span className={'status-pill pill-' + item.state.toLowerCase()}>{states[item.state] || item.state}</span></td>
            <td>{formatDateDMY(item.startDate)} – {formatDateDMY(item.endDate)}</td><td><div className="button-row">
              <button type="button" className="secondary" disabled={blocked} aria-expanded={expandedPlacement === item.placementId}
                onClick={() => setExpandedPlacement(item.placementId)}>Xem chi tiết<Icon name="chevron-right" size={15} /></button>
            </div></td>
          </tr>;
        })}</tbody></table></div>}
      {modalItem && <WorkflowDetailDialog key={modalItem.item.placementId} labelledBy={`placement-detail-title-${modalItem.item.placementId}`}
        compact className={'placement-detail-dialog' + (school ? '' : ' enterprise-placement-dialog')} blocked={blocked || !!decision} onClose={() => setExpandedPlacement(null)}>
        {!decision && <Notice message={error || command.message} tone="error" />}
        {!decision && command.retryable && <button disabled={command.busy} onClick={() => void command.retry()}>Thử lại thao tác tiếp nhận đã gửi</button>}
        {renderPlacementCard(modalItem.item, modalItem.seq, true)}
      </WorkflowDetailDialog>}
      {school && <PlacementBatchActions key={[org,cooperationId,filter,search,revision].join(':')} org={org} cooperationId={cooperationId} demandId={demand.demandId} termId={demand.data.termId} schoolId={demand.data.schoolOrgId} filter={filter} search={search} locked={blocked||!!decision} changed={()=>{setRevision(n=>n+1);changed?.();}}/>}
      {school && <div className="proposal-table school-placement-table"><table><caption>Danh sách hồ sơ tiếp nhận thực tập</caption>
        <thead><tr><th>Hồ sơ tiếp nhận</th><th>Thời gian thực tập</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>{visibleItems.map(({ item, seq }) => {
          const studentId = candidateStudentByProposal[item.proposalItemId];
          const identity = studentId ? identities[studentId] : null;
          return <tr key={item.placementId} className={schoolDetailId === item.placementId ? 'table-row-selected' : undefined}
            {...recordRow(() => setExpandedPlacement(item.placementId), blocked || !!decision)}>
            <th scope="row">
              {identity?.displayName ? (
                <div className="proposal-student-ident">
                  <strong>{identity.displayName}</strong>
                  <small>Hồ sơ #{seq}{identity.studentCode ? ` · MSSV ${identity.studentCode}` : ''}</small>
                </div>
              ) : identity?.studentCode ? (
                <div className="proposal-student-ident">
                  <strong>MSSV {identity.studentCode}</strong>
                  <small>Hồ sơ #{seq}</small>
                </div>
              ) : (
                <span>Hồ sơ #{seq}</span>
              )}
            </th>
            <td>{formatDateDMY(item.startDate)} – {formatDateDMY(item.endDate)}</td>
            <td><span className={'status-pill pill-' + item.state.toLowerCase()}>{states[item.state] || item.state}</span></td>
            <td><button type="button" className="secondary" disabled={blocked || !!decision} aria-expanded={schoolDetailId === item.placementId}
              aria-label={`Xem hồ sơ tiếp nhận ${seq}`} onClick={() => setExpandedPlacement(schoolDetailId === item.placementId ? '__none__' : item.placementId)}>Xem chi tiết</button></td>
          </tr>;
        })}{!visibleItems.length && <tr><td colSpan={4}>{search ? 'Không tìm thấy hồ sơ tiếp nhận khớp từ khóa trong phạm vi được phép.' : 'Chưa có hồ sơ tiếp nhận trong nhóm trạng thái này.'}</td></tr>}</tbody>
      </table></div>}
      {result.totalPages > 1 && <PagerNav page={page} totalPages={result.totalPages} busy={blocked} prevLabel="Trang tiếp nhận trước" nextLabel="Trang tiếp nhận sau" ariaLabel="Phân trang tiếp nhận" onChange={setPage} />}
    </>}
    {decision && <WorkflowDetailDialog compact label="Thao tác tiếp nhận thực tập" blocked={blocked} onClose={() => setDecision(null)}>
      <Notice message={error || command.message} tone="error" />
      {command.retryable && <button disabled={command.busy} onClick={() => void command.retry()}>Thử lại thao tác tiếp nhận đã gửi</button>}
      <form className="placement-decision-panel" onSubmit={e => {e.preventDefault();void command.submit(`/placements/${decision.item.placementId}/${decision.action}`, 'POST', {
      expectedVersion: decision.item.version, decisionRef: reference, reasonCode: reason,
    });}}><fieldset disabled={blocked}><legend>{decision.action === 'approve' ? 'Phê duyệt tiếp nhận' : decision.action === 'activate' ? 'Kích hoạt thực tập' : 'Hủy tiếp nhận'}</legend>
      <label>Căn cứ thao tác tiếp nhận<input required maxLength={120} value={reference} onChange={e => setReference(e.target.value)} /></label>
      <div className="quick-ref-row">
        <span className="quick-ref-label">Gợi ý căn cứ:</span>
        <button type="button" className="quick-ref-chip" onClick={() => setReference(`QD-DUYET-${new Date().getFullYear()}`)}>QD-DUYET-{new Date().getFullYear()}</button>
        <button type="button" className="quick-ref-chip" onClick={() => setReference(`QD-START-${new Date().getFullYear()}`)}>QD-START-{new Date().getFullYear()}</button>
        <button type="button" className="quick-ref-chip" onClick={() => setReference('QD-APPROVE')}>QD-APPROVE</button>
      </div>
      {decision.action === 'cancel' && <label>Lý do hủy<select required value={reason} onChange={e => setReason(e.target.value)}><option value="">Chọn lý do</option>
        <option value="SCHOOL_CANCELLED">Theo quyết định nhà trường</option><option value="STUDENT_WITHDREW">Sinh viên xin dừng</option><option value="ENTERPRISE_CANCELLED">Doanh nghiệp dừng tiếp nhận</option>
      </select></label>}<div className="button-row"><button>Xác nhận {decision.action === 'approve' ? 'phê duyệt' : decision.action === 'activate' ? 'kích hoạt' : 'hủy tiếp nhận'}</button>
        <button className="secondary" type="button" onClick={() => setDecision(null)}>Đóng thao tác tiếp nhận</button></div>
    </fieldset></form></WorkflowDetailDialog>}
    {school && result && <form className="placement-create-form" onSubmit={e => {
      e.preventDefault();const item = ready.find(c => c.proposalItemId === selected);
      if (!item || !effective || !Number.isFinite(Date.parse(effective)) || start > end) {setError('Chọn ứng viên đủ điều kiện và khoảng thời gian tiếp nhận hợp lệ.');return;}
      void command.submit('/school/placements', 'POST', { proposalItemId: item.proposalItemId, expectedProposalVersion: item.version,
        expectedEligibilityVersion: item.eligibilityVersion, effectiveAt: new Date(effective).toISOString(), startDate: start, endDate: end });
    }}><fieldset disabled={blocked}><legend>Tạo tiếp nhận chờ phê duyệt</legend>
      <div className="placement-create-head">
        <p>Chọn sinh viên đã được doanh nghiệp đồng ý và thiết lập thời gian hiệu lực để trình phê duyệt tiếp nhận.</p>
        <span className={'nomination-status-pill ' + (ready.length ? 'is-ready' : 'is-blocked')}>
          {ready.length ? `Sẵn sàng: ${ready.length} ứng viên` : 'Chưa có ứng viên sẵn sàng'}
        </span>
      </div>
      <label>Ứng viên đã được doanh nghiệp đồng ý<select required value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">Chọn ứng viên</option>
        {ready.map((item, n) => {
          const identity = identities[item.studentUserId];
          const label = identity?.displayName
            ? `${identity.displayName}${identity.studentCode ? ` (${identity.studentCode})` : ''}`
            : identity?.studentCode
              ? `MSSV ${identity.studentCode}`
              : `Ứng viên ${n + 1}`;
          return <option value={item.proposalItemId} key={item.proposalItemId}>{label}</option>;
        })}
      </select></label>{!ready.length && <p className="placement-create-empty">Chưa có ứng viên đủ điều kiện tạo tiếp nhận trên trang đề xuất đang xem.</p>}
      <div className="placement-create-dates"><label>Ngày bắt đầu<DateInput type="date" readOnly value={start} wrapperClassName="placement-fixed-date" aria-label="Ngày bắt đầu" aria-describedby={datesHintId} /></label>
        <label>Ngày kết thúc<DateInput type="date" readOnly value={end} wrapperClassName="placement-fixed-date" aria-label="Ngày kết thúc" aria-describedby={datesHintId} /></label>
        <label>Thời điểm có hiệu lực<DateInput type="datetime-local" required value={effective} aria-label="Thời điểm có hiệu lực" onChange={e => setEffective(e.target.value)} /></label></div>
      <p id={datesHintId} className="field-hint">Ngày bắt đầu và kết thúc được lấy theo nhu cầu doanh nghiệp đã được duyệt.</p>
      <div className="button-row">
        <button className="btn-action-approve-teal" disabled={!ready.length}>Tạo hồ sơ chờ phê duyệt</button>
        <button type="button" className="text-button" onClick={() => {
          const d = new Date();
          setEffective(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
        }}>Lấy thời điểm hiện tại</button>
      </div>
    </fieldset></form>}
  </section>;
}
