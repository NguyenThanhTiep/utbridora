import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ApiError, api, type Grant } from '../../api';
import { EmptyState, Icon, Notice } from '../../components';
import { PagerNav } from '../../ui/PagerNav';
import { formatDateDMY, formatDateTimeDMY } from '../../ui/dateFormat';
import type { ContractPage } from '../student/types';
import { resolveMajorLabel, resolveSkillLabel, useMajorNames, useTaxonomySkillNames } from '../cooperation/referenceNames';
import { useSchoolTermNames } from '../cooperation/workflow/useSchoolTermNames';
import './matching.css';
import { AcademicProgressEditor } from './AcademicProgressEditor';
import { EligibilityDecisionDialog } from './EligibilityDecisionDialog';
import { MatchingCriteria, MatchingSkills, type MatchingCriterion } from './MatchingCandidateDetails';
import './matching-results.css';

type Demand = {
  demandId: string; state: 'DRAFT' | 'READY'; version: number; criteriaVersion: number;
  validationState: string; softDeletedAt: string | null; data: { title: string; quantity: number; termId: string; schoolOrgId: string; deadline?: string | null;
    required: { majorCodes?: string[]; skills: { skillCode: string; minLevel: number | null; minYearsPractice: number | null }[];
      dateRange: { startDate: string; endDate: string } } };
};
type Cooperation = { cooperationId: string; demandId: string; termId: string; state: string; version: number };
type DemandScope = { demand: Demand; cooperation: Cooperation };
type MatchRun = { matchRunId: string; demandId: string; demandVersion: number; criteriaVersion: number;
  criteriaHash: string; datasetSnapshotId: string; profileSnapshotVersion: string; ruleVersion: string;
  taxonomyVersion: string; scoringVersion: string; state: string };
type MatchResult = { studentUserId: string; profileSnapshotId: string; profileVersion: number;
  relevantHash: string; overallStatus: string; fitScore: number | null; details: MatchingCriterion[] };
type ResultPage = { content: MatchResult[]; page: number; size: number; totalElements: number; totalPages: number };
type Annotation = { reviewedPreference: boolean; academicProgress?: { studyYear: number | null; accumulatedCredits: number | null } | null };
type Details = { run: MatchRun; results: ResultPage; annotations: Record<string, Annotation>;
  capabilities: { canSearchNames: boolean; canReviewPreferences: boolean; canManageAcademics: boolean }; reviewedMatchingCount: number };
type Evaluated = { audience: string; summary: { run: MatchRun; matched: number; missingData: number; notMatched: number } };
type Projection = { studentUserId: string; allowedFields: string[]; data: Record<string, unknown> };
type Capacity = { quantity: number; placedCount: number; activeReservations: number; openForNomination: number; batchVersion: number | null };
type CandidateEligibility = { selectable: boolean; reasonCode: string | null };
type NominationCandidatesResponse = { candidates: { content: { selectable: boolean; reasonCode: string | null; match: { studentUserId: string } }[] } };
type SelectedRun = { evaluation: Evaluated; cooperationVersion: number; termId: string };

/** Term names such as "Kỳ thực tập 2026–2027" already start with "Kỳ"; avoid showing "Kỳ Kỳ …". */
const termLabel = (name?: string) => !name ? 'Kỳ hiện tại' : name.toLocaleLowerCase('vi').startsWith('kỳ') ? name : 'Kỳ ' + name;
const outcomeLabels: Record<string, string> = { MATCH: 'Đáp ứng', MISSING_DATA: 'Thiếu dữ liệu', NOT_MATCH: 'Không đáp ứng' };
const eligibilityReasons: Record<string, string> = {
  PROPOSAL_ALREADY_EXISTS: 'Đã có trong đề xuất',
  ACTIVE_PLACEMENT_EXISTS: 'Đã có thực tập trong kỳ',
  SCHOOL_APPROVAL_REQUIRED: 'Chưa xác nhận điều kiện',
  TERM_INVALID: 'Kỳ chưa hoạt động',
  ACCESS_DENIED: 'Không còn hiệu lực',
};
const fieldNames = ['studentCode', 'displayName', 'majorCode', 'skills'];
const reservationExpiredMessage = 'Máy chủ xác nhận thời hạn giữ chỗ đã hết. Tải lại nhu cầu để kiểm tra hạn tuyển trước khi đề cử tiếp.';

function useRecruitmentDeadline(deadline: string | null | undefined) {
  const at = typeof deadline === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/i.test(deadline) ? Date.parse(deadline) : NaN;
  const [, setObservedAt] = useState(Date.now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      const now = Date.now();
      setObservedAt(now);
      clearTimeout(timer);
      if (Number.isFinite(at) && now < at) timer = setTimeout(sync, Math.min(at - now, 2147483647));
    };
    sync();
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => { clearTimeout(timer); window.removeEventListener('focus', sync); document.removeEventListener('visibilitychange', sync); };
  }, [at]);
  return { at, state: !Number.isFinite(at) ? 'unknown' : Date.now() >= at ? 'expired' : 'open' };
}

function explain(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  const messages: Record<string, string> = {
    CRITERIA_STALE: 'Nhu cầu hoặc tiêu chí vừa thay đổi. Tải lại danh sách rồi chạy Matching lại.',
    MATCH_RUN_STALE: 'Kết quả đã cũ. Hãy chạy Matching lại trước khi đề cử.',
    RESERVATION_EXPIRED: reservationExpiredMessage,
    CAPACITY_EXCEEDED: 'Số sinh viên chọn vượt chỉ tiêu còn trống. Cập nhật lựa chọn theo sức chứa mới.',
    CANDIDATE_NOT_MATCH: 'Chỉ được đề cử sinh viên thuộc nhóm Đáp ứng.',
    PROFILE_STALE: 'Hồ sơ sinh viên đã thay đổi sau lần Matching. Chạy lại để cập nhật kết quả.',
    SCHOOL_APPROVAL_REQUIRED: 'Sinh viên chưa được trường xác nhận đủ điều kiện thực tập. Xác nhận điều kiện trong danh sách kết quả trước khi đề cử.',
    PROPOSAL_ALREADY_EXISTS: 'Sinh viên đã có trong danh sách đề xuất của hợp tác này.',
    ACTIVE_PLACEMENT_EXISTS: 'Sinh viên đã có thực tập được duyệt hoặc đang diễn ra trong kỳ này.',
    TERM_INVALID: 'Kỳ thực tập chưa ở trạng thái hoạt động hợp lệ.',
    ACCESS_DENIED: 'Tài khoản hiện tại không có quyền trong phạm vi trường/kỳ này.',
  };
  return messages[error.errorCode || ''] || error.message || fallback;
}

function readProjection(studentId: string, termId: string, signal: AbortSignal) {
  const params = new URLSearchParams({ termId, purpose: 'SCHOOL_REVIEW' });
  fieldNames.forEach(field => params.append('fields', field));
  return api<Projection>(`/students/${encodeURIComponent(studentId)}/profile?${params}`, { signal });
}

export function MatchingWorkspace({ organizationId, grants, onOpenProposals, termId = '' }: {
  organizationId: string; grants: Grant[]; onOpenProposals?: (cooperationId: string) => void; termId?: string;
}) {
  const searchInputId = useId();
  const canNominate = grants.some(g => g.role === 'SCHOOL_STAFF' && g.organizationId === organizationId
    && g.permissions.includes('t5:proposal:manage') && g.permissions.includes('matching:school:nominate'));
  const termNames = useSchoolTermNames(organizationId, true);
  const [scopes, setScopes] = useState<DemandScope[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [run, setRun] = useState<SelectedRun | null>(null);
  const [status, setStatus] = useState('MATCH');
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [reviewed, setReviewed] = useState('ALL'), [sort, setSort] = useState('REVIEWED_FIRST');
  const [editingStudent, setEditingStudent] = useState<string | null>(null);
  const [confirmingStudent, setConfirmingStudent] = useState<string | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [profiles, setProfiles] = useState<Record<string, Projection | null>>({});
  const [eligibilityMap, setEligibilityMap] = useState<Record<string, CandidateEligibility>>({});
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [handoffCoopId, setHandoffCoopId] = useState('');
  const [handoffReason, setHandoffReason] = useState<'nominated' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [capacityRevision, setCapacityRevision] = useState(0);
  const pendingNomination = useRef<{ signature: string; key: string } | null>(null);
  const [serverExpiredFor, setServerExpiredFor] = useState<DemandScope | null>(null);
  const deadlineNoticeId = useId();

  useEffect(() => {
    const controller = new AbortController();
    setLoaded(false); setError(''); setNotice(''); setScopes([]); setSelectedId(''); setRun(null); setDetails(null); setEligibilityMap({}); setCapacity(null); setSelectedStudents([]); setHandoffReason(null);
    void (async () => {
      try {
        const rows: Cooperation[] = [];
        let index = 0, pages = 1;
        while (index < pages) {
          const result = await api<ContractPage<Cooperation>>(`/school/cooperations?state=APPROVED&page=${index}&size=100${termId ? '&' + new URLSearchParams({ termId }) : ''}`, {
            signal: controller.signal, headers: { 'X-Organization-Id': organizationId },
          });
          rows.push(...result.content.filter(row => !termId || row.termId === termId)); pages = result.totalPages; index++;
        }
        const resolved = await Promise.all(rows.map(async cooperation => {
          const detail = await api<{ demand: Demand; cooperation: Cooperation }>(`/school/cooperations/${cooperation.cooperationId}`, {
            signal: controller.signal, headers: { 'X-Organization-Id': organizationId },
          });
          return detail;
        }));
        if (controller.signal.aborted) return;
        const eligible = resolved.filter(item => item.cooperation.state === 'APPROVED'
          && item.demand.validationState === 'VALID' && item.demand.softDeletedAt == null)
          .sort((a, b) => a.demand.data.title.localeCompare(b.demand.data.title)) as DemandScope[];
        setScopes(eligible);
        setSelectedId(eligible[0]?.cooperation.cooperationId || '');
      } catch (failure) {
        if (!controller.signal.aborted) setError(explain(failure, 'Không tải được nhu cầu đã duyệt trong phạm vi trường.'));
      } finally { if (!controller.signal.aborted) setLoaded(true); }
    })();
    return () => controller.abort();
  }, [organizationId, termId, refresh]);

  const current = useMemo(() => scopes.find(item => item.cooperation.cooperationId === selectedId) || null, [scopes, selectedId]);
  const deadline = useRecruitmentDeadline(current?.demand.data.deadline);
  const deadlineBlocked = deadline.state !== 'open' || current === serverExpiredFor;
  const deadlineNotice = current === serverExpiredFor ? reservationExpiredMessage
    : deadline.state === 'expired' ? 'Nhu cầu đã hết hạn tuyển. Không thể đề cử mới; chọn nhu cầu còn hạn hoặc liên hệ doanh nghiệp và nhà trường kiểm tra thời hạn.'
    : deadline.state === 'unknown' ? 'Chưa xác định được hạn tuyển. Tải lại nhu cầu trước khi đề cử.' : '';
  const inlineError = deadlineBlocked && error === deadlineNotice ? '' : error;
  const deadlineWarning = current && <div id={deadlineNoticeId} className="matching-deadline-notice" aria-live="polite"><Notice message={deadlineNotice} tone="error" /></div>;
  const skillNames = useTaxonomySkillNames();
  const { majorNames } = useMajorNames({ side: 'school', schoolOrgId: organizationId, termId: current?.cooperation.termId });

  useEffect(() => {
    if (!run || !current) return;
    const controller = new AbortController();
    setDetails(null); setError(''); setSelectedStudents([]);
    const params = new URLSearchParams({ overallStatus: status, page: String(page), size: '25', q: query, reviewed, sort });
    void api<Details>(`/school/matching/runs/${run.evaluation.summary.run.matchRunId}/candidates?${params}`, { signal: controller.signal, headers: { 'X-Organization-Id': organizationId } })
      .then(value => { if (!controller.signal.aborted) setDetails(value); })
      .catch(failure => { if (!controller.signal.aborted) setError(explain(failure, 'Không tải được trang kết quả.')); });
    return () => controller.abort();
  }, [run, current, status, page, query, reviewed, sort, organizationId]);

  useEffect(() => {
    if (!run || !current || !details) return;
    const controller = new AbortController();
    const pending = details.results.content.filter(row => profiles[row.studentUserId] === undefined);
    if (!pending.length) return;
    void Promise.all(pending.map(async row => {
      try { return [row.studentUserId, await readProjection(row.studentUserId, run.termId, controller.signal)] as const; }
      catch { return [row.studentUserId, null] as const; }
    })).then(entries => { if (!controller.signal.aborted) setProfiles(previous => ({ ...previous, ...Object.fromEntries(entries) })); });
    return () => controller.abort();
  }, [run, current, details, profiles]);

  useEffect(() => {
    if (!run || !current || !canNominate || !details) { setCapacity(null); setEligibilityMap({}); return; }
    const controller = new AbortController();
    void api<Capacity>(`/school/cooperations/${current.cooperation.cooperationId}/capacity`, {
      signal: controller.signal, headers: { 'X-Organization-Id': organizationId },
    }).then(setCapacity).catch(failure => { if (!controller.signal.aborted) setError(explain(failure, 'Không tải được chỉ tiêu và sức chứa.')); });
    if (status === 'MATCH' && details.results.content.length) {
      const query = new URLSearchParams({
        matchRunId: run.evaluation.summary.run.matchRunId,
        overallStatus: 'MATCH',
        page: String(page),
        size: '25',
      });
      details.results.content.forEach(row => query.append('studentUserIds', row.studentUserId));
      void api<NominationCandidatesResponse>(`/school/cooperations/${current.cooperation.cooperationId}/nomination-candidates?${query}`, {
        signal: controller.signal, headers: { 'X-Organization-Id': organizationId },
      }).then(res => {
        if (controller.signal.aborted) return;
        const map: Record<string, CandidateEligibility> = {};
        res.candidates?.content?.forEach(row => {
          map[row.match.studentUserId] = { selectable: row.selectable, reasonCode: row.reasonCode };
        });
        setEligibilityMap(map);
      }).catch(failure => { if (!controller.signal.aborted) { setEligibilityMap({}); setError(explain(failure, 'Chưa kiểm tra được điều kiện đề cử. Hãy tải lại kết quả.')); } });
    } else {
      setEligibilityMap({});
    }
    return () => controller.abort();
  }, [run, current, canNominate, organizationId, refresh, capacityRevision, status, page, details]);

  const evaluate = async () => {
    if (!current) return;
    setBusy(true); setError(''); setNotice(''); setHandoffReason(null); setRun(null); setDetails(null); setProfiles({}); setEligibilityMap({}); setCapacity(null);
    try {
      const response = await api<Evaluated>('/matching/evaluate', {
        method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Organization-Id': organizationId },
        body: JSON.stringify({ demandId: current.demand.demandId, expectedDemandVersion: current.demand.version,
          expectedCriteriaVersion: current.demand.criteriaVersion }),
      });
      if (response.audience !== 'SCHOOL') throw new Error('Phản hồi không đúng phạm vi nhà trường.');
      setRun({ evaluation: response, cooperationVersion: current.cooperation.version, termId: current.cooperation.termId });
      setStatus('MATCH'); setPage(0);
      setSearch(''); setQuery(''); setReviewed('ALL'); setSort('REVIEWED_FIRST');
    } catch (failure) { setError(explain(failure, 'Không thể chạy Matching. Tải lại nhu cầu và thử lại.')); }
    finally { setBusy(false); }
  };

  const nominate = async () => {
    if (!run || !current || !capacity || selectedStudents.length === 0) return;
    // Recheck on click as the deadline may pass before the expiry timer renders.
    if (deadlineBlocked || Date.now() >= deadline.at) { setError(deadlineNotice || 'Nhu cầu đã hết hạn tuyển. Tải lại nhu cầu trước khi đề cử.'); return; }
    if (capacity.openForNomination < selectedStudents.length) {
      setError('Số sinh viên chọn vượt chỉ tiêu còn trống.'); return;
    }
    setBusy(true); setError(''); setNotice(''); setHandoffReason(null);
    const coopId = current.cooperation.cooperationId;
    try {
      const body = { studentUserIds: selectedStudents,
          expectedDemandVersion: current.demand.version,
          expectedCriteriaVersion: current.demand.criteriaVersion,
          expectedCooperationVersion: run.cooperationVersion,
          expectedBatchVersion: capacity.batchVersion };
      const signature = run.evaluation.summary.run.matchRunId + ':' + JSON.stringify(body);
      if (!pendingNomination.current || pendingNomination.current.signature !== signature)
        pendingNomination.current = { signature, key: crypto.randomUUID() };
      const result = await api<{ batchVersion: number; items: unknown[] }>('/matching/runs/' + run.evaluation.summary.run.matchRunId + '/nominate', {
        method: 'POST', headers: { 'Idempotency-Key': pendingNomination.current.key },
        body: JSON.stringify(body),
      });
      pendingNomination.current = null;
      setSelectedStudents([]);
      setHandoffCoopId(coopId);
      setHandoffReason('nominated');
      setNotice(`Đã đề cử ${result.items.length} sinh viên. Chuyển sang Đề xuất sinh viên để gửi lời mời và chia sẻ hồ sơ.`);
      setCapacityRevision(value => value + 1);
    } catch (failure) {
      if (failure instanceof ApiError && failure.errorCode === 'RESERVATION_EXPIRED') setServerExpiredFor(current);
      if (failure instanceof ApiError && failure.errorCode === 'SCHOOL_APPROVAL_REQUIRED') {
        setSelectedStudents([]);
        setCapacityRevision(value => value + 1);
      }
      setError(explain(failure, 'Đề cử chưa thành công. Tải lại sức chứa và kiểm tra kết quả hiện tại.'));
    }
    finally { setBusy(false); }
  };

  const toggleStudent = (studentId: string) => setSelectedStudents(previous => {
    if (previous.includes(studentId)) return previous.filter(id => id !== studentId);
    if (capacity && previous.length >= capacity.openForNomination) return previous;
    return [...previous, studentId];
  });
  const counts = run?.evaluation.summary;
  const [capabilities, setCapabilities] = useState<Details['capabilities'] | null>(null);
  const [reviewedCount, setReviewedCount] = useState<number | null>(null);
  useEffect(() => { if (details) { setCapabilities(details.capabilities); setReviewedCount(details.reviewedMatchingCount); } }, [details]);
  useEffect(() => { setCapabilities(null); setReviewedCount(null); setEditingStudent(null); setConfirmingStudent(null); }, [run, organizationId]);
  const invalidateRun = () => { setRun(null); setDetails(null); setSelectedStudents([]); setProfiles({}); setEligibilityMap({}); };

  const summary = <div className={'matching-counts' + (capabilities?.canReviewPreferences ? ' has-reviewed' : '')} aria-label="Tổng hợp kết quả cho nhà trường">
      <button type="button" disabled={!counts} className={status === 'MATCH' && reviewed === 'ALL' ? 'selected' : ''} onClick={() => { if (counts) { setStatus('MATCH'); setReviewed('ALL'); setPage(0); } }}>
        <span className="kpi-card-top">
          <span className="matching-count-meta">Đáp ứng</span>
          <span className="school-stat-icon-tile" aria-hidden="true"><Icon name="check-circle" size={18} /></span>
        </span>
        <span className="kpi-card-bottom">
          <strong>{counts ? counts.matched : '—'}</strong>
          <span className="kpi-card-hint" aria-hidden="true">{counts ? 'Xem danh sách →' : 'Chưa đối chiếu'}</span>
        </span>
      </button>
      <button type="button" disabled={!counts} className={status === 'MISSING_DATA' ? 'selected' : ''} onClick={() => { if (counts) { setStatus('MISSING_DATA'); setReviewed('ALL'); setPage(0); } }}>
        <span className="kpi-card-top">
          <span className="matching-count-meta">Thiếu dữ liệu</span>
          <span className="school-stat-icon-tile" aria-hidden="true"><Icon name="alert" size={18} /></span>
        </span>
        <span className="kpi-card-bottom">
          <strong>{counts ? counts.missingData : '—'}</strong>
          <span className="kpi-card-hint" aria-hidden="true">{counts ? 'Xem danh sách →' : 'Chưa đối chiếu'}</span>
        </span>
      </button>
      <button type="button" disabled={!counts} className={status === 'NOT_MATCH' ? 'selected' : ''} onClick={() => { if (counts) { setStatus('NOT_MATCH'); setReviewed('ALL'); setPage(0); } }}>
        <span className="kpi-card-top">
          <span className="matching-count-meta">Không đáp ứng</span>
          <span className="school-stat-icon-tile" aria-hidden="true"><Icon name="close" size={18} /></span>
        </span>
        <span className="kpi-card-bottom">
          <strong>{counts ? counts.notMatched : '—'}</strong>
          <span className="kpi-card-hint" aria-hidden="true">{counts ? 'Xem danh sách →' : 'Chưa đối chiếu'}</span>
        </span>
      </button>
      {capabilities?.canReviewPreferences && <button type="button" className={status === 'MATCH' && reviewed === 'REVIEWED' ? 'selected' : ''}
        disabled={!counts} onClick={() => { setStatus('MATCH'); setReviewed('REVIEWED'); setPage(0); }}>
        <span className="kpi-card-top"><span className="matching-count-meta">Nguyện vọng đã rà soát</span><span className="school-stat-icon-tile" aria-hidden="true"><Icon name="users" size={18} /></span></span>
        <span className="kpi-card-bottom"><strong>{reviewedCount ?? '—'}</strong><span className="kpi-card-hint">Trong nhóm Đáp ứng</span></span>
      </button>}
    </div>;
  return <section className="panel matching-workspace" aria-busy={busy}>
    <div className="school-section-card">
      <div className="school-section-head">
        <div className="school-section-title">
          <span className="school-section-icon is-shortcuts" aria-hidden="true"><Icon name="activity" size={18} /></span>
          <h3>Phạm vi và kết quả đối chiếu</h3>
        </div>
        {current && <span className="workflow-count-pill">{current.demand.data.quantity} vị trí</span>}
      </div>

      <Notice message={inlineError || notice} tone={inlineError ? 'error' : 'success'} />
      {handoffReason && handoffCoopId && onOpenProposals && (
        <div className="matching-handoff-banner">
          <span>Bước tiếp theo: gửi lời mời thực tập và chia sẻ hồ sơ cho sinh viên vừa đề cử.</span>
          <button type="button" className="secondary" onClick={() => onOpenProposals(handoffCoopId)}>
            Mở Đề xuất sinh viên →
          </button>
        </div>
      )}
      {!loaded ? <p role="status">Đang tải nhu cầu đã duyệt…</p> : scopes.length === 0
        ? <EmptyState icon="search" title="Chưa có nhu cầu phù hợp để ghép" description="Cần có hợp tác đã được duyệt và nhu cầu còn hiệu lực trong phạm vi trường." />
        : <>
          <div className="matching-controls">
            <label>Nhu cầu đã duyệt<select value={selectedId} onChange={event => { setSelectedId(event.target.value); setRun(null); setDetails(null); setProfiles({}); setEligibilityMap({}); setCapacity(null); setSelectedStudents([]); setHandoffReason(null); setError(''); setNotice(''); }} disabled={busy}>
              {scopes.map(item => <option key={item.cooperation.cooperationId} value={item.cooperation.cooperationId}>{item.demand.data.title} · {item.demand.data.quantity} vị trí</option>)}
            </select></label>
            <button disabled={busy || !current} onClick={() => void evaluate()}>{busy ? 'Đang xử lý…' : run ? 'Chạy lại Matching' : 'Chạy Matching'}</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setRefresh(value => value + 1)}>Tải lại nhu cầu</button>
          </div>
        <div className="matching-demand-summary" hidden={!current}>
          {current && <>
            <span>{termLabel(termNames[current.cooperation.termId])}</span>
            <span>Chỉ tiêu {current.demand.data.quantity} vị trí</span>
            <span>Hạn tuyển: {Number.isFinite(deadline.at) ? formatDateTimeDMY(deadline.at, 'Asia/Ho_Chi_Minh') + ' (giờ Việt Nam)' : 'Chưa xác định'}</span>
            {(current.demand.data.required.majorCodes?.length ?? 0) > 0 && (
              <span>Ngành: {current.demand.data.required.majorCodes!.map(code => resolveMajorLabel(majorNames, code)).join(', ')}</span>
            )}
            <span>Kỹ năng: {current.demand.data.required.skills.map(skill => resolveSkillLabel(skillNames, skill.skillCode)).join(', ') || 'Không giới hạn'}</span>
            <span>Thời gian: {formatDateDMY(current.demand.data.required.dateRange.startDate)} – {formatDateDMY(current.demand.data.required.dateRange.endDate)}</span>
          </>}
        </div>
        {!run && deadlineWarning}
        </>}

      {summary}
      <div className="portal-tabs matching-tabs" role="tablist" aria-label="Nhóm kết quả đối chiếu">
        {([
          ['MATCH', counts ? `Đáp ứng (${counts.matched})` : 'Đáp ứng'],
          ['MISSING_DATA', counts ? `Thiếu dữ liệu (${counts.missingData})` : 'Thiếu dữ liệu'],
          ['NOT_MATCH', counts ? `Không đáp ứng (${counts.notMatched})` : 'Không đáp ứng'],
        ] as const).map(([key, label]) =>
          <button key={key} type="button" role="tab" className={status === key ? 'active' : undefined} aria-selected={status === key} onClick={() => { setStatus(key); setReviewed('ALL'); setPage(0); }}>{label}</button>
        )}
      </div>

      {!run ? (loaded && scopes.length > 0 && <div className="table-scroll matching-table-wrap"><table>
        <thead><tr><th>Ứng viên</th><th>Ngành và Kỹ năng</th><th>Tiêu chí đối chiếu</th><th>Điểm phù hợp</th></tr></thead>
        <tbody><tr><td colSpan={4}><EmptyState icon="search" title="Sẵn sàng đối chiếu hồ sơ" description='Chọn nhu cầu ở trên và bấm "Chạy Matching" để phân loại sinh viên theo 3 nhóm.' /></td></tr></tbody>
      </table></div>)
      : counts && <>
        <form className="matching-browse-toolbar" onSubmit={event => { event.preventDefault(); setQuery(search.trim()); setPage(0); }}>
          <div className="matching-search-control">
            <label htmlFor={searchInputId}>Tìm sinh viên</label>
            <div className="matching-search-input">
              <input id={searchInputId} type="search" maxLength={100} value={search} disabled={!capabilities?.canSearchNames || busy} placeholder="Họ tên hoặc mã sinh viên" onChange={event => setSearch(event.target.value)} />
              <button type="submit" className="secondary" disabled={!capabilities?.canSearchNames || busy}>Tìm kiếm</button>
            </div>
          </div>
          <label>Nguyện vọng<select aria-label="Nguyện vọng" value={reviewed} disabled={!capabilities?.canReviewPreferences || busy} onChange={event => { setReviewed(event.target.value); setPage(0); }}>
            <option value="ALL">Tất cả sinh viên</option><option value="REVIEWED">Đã rà soát nguyện vọng</option><option value="OTHER">Chưa có nguyện vọng đã rà soát</option>
          </select></label>
          <label>Sắp xếp<select aria-label="Sắp xếp" value={sort} disabled={!capabilities || busy} onChange={event => { setSort(event.target.value); setPage(0); }}>
            <option value="REVIEWED_FIRST">Nguyện vọng trước, điểm sau</option><option value="SCORE_FIRST">Điểm trước, nguyện vọng sau</option>
            {capabilities?.canSearchNames && <option value="NAME_ASC">Họ và tên A–Z</option>}
          </select></label>
          {(query || reviewed !== 'ALL') && <button type="button" className="secondary matching-clear-filters" onClick={() => { setSearch(''); setQuery(''); setReviewed('ALL'); setPage(0); }}>Xóa bộ lọc</button>}
          {capabilities && !capabilities.canSearchNames && <p className="matching-browse-note">Tìm theo tên cần quyền xem thông tin định danh trong phạm vi trường/kỳ.</p>}
        </form>
        <div className="matching-run-meta">
          <div>
            <h3>{outcomeLabels[status]}</h3>
            {canNominate && status === 'MATCH' && capacity && <p className="matching-quota-hint">
              {capacity.quantity > 0 && capacity.placedCount >= capacity.quantity
                ? <>Đã đủ chỉ tiêu · Đã xếp {capacity.placedCount}/{capacity.quantity} sinh viên</>
                : <>Còn {capacity.openForNomination} / {capacity.quantity} vị trí · Đã xếp {capacity.placedCount} · Đang giữ chỗ {capacity.activeReservations}.</>}
            </p>}
          </div>
          <div className="matching-run-right">
            {canNominate && status === 'MATCH' && <button onClick={() => void nominate()} aria-describedby={deadlineBlocked ? deadlineNoticeId : undefined} disabled={busy || deadlineBlocked || !selectedStudents.length || !capacity || selectedStudents.length > capacity.openForNomination}>
              Đề cử {selectedStudents.length ? `(${selectedStudents.length})` : 'sinh viên đã chọn'}
            </button>}
          </div>
        </div>
        {deadlineWarning}
        {details ? details.results.content.length === 0 ? <EmptyState title="Không có sinh viên trong nhóm này" description="Hãy xem nhóm kết quả khác hoặc kiểm tra tiêu chí của nhu cầu." />
          : <div className="table-scroll matching-table-wrap matching-results-table" data-selectable={canNominate && status === 'MATCH'}><table>
            <colgroup><col className="matching-col-person" /><col className="matching-col-skills" /><col className="matching-col-criteria" /><col className="matching-col-score" /></colgroup>
            <thead><tr><th scope="col">Ứng viên</th><th scope="col">Ngành và Kỹ năng</th><th scope="col">Tiêu chí đối chiếu</th><th scope="col">Điểm ưu tiên</th></tr></thead>
            <tbody>{details.results.content.map(result => {
              const checked = selectedStudents.includes(result.studentUserId);
              const eligibility = eligibilityMap[result.studentUserId];
              const blockedByEligibility = !eligibility?.selectable;
              const blockedByCapacity = !!capacity && (capacity.openForNomination <= 0 || (!checked && selectedStudents.length >= capacity.openForNomination));
              return <Candidate key={result.studentUserId} result={result}
                profile={profiles[result.studentUserId]} selectable={canNominate && status === 'MATCH'}
                selectDisabled={busy || deadlineBlocked || blockedByEligibility || blockedByCapacity}
                eligibility={eligibility}
                annotation={details.annotations?.[result.studentUserId]}
                onEditAcademics={capabilities?.canManageAcademics ? () => setEditingStudent(result.studentUserId) : undefined}
                onConfirmEligibility={canNominate && capabilities?.canManageAcademics && status === 'MATCH' && result.overallStatus === 'MATCH'
                  && eligibility?.reasonCode === 'SCHOOL_APPROVAL_REQUIRED' ? () => setConfirmingStudent(result.studentUserId) : undefined}
                busy={busy}
                skillNames={skillNames}
                majorNames={majorNames}
                requiredMajorCodes={current?.demand.data.required.majorCodes || []}
                checked={checked}
                onToggle={() => toggleStudent(result.studentUserId)} />;
            })}</tbody>
          </table></div>
          : <p role="status">Đang tải kết quả…</p>}
        <PagerNav page={details?.results.page ?? page} totalPages={details?.results.totalPages ?? 1} totalElements={details?.results.totalElements ?? 0} busy={busy || !details} onChange={setPage} ariaLabel="Phân trang kết quả đối chiếu" />
      </>}
    </div>
    {editingStudent && current && <AcademicProgressEditor school={organizationId} term={current.cooperation.termId} student={editingStudent}
      name={String(profiles[editingStudent]?.data.displayName || 'Sinh viên đang chọn')} onClose={() => setEditingStudent(null)}
      onSaved={() => { setEditingStudent(null); invalidateRun(); setNotice('Đã lưu thông tin học vụ. Chạy lại Matching để cập nhật kết quả.'); }} />}
    {confirmingStudent && current && <EligibilityDecisionDialog key={organizationId + ':' + current.cooperation.termId + ':' + confirmingStudent}
      school={organizationId} term={current.cooperation.termId} student={confirmingStudent}
      name={String(profiles[confirmingStudent]?.data.displayName || profiles[confirmingStudent]?.data.studentCode || 'Sinh viên đang chọn')}
      onClose={() => setConfirmingStudent(null)} onSaved={() => {
        setConfirmingStudent(null); setEligibilityMap({}); setSelectedStudents([]); setCapacityRevision(value => value + 1);
        setNotice('Đã xác nhận sinh viên đủ điều kiện thực tập. Bạn có thể chọn để đề cử.');
      }} />}
  </section>;
}

function Candidate({ result, profile, selectable, selectDisabled, eligibility, annotation, onEditAcademics, onConfirmEligibility, busy, skillNames, majorNames, requiredMajorCodes, checked, onToggle }: {
  result: MatchResult; profile?: Projection | null;
  selectable: boolean; selectDisabled: boolean; eligibility?: CandidateEligibility;
  annotation?: Annotation; onEditAcademics?: () => void;
  onConfirmEligibility?: () => void; busy: boolean;
  skillNames: Record<string, string>; majorNames: Record<string, string>; requiredMajorCodes: string[];
  checked: boolean; onToggle: () => void;
}) {
  const name = profile?.data.displayName;
  const code = profile?.data.studentCode;
  const major = profile?.data.majorCode;
  const majorLabel = typeof major === 'string' && major.trim() ? resolveMajorLabel(majorNames, major) : '';
  const skills = Array.isArray(profile?.data.skills) ? profile.data.skills as { kind?: string; skill?: { skillCode?: string; name?: string } }[] : [];
  const eligibilityNote = eligibility && !eligibility.selectable
    ? (eligibilityReasons[eligibility.reasonCode || ''] || 'Chưa đủ điều kiện đề cử')
    : null;
  const skillSummary = profile?.allowedFields.includes('skills')
    ? (skills.map(item => resolveSkillLabel(skillNames, item.skill?.skillCode, item.skill?.name)).filter(Boolean).join(', ') || 'Chưa khai báo kỹ năng')
    : 'Theo quyền chia sẻ';
  return <tr className={`matching-candidate${checked ? ' table-row-selected' : ''}`}>
    <td className="matching-identity-cell"><div className="matching-candidate-cell">
      {selectable && <label className="matching-select"><input type="checkbox" checked={checked} disabled={selectDisabled} onChange={onToggle} aria-label={`Chọn sinh viên ${typeof code === 'string' ? code : ''}`} /></label>}
      <div className="matching-candidate-ident"><strong>{typeof name === 'string' ? name : profile === null ? 'Thông tin định danh không được cấp' : 'Đang tải hồ sơ…'}</strong>
        <small>{typeof code === 'string' ? `MSSV ${code}` : ''}</small>
        {(annotation?.reviewedPreference || eligibilityNote) && <div className="matching-candidate-flags">
          {annotation?.reviewedPreference && <span className="matching-reviewed-tag">Nguyện vọng đã rà soát</span>}
          {eligibilityNote && <span className={'matching-eligibility-tag ' + (eligibility?.reasonCode === 'PROPOSAL_ALREADY_EXISTS' ? 'is-existing' : 'is-pending')}>{eligibilityNote}</span>}
        </div>}
        <div className="matching-academic-row">
          {annotation?.academicProgress && (annotation.academicProgress.studyYear != null || annotation.academicProgress.accumulatedCredits != null) && <small>{annotation.academicProgress.studyYear != null ? `Năm thứ ${annotation.academicProgress.studyYear}` : 'Chưa có năm học'} · {annotation.academicProgress.accumulatedCredits != null ? `${annotation.academicProgress.accumulatedCredits} tín chỉ` : 'Chưa có tín chỉ'}</small>}
          {onEditAcademics && <button type="button" className="secondary matching-academic-edit matching-row-link" onClick={onEditAcademics}>Thông tin học vụ</button>}
          {onConfirmEligibility && <button type="button" className="secondary matching-academic-edit matching-row-link" disabled={busy} onClick={onConfirmEligibility}>Xác nhận điều kiện thực tập</button>}
        </div></div>
    </div></td>
    <td className="matching-skills-cell"><div className="matching-major-skills">
      {majorLabel && <span className="matching-major-pill">{majorLabel}</span>}
      <MatchingSkills text={skillSummary} />
    </div></td>
    <td className="matching-criteria-cell"><MatchingCriteria items={result.details} studentName={String(name || code || 'sinh viên')}
      skillNames={skillNames} majorNames={majorNames} requiredMajorCodes={requiredMajorCodes} /></td>
    <td className="matching-score-cell"><span className="matching-mobile-score-label" aria-hidden="true">Điểm</span>{result.fitScore !== null ? <span className="matching-score">{result.fitScore.toFixed(2)}</span> : <span className="muted">—</span>}</td>
  </tr>;
}
