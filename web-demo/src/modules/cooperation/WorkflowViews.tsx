import { useViewRouting } from '../../routing/BrowserRouting';
﻿import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api';
import { EmptyState, Icon, Notice } from '../../components';
import { PagerNav } from '../../ui/PagerNav';
import { formatDateDMY } from '../../ui/dateFormat';
import type { ContractPage } from '../student/types';
import { newIdempotencyKey } from '../student/api';
import { workflowError } from './proposals/api';
import { states, fieldLabels } from './workflow/types';
import type { Cooperation, Detail, Verification, VerificationInput } from './workflow/types';
import { useCommand } from './workflow/useCommand';
import { ReviewDecision } from './workflow/ReviewDecision';
import { CooperationComposer } from './workflow/CooperationComposer';
import { VerificationEditor } from './workflow/VerificationEditor';
import type { QueuedEvidenceFile, VerificationEvidenceSeed } from './workflow/VerificationEvidence';
import { uploadVerificationFile, validateVerificationFile, verificationFileError, type VerificationFile } from './workflow/verificationFiles';
import { VerificationJourney } from './workflow/VerificationJourney';
import { useSchoolNames } from './portal/useSchoolNames';
import type { Demand } from './types';
import { EnterpriseProposals } from './proposals/EnterpriseProposals';
import { SchoolProposals } from './proposals/SchoolProposals';
import { PlacementWorkspace } from './proposals/PlacementWorkspace';
import { canLeaveDemand } from './navigation';
import { useFocusedWorkflow, useWorkflowFocus } from './workflow/useFocusedWorkflow';
import { SchoolVerificationView } from './workflow/SchoolVerificationView';
import { SchoolCooperationList } from './workflow/SchoolCooperationList';
import { CooperationSubmissionHistory } from './workflow/CooperationSubmissionHistory';
import { SchoolCooperationSummary } from './workflow/SchoolCooperationSummary';
import { useEnterpriseTermNames, useSchoolTermNames } from './workflow/useSchoolTermNames';
import { useCooperationTitles } from './workflow/useCooperationTitles';
import { EnterpriseCooperationList } from './workflow/EnterpriseCooperationList';
import { EnterpriseCooperationSummary } from './workflow/EnterpriseCooperationSummary';
import { WorkflowDetailDialog } from './ui/WorkflowDetailDialog';
import { recordRow } from './ui/recordRow';
import { cooperationInScope, demandInScope, scopeQuery } from './portal/scope';
import './workflow/enterprise-cooperations.css';
export type { CooperationRecord, VerificationInput, VerificationRecord } from './workflow/types';

export function CooperationFlows({ org, school, demands = [], onLoaded, includeProgress = true, focusId, termId = '', schoolOrgId = '' }: { org: string; school: boolean; demands?: Demand[]; onLoaded?: (items: Cooperation[]) => void; includeProgress?: boolean; focusId?: string; termId?: string; schoolOrgId?: string }) {
  const [items, setItems] = useState<Cooperation[]>([]), [detail, setDetail] = useState<Detail | null>(null);
  const routeContext=useViewRouting(school?'school':'demands');
  const routing=routeContext?.route.portalPage==='cooperations'?routeContext:null;
  const closeRoute=(force=false)=>!routing || routing.go({...routing.route,recordId:undefined},{replace:force,guard:!force});
  const [refresh, setRefresh] = useState(0), [page, setPage] = useState(0), [total, setTotal] = useState(0), [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState(''), [searchText, setSearchText] = useState('');
  const [composing, setComposing] = useState(false);
  const [openingId, setOpeningId] = useState(''), [detailError, setDetailError] = useState('');
  const detailRequest = useRef<AbortController | null>(null);
  const loadedRef = useRef(onLoaded);
  loadedRef.current = onLoaded;
  const side = school ? 'school' : 'enterprise', changed = () => {
    detailRequest.current?.abort(); setOpeningId(''); setDetailError('');
    closeRoute(true);setDetail(null); setComposing(false); setRefresh(n => n + 1);
  };
  const termNames = useSchoolTermNames(org, school);
  const schoolNames = useSchoolNames(org, !school);
  const enterpriseSchoolIds = !school ? [
    schoolOrgId,
    ...items.map(item => item.schoolOrgId || ''),
    ...demands.map(record => record.data.schoolOrgId),
    detail?.demand.data.schoolOrgId || '',
  ] : [];
  const enterpriseTermNames = useEnterpriseTermNames(org, enterpriseSchoolIds, !school);
  const effectiveTermNames = school ? termNames : enterpriseTermNames;
  const action = useCommand(org, changed);
  const focusedRef = useRef<HTMLElement>(null);
  useFocusedWorkflow<Detail>(org, '/' + side + '/cooperations', focusId, refresh, value => {
    if (value.cooperation.cooperationId !== focusId || value.cooperation.demandId!==value.demand.demandId
      || (school?value.demand.data.schoolOrgId!==org:value.demand.enterpriseOrgId!==org)
      || !cooperationInScope(value.cooperation, { schoolOrgId, termId }) || !demandInScope(value.demand, { schoolOrgId, termId })) throw new Error('Unexpected cooperation');
    setDetailError('');setDetail(value);
  }, () => setDetailError('Đề nghị đã thay đổi hoặc không còn trong phạm vi truy cập.'));
  // Enterprise summary owns its heading focus. School deep links focus the dossier.
  useWorkflowFocus(focusedRef, school && !!focusId && !loading, detail);
  useLayoutEffect(()=>{
    detailRequest.current?.abort();setOpeningId('');setDetailError('');setDetail(null);setComposing(false);
  },[org,school,schoolOrgId,termId,focusId]);

  useEffect(() => {
    const update = () => {if(canLeaveDemand())changed();};
    window.addEventListener('cooperation-updated', update);
    return () => window.removeEventListener('cooperation-updated', update);
  }, []);

  useEffect(() => {
    detailRequest.current?.abort(); setOpeningId(''); setDetailError('');
    const c = new AbortController(); setError(''); setDetail(null); setItems([]); setLoading(true);
    const filters = scopeQuery({ schoolOrgId, termId }).toString();
    void api<ContractPage<Cooperation>>('/' + side + '/cooperations?page=' + page + '&size=25' + (filters ? '&' + filters : ''), { signal: c.signal, headers: { 'X-Organization-Id': org } })
      .then(p => { if (!c.signal.aborted) {
        const visible = p.content.filter(item => (!school || item.state !== 'DRAFT') && cooperationInScope(item, { schoolOrgId, termId }));
        setItems(visible); setTotal(p.totalPages); loadedRef.current?.(visible);
      } })
      .catch(() => { if (!c.signal.aborted) setError('Chưa tải được đề nghị hợp tác.'); })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => { c.abort(); detailRequest.current?.abort(); };
  }, [org, side, schoolOrgId, termId, refresh, page]);

  const titles = useCooperationTitles(org, school, items);
  const demandTitles = { ...titles.names };
  const cooperationSchools: Record<string, string> = {};
  if (!school) items.forEach(item => {
    const demand = demands.find(record => record.demandId === item.demandId);
    if (demand) demandTitles[item.cooperationId] = demand.data.title;
    cooperationSchools[item.cooperationId] = item.schoolOrgId || demand?.data.schoolOrgId || '';
  });
  if (!school && detail?.demand.enterpriseOrgId === org) demandTitles[detail.cooperation.cooperationId] = detail.demand.data.title;
  if (school && detail?.demand.data.schoolOrgId === org) demandTitles[detail.cooperation.cooperationId] = detail.demand.data.title;
  const indexedItems = items.map((c, n) => ({ item: c, seq: page * 25 + n + 1 })).filter(({ item, seq }) => {
    if (stateFilter && item.state !== stateFilter) return false;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      return (
        `đề nghị ${seq}`.includes(q)
        || item.cooperationId.toLowerCase().includes(q)
        || item.demandId.toLowerCase().includes(q)
        || item.termId.toLowerCase().includes(q)
        || (effectiveTermNames[item.termId] || '').toLowerCase().includes(q)
        || (demandTitles[item.cooperationId] || '').toLowerCase().includes(q)
        || (!school && (schoolNames[cooperationSchools[item.cooperationId]] || '').toLowerCase().includes(q))
        || (states[item.state] || item.state).toLowerCase().includes(q)
      );
    }
    return true;
  });

  const summaryCards = school
    ? [
        { state: 'SUBMITTED', label: 'Chờ xét duyệt', count: items.filter(c => c.state === 'SUBMITTED').length, tone: 'kpi-pending' },
        { state: 'NEEDS_CHANGES', label: 'Cần bổ sung', count: items.filter(c => c.state === 'NEEDS_CHANGES').length, tone: 'kpi-warning' },
        { state: 'APPROVED', label: 'Đã duyệt', count: items.filter(c => c.state === 'APPROVED').length, tone: 'kpi-approved' },
        { state: 'REJECTED', label: 'Từ chối', count: items.filter(c => c.state === 'REJECTED').length, tone: 'kpi-rejected' },
      ]
    : [
        { state: 'DRAFT', label: 'Bản nháp', count: items.filter(c => c.state === 'DRAFT').length, tone: 'kpi-draft' },
        { state: 'SUBMITTED', label: 'Đã gửi', count: items.filter(c => c.state === 'SUBMITTED').length, tone: 'kpi-pending' },
        { state: 'NEEDS_CHANGES', label: 'Cần bổ sung', count: items.filter(c => c.state === 'NEEDS_CHANGES').length, tone: 'kpi-warning' },
        { state: 'APPROVED', label: 'Đã duyệt', count: items.filter(c => c.state === 'APPROVED').length, tone: 'kpi-approved' },
        { state: 'REJECTED', label: 'Từ chối', count: items.filter(c => c.state === 'REJECTED').length, tone: 'kpi-rejected' },
      ];
  const readyDemandCount = !school ? demands.filter(d => !d.cooperationId && d.state === 'DRAFT' && !d.softDeletedAt).length : 0;

  const openEnterpriseCooperation = (item: Cooperation) => {
    if (action.busy || !canLeaveDemand()) return;
    if(routing){routing.go({...routing.route,orgId:org,recordId:routing.route.recordId===item.cooperationId?undefined:item.cooperationId});return;}
    detailRequest.current?.abort();
    setOpeningId(''); setDetailError(''); setComposing(false);
    if (detail?.cooperation.cooperationId === item.cooperationId) { setDetail(null); return; }
    const controller = new AbortController(); detailRequest.current = controller;
    setDetail(null); setOpeningId(item.cooperationId);
    void api<Detail>('/enterprise/cooperations/' + encodeURIComponent(item.cooperationId),
      { signal: controller.signal, headers: { 'X-Organization-Id': org } })
      .then(value => {
        if (controller.signal.aborted) return;
        if (value.cooperation.cooperationId !== item.cooperationId || value.cooperation.demandId !== item.demandId
          || value.demand.demandId !== item.demandId || value.demand.enterpriseOrgId !== org
          || !cooperationInScope(value.cooperation, { schoolOrgId, termId }) || !demandInScope(value.demand, { schoolOrgId, termId })) throw new Error('Unexpected cooperation');
        setDetail(value);
      })
      .catch(() => { if (!controller.signal.aborted) setDetailError('Không đọc được đề nghị. Vui lòng chọn lại đề nghị để thử lại.'); })
      .finally(() => { if (!controller.signal.aborted) setOpeningId(''); });
  };

  const kpiStrip = <div className="workflow-kpi-grid school-summary-strip" aria-label="Thống kê đề nghị hợp tác trong trang hiện tại">
      {summaryCards.map(card => <button key={card.state} type="button"
        className={`kpi-card ${card.tone}${stateFilter === card.state ? ' is-active' : ''}`}
        disabled={loading || Boolean(error) || action.busy}
        aria-pressed={stateFilter === card.state} title={stateFilter === card.state ? 'Bỏ lọc trạng thái' : `Lọc: ${card.label}`}
        onClick={() => setStateFilter(current => current === card.state ? '' : card.state)}>
        <span className="kpi-card-label">{card.label}</span>
        <span className="kpi-card-bottom">
          <strong className="kpi-card-value">{loading || error ? '—' : card.count}</strong>
          <span className="kpi-card-hint">{stateFilter === card.state ? 'Đang lọc · Bỏ lọc' : 'Trong trang hiện tại'}</span>
        </span>
      </button>)}
    </div>;

  return <section className={'panel workflow-surface' + (!school ? ' enterprise-cooperation-workspace' : '')}>
    {school && kpiStrip}

    <div className={school ? 'school-section-card' : 'enterprise-section-stack'}>
      <div className="workflow-section-header">
        <div>
          <div className="workflow-section-heading">
            {school && <span className="school-section-icon is-cooperations" aria-hidden="true"><Icon name="briefcase" size={18} /></span>}
            <h3 className="workflow-subtoolbar-title">Đề nghị hợp tác</h3>
            {items.length > 0 && <span className="workflow-count-pill">{indexedItems.length}/{items.length} đề nghị</span>}
          </div>
          {!school && <p className="enterprise-coop-scope-note">
            <strong>{schoolOrgId ? schoolNames[schoolOrgId] || 'Trường đang chọn' : 'Tất cả trường'}</strong>
            <span>{readyDemandCount > 0 ? `Có ${readyDemandCount} nhu cầu nháp sẵn sàng soạn đề nghị.` : 'Chọn đề nghị để xem phản hồi và trạng thái xét duyệt từ nhà trường.'}</span>
          </p>}
        </div>
        <div className="button-row">
          {!school && <button type="button" className="t5-btn-teal enterprise-compose-cta" id={'enterprise-cooperation-compose-' + org} disabled={action.busy} aria-expanded={composing} onClick={() => {
            detailRequest.current?.abort(); setOpeningId(''); setDetailError(''); setDetail(null); setComposing(v => !v);
          }}><Icon name="plus" size={17} />Soạn từ nhu cầu</button>}
          <button className="secondary" disabled={action.busy || (!school && loading)} onClick={changed}><Icon name="refresh" size={17} />Tải lại đề nghị</button>
        </div>
      </div>

      <Notice message={error || (!detail ? action.message || detailError : '')} tone="error" />
      {!detail && action.retryable && <button disabled={action.retrying} onClick={() => void action.retry()}>Thử lại yêu cầu đã gửi</button>}

      {!school && composing && <CooperationComposer org={org} demands={demands} termNames={effectiveTermNames} busy={action.busy} close={() => {
        document.getElementById('enterprise-cooperation-compose-' + org)?.focus(); setComposing(false);
      }}
        save={demand => void action.command('/enterprise/cooperations', 'POST', { demandId: demand.demandId, expectedDemandVersion: demand.version })}
        submit={demand => void action.command('/enterprise/demands/submit-with-cooperation', 'POST', { demandId: demand.demandId, expectedDemandVersion: demand.version })} />}

      {!school && kpiStrip}

      {(school || items.length > 0) && <>
        <fieldset className={school ? 'placement-filter-bar' : 'enterprise-coop-search-bar'} disabled={!school && action.busy}>
          {school && <label>Lọc trạng thái đề nghị
            <select value={stateFilter} onChange={e => setStateFilter(e.target.value)}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(states).filter(([k]) => !school || k !== 'DRAFT').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>}
          <label>Tìm kiếm đề nghị hợp tác
            <input type="search" placeholder={school ? 'Tìm trong trang theo tên nhu cầu, mã đề nghị…' : 'Tìm trong trang theo tên nhu cầu hoặc trường…'} value={searchText} onChange={e => setSearchText(e.target.value)} />
          </label>
          {(stateFilter || searchText) && <button type="button" className="secondary" onClick={() => { setStateFilter(''); setSearchText(''); }}>Xóa bộ lọc</button>}
        </fieldset>
      </>}

      {loading && <p className="rc-loading-state" role="status">Đang tải đề nghị hợp tác…</p>}
      {!school && !loading && !error && items.length === 0 && <EmptyState icon="building" title="Chưa có đề nghị trong phạm vi này." description="Chọn một nhu cầu để soạn đề nghị hợp tác với nhà trường." />}
      {!school && items.length > 0 && indexedItems.length === 0 && <EmptyState icon="search" title="Không tìm thấy đề nghị hợp tác phù hợp bộ lọc hiện tại." description="Thử từ khóa khác hoặc xóa bộ lọc để xem lại các đề nghị trong trang." />}

      {!school ? indexedItems.length > 0 && <EnterpriseCooperationList items={indexedItems} titles={demandTitles} schools={schoolNames} schoolIds={cooperationSchools} termNames={effectiveTermNames}
        selectedId={detail?.cooperation.cooperationId} openingId={openingId} busy={action.busy} idPrefix="enterprise-cooperation-open-" open={openEnterpriseCooperation} />
      : <SchoolCooperationList items={indexedItems} selectedId={detail?.cooperation.cooperationId} termNames={termNames} demandTitles={demandTitles} titlesLoading={titles.loading}
        scrollKey={page + ':' + stateFilter + ':' + searchText}
        loading={loading || Boolean(error)} busy={action.busy}
        emptyMessage={items.length === 0 ? 'Chưa có đề nghị trong phạm vi này.' : 'Không tìm thấy đề nghị hợp tác phù hợp bộ lọc hiện tại.'}
        open={c => {if(routing)routing.go({...routing.route,orgId:org,recordId:c.cooperationId});else void api<Detail>('/school/cooperations/' + c.cooperationId, { headers: { 'X-Organization-Id': org } }).then(setDetail).catch(() => setError('Không đọc được đề nghị.'));}} />}

      {total > 1 && <PagerNav page={page} totalPages={total} busy={!school && (action.busy || loading)} onChange={setPage} ariaLabel="Phân trang hợp tác" />}
    </div>

    {detail && <WorkflowDetailDialog key={detail.cooperation.cooperationId} label="Chi tiết đề nghị hợp tác" blocked={action.busy} className={school ? 'school-cooperation-dialog' : ''}
      onClose={() => { if (closeRoute()) setDetail(null); }}>
      <Notice message={action.message || detailError} tone="error" />
      {action.retryable && <button disabled={action.retrying} onClick={() => void action.retry()}>Thử lại yêu cầu đã gửi</button>}
      <article className={'workflow-detail-drawer' + (school ? ' school-cooperation-detail' : ' enterprise-cooperation-detail')}
      id={school ? 'school-cooperation-detail-' + detail.cooperation.cooperationId : undefined} ref={focusedRef} tabIndex={-1}>
      {school ? <SchoolCooperationSummary key={detail.cooperation.cooperationId + ':' + detail.demand.version + ':' + detail.cooperation.version} detail={detail} busy={action.busy} termName={termNames[detail.demand.data.termId]} close={() => {
        if (action.busy || !canLeaveDemand()) return;
        if(closeRoute())setDetail(null);
      }} /> : <EnterpriseCooperationSummary key={detail.cooperation.cooperationId + ':' + detail.demand.version + ':' + detail.cooperation.version}
        detail={detail} schoolName={schoolNames[detail.demand.data.schoolOrgId]} termName={effectiveTermNames[detail.demand.data.termId]} busy={action.busy} close={() => {
          if (!action.busy && canLeaveDemand() && closeRoute()) setDetail(null);
        }} />}

      {school && <CooperationSubmissionHistory key={org+':'+detail.cooperation.cooperationId+':'+detail.cooperation.version} org={org} cooperationId={detail.cooperation.cooperationId} disabled={action.busy} compact />}

      {school && detail.cooperation.state === 'SUBMITTED' && (
        <ReviewDecision
          compact
          busy={action.busy}
          fields={['title', 'description', 'quantity', 'required', 'preferred', 'deadline']}
          submit={data => action.command('/school/cooperations/' + detail.cooperation.cooperationId + '/decision', 'PATCH', { expectedVersion: detail.cooperation.version, ...data })}
        />
      )}

      {!school && ['DRAFT', 'NEEDS_CHANGES'].includes(detail.cooperation.state) && (
        <div className="button-row">
          <button disabled={action.busy} onClick={() => void action.command('/enterprise/cooperations/' + detail.cooperation.cooperationId + '/submit', 'PATCH', { expectedVersion: detail.cooperation.version, expectedDemandVersion: detail.demand.version })}>
            Gửi lại đề nghị hợp tác
          </button>
        </div>
      )}

      {!school && detail.cooperation.state === 'REJECTED' && (
        <div className="button-row">
          <button disabled={action.busy} onClick={() => void action.command('/enterprise/cooperations/' + detail.cooperation.cooperationId + '/reopen', 'PATCH', { expectedVersion: detail.cooperation.version, reasonCode: 'ENTERPRISE_REOPENED' })}>
            Mở lại bản nháp để bổ sung
          </button>
        </div>
      )}

      {includeProgress && detail.cooperation.state === 'APPROVED' && (school
        ? <SchoolProposals key={org + detail.cooperation.cooperationId} org={org} cooperationId={detail.cooperation.cooperationId} demand={detail.demand} />
        : <div key={org + detail.cooperation.cooperationId}>
            <EnterpriseProposals org={org} cooperationId={detail.cooperation.cooperationId} />
            <PlacementWorkspace org={org} school={false} cooperationId={detail.cooperation.cooperationId} demand={detail.demand} />
          </div>)}
    </article></WorkflowDetailDialog>}
  </section>;
}

export function VerificationFlows({ org, school, onLoaded, focusId, schoolOrgId = '' }: {
  org: string; school: boolean; onLoaded?: (items: Verification[]) => void; focusId?: string; schoolOrgId?: string;
}) {
  const schoolFilter = school ? '' : schoolOrgId;
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Verification[]>([]), [refresh, setRefresh] = useState(0), [page, setPage] = useState(0), [total, setTotal] = useState(0);
  const [editing, setEditing] = useState<Verification | null | undefined>(undefined), [renewSource, setRenewSource] = useState<Verification | null>(null), [error, setError] = useState('');
  const [creatingWithFiles, setCreatingWithFiles] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createFields,setCreateFields]=useState<string[]>([]);
  const [evidenceHandoff, setEvidenceHandoff] = useState<{
    recordId: string;
    initialFileIds: string[];
    seed: VerificationEvidenceSeed;
  } | null>(null);
  const createAttemptRef = useRef<{ body: string; key: string } | null>(null);
  const createAbortRef = useRef<AbortController | null>(null);
  const [stateFilter, setStateFilter] = useState(''), [searchText, setSearchText] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [focusedRecord, setFocusedRecord] = useState<Verification | null>(null);
  const focusedRef = useRef<HTMLElement>(null);
  const schools = useSchoolNames(org, !school);
  const loadedRef = useRef(onLoaded);
  loadedRef.current = onLoaded;
  const changed = () => {
    setCreatingWithFiles(false);
    setCreateError('');
    setEvidenceHandoff(null);
    createAttemptRef.current = null;
    setEditing(undefined);
    setRenewSource(null);
    setRefresh(n => n + 1);
  }, action = useCommand(org, changed), side = school ? 'school' : 'enterprise';
  useEffect(() => () => { createAbortRef.current?.abort(); }, [org]);
  useFocusedWorkflow<Verification>(org, '/' + side + '/verifications', focusId, refresh, value => {
    if (value.verificationId !== focusId || (school && value.state === 'DRAFT')
      || (schoolFilter && value.data.schoolOrgId !== schoolFilter)) throw new Error('Unexpected verification');
    setFocusedRecord(value); setExpanded(value.verificationId);
  }, () => setError('Hồ sơ xác minh đã thay đổi hoặc không còn trong phạm vi truy cập.'));
  useWorkflowFocus(focusedRef, !!focusId && !loading, focusedRecord);

  useEffect(() => {
    const c = new AbortController(); setError(''); setItems([]); setLoading(true);
    const query = new URLSearchParams({ page: String(page), size: '25' });
    if (schoolFilter) query.set('schoolOrgId', schoolFilter);
    void api<ContractPage<Verification>>('/' + side + '/verifications?' + query, { signal: c.signal, headers: { 'X-Organization-Id': org } })
      .then(p => { if (!c.signal.aborted) {
        const visible = p.content.filter(item => (!school || item.state !== 'DRAFT') && (!schoolFilter || item.data.schoolOrgId === schoolFilter));
        setItems(visible); setTotal(p.totalPages); loadedRef.current?.(visible);
      } })
      .catch(() => { if (!c.signal.aborted) setError('Chưa tải được hồ sơ xác minh.'); })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [org, side, schoolFilter, page, refresh]);

  const filteredItems = items.filter(v => {
    if (schoolFilter && v.data.schoolOrgId !== schoolFilter) return false;
    if (stateFilter && v.state !== stateFilter) return false;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      return (
        v.data.registeredName.toLowerCase().includes(q)
        || (schools[v.data.schoolOrgId] || '').toLowerCase().includes(q)
        || v.data.registrationCode.toLowerCase().includes(q)
        || v.data.contactName.toLowerCase().includes(q)
        || v.data.contactEmail.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openSchoolIds = new Set(items.filter(v => !v.expired && ['DRAFT', 'SUBMITTED', 'NEEDS_CHANGES', 'APPROVED'].includes(v.state)).map(v => v.data.schoolOrgId));
  const formatExpiry = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString('vi-VN') : '';
  };
  const isExpiringSoon = (iso?: string | null) => {
    if (!iso) return false;
    const ms = Date.parse(iso) - Date.now();
    return ms > 0 && ms <= 14 * 86400_000;
  };
  const startRenewal = (source: Verification) => {
    if (!canLeaveDemand()) return;
    setCreateError(''); setEvidenceHandoff(null); createAttemptRef.current = null;
    setExpanded(null); setFocusedRecord(null); setRenewSource(source); setEditing(null);
  };

  const verificationFilters = [
    { state: 'SUBMITTED', label: 'Chờ duyệt', count: items.filter(v => v.state === 'SUBMITTED').length, tone: 'kpi-pending' },
    { state: 'NEEDS_CHANGES', label: 'Cần bổ sung', count: items.filter(v => v.state === 'NEEDS_CHANGES').length, tone: 'kpi-warning' },
    { state: 'APPROVED', label: 'Đã duyệt', count: items.filter(v => v.state === 'APPROVED').length, tone: 'kpi-approved' },
    ...(items.some(v => v.state === 'EXPIRED') ? [{ state: 'EXPIRED', label: 'Hết hạn', count: items.filter(v => v.state === 'EXPIRED').length, tone: 'kpi-warning' }] : []),
  ];
  const selectedSchoolRecord = school
    ? (focusedRecord
      || (expanded === '__none__' ? undefined : filteredItems.find(v => v.verificationId === expanded) || (expanded === null ? (filteredItems.find(v => v.state === 'SUBMITTED') || filteredItems[0]) : undefined)))
    : undefined;
  const visibleDetails = school
    ? (selectedSchoolRecord ? [selectedSchoolRecord] : [])
    : [...filteredItems.filter(v => expanded === v.verificationId && v.verificationId !== focusedRecord?.verificationId),
      ...(focusedRecord && (!schoolFilter || focusedRecord.data.schoolOrgId === schoolFilter) ? [focusedRecord] : [])];

  if (school) {
    return (
      <SchoolVerificationView
        org={org}
        items={items}
        loading={loading}
        error={error}
        actionMessage={action.message}
        retryable={action.retryable}
        retrying={action.retrying}
        busy={action.busy}
        onRetry={() => void action.retry()}
        onReload={changed}
        onDecide={(v, data) => action.command('/school/verifications/' + v.verificationId + '/decision', 'PATCH', { expectedVersion: v.version, ...data })}
        focusId={focusId}
        focusedRecord={focusedRecord}
        focusedRef={focusedRef}
        page={page}
        total={total}
        onPageChange={setPage}
      />
    );
  }

  return <section className="panel workflow-surface enterprise-verifications-workspace">
    <div className="workflow-section-header">
      <div>
        <div className="workflow-section-heading">
          <h3 className="workflow-subtoolbar-title">Hồ sơ xác minh theo trường</h3>
        </div>
        <p className="verification-scope-note">
          <strong>{schoolFilter ? schools[schoolFilter] || 'Trường đang chọn' : 'Tất cả trường'}</strong>
          <span>Kết quả xác minh chỉ có hiệu lực tại trường xét duyệt.</span>
        </p>
      </div>
      <div className="button-row">
        {!school && <button className="t5-btn-teal" disabled={action.busy || creatingWithFiles} onClick={() => {
          if (canLeaveDemand()) {
            setCreateError(''); setEvidenceHandoff(null); createAttemptRef.current = null;
            setExpanded(null); setFocusedRecord(null); setRenewSource(null); setEditing(null);
          }
        }}><Icon name="plus" size={17} />Tạo hồ sơ xác minh</button>}
        <button className="secondary" disabled={action.busy || creatingWithFiles || loading} onClick={changed}><Icon name="refresh" size={17} />Tải lại xác minh</button>
      </div>
    </div>

    <Notice message={error || (editing === undefined ? action.message : '')} tone="error" />
    {action.retryable && <button disabled={action.retrying || creatingWithFiles} onClick={() => void action.retry()}>Thử lại yêu cầu đã gửi</button>}

    {items.length > 0 && <>
      <div className="verification-status-filters" role="group" aria-label="Lọc nhanh hồ sơ trên trang này">
        {verificationFilters.map(filter => <button key={filter.state} type="button"
          className={`secondary verification-status-filter ${filter.tone}`}
          disabled={loading || Boolean(error) || action.busy}
          aria-pressed={stateFilter === filter.state}
          onClick={() => setStateFilter(current => current === filter.state ? '' : filter.state)}>
          <span>{filter.label}</span><strong>{filter.count}</strong>
        </button>)}
      </div>
      <div className="verification-filter-bar">
        <label>Tìm kiếm hồ sơ xác minh
          <input type="search" placeholder="Tên trường, doanh nghiệp hoặc mã ĐKKD…" value={searchText} onChange={e => setSearchText(e.target.value)} />
        </label>
        <label>Lọc trạng thái xác minh
          <select value={stateFilter} onChange={e => setStateFilter(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(states).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        {(stateFilter || searchText) && <button type="button" className="secondary" onClick={() => { setStateFilter(''); setSearchText(''); }}>Xóa bộ lọc</button>}
      </div>
      <p className="verification-results-count" role="status">Hiển thị {filteredItems.length}/{items.length} hồ sơ trên trang này</p>
    </>}

    {loading && <p className="rc-loading-state" role="status">Đang tải hồ sơ xác minh…</p>}
    {!school && !loading && !error && items.length === 0 && <EmptyState icon="shield" title="Chưa có hồ sơ xác minh trong phạm vi này." description="Chọn Tạo hồ sơ xác minh để chuẩn bị thông tin và minh chứng gửi cho trường." />}
    {!school && items.length > 0 && filteredItems.length === 0 && <p>Không có hồ sơ xác minh khớp với bộ lọc hiện tại.</p>}

    {!school && filteredItems.length > 0 && <div className="proposal-table enterprise-mobile-list"><table><thead><tr><th>Trường tiếp nhận</th><th>Doanh nghiệp</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>{filteredItems.map(v => <tr key={v.verificationId} className={expanded === v.verificationId ? 'table-row-selected' : undefined}
        {...recordRow(() => { if (canLeaveDemand()) { setEditing(undefined);setFocusedRecord(null);setExpanded(v.verificationId); } }, action.busy)}>
        <th scope="row" data-label="Trường tiếp nhận">{schools[v.data.schoolOrgId] || 'Trường đối tác'}</th>
        <td data-label="Doanh nghiệp"><span>{v.data.registeredName}</span><small>Mã ĐKKD {v.data.registrationCode}</small></td>
        <td data-label="Trạng thái"><span className={'status-pill pill-' + v.state.toLowerCase()}><span className="pill-dot" />{states[v.state] || v.state}</span>
          {v.state === 'SUBMITTED' && <small>Đang chờ trường xét duyệt</small>}
          {v.state === 'APPROVED' && v.validUntil && <small className={'verification-expiry-note' + (isExpiringSoon(v.validUntil) ? ' is-soon' : '')}>{isExpiringSoon(v.validUntil) ? 'Sắp hết hạn · ' : 'Hiệu lực đến '}{formatExpiry(v.validUntil)}</small>}
          {v.state === 'EXPIRED' && <small className="verification-expiry-note is-expired">{v.validUntil ? `Đã hết hạn ${formatExpiry(v.validUntil)}` : 'Cần gia hạn cho kỳ mới'}</small>}
        </td>
        <td data-label="Thao tác"><div className="button-row"><button className="secondary" aria-expanded={expanded === v.verificationId}
          disabled={action.busy} onClick={() => {
            if (canLeaveDemand()) { setEditing(undefined); setFocusedRecord(null); setExpanded(old => old === v.verificationId ? null : v.verificationId); }
          }}>Xem hồ sơ</button>
          {['DRAFT', 'NEEDS_CHANGES'].includes(v.state) && <>
            <button className="secondary" disabled={action.busy || creatingWithFiles} onClick={() => {
              if (canLeaveDemand()) {
                setCreateError(''); setEvidenceHandoff(null); createAttemptRef.current = null;
                setExpanded(null); setFocusedRecord(null); setRenewSource(null); setEditing(v);
              }
            }}>Bổ sung hồ sơ</button>
            <button className="t5-btn-teal" disabled={action.busy || creatingWithFiles || editing !== undefined || !v.data.evidenceFileIds.length} onClick={() => void action.command('/enterprise/verifications/' + v.verificationId + '/submit', 'PATCH', { expectedVersion: v.version })}>Gửi xác minh</button>
          </>}
          {v.state === 'EXPIRED' && !openSchoolIds.has(v.data.schoolOrgId) && (
            <button type="button" className="t5-btn-teal" disabled={action.busy || creatingWithFiles} onClick={() => startRenewal(v)}>Gia hạn cho kỳ mới</button>
          )}
        </div>{['DRAFT', 'NEEDS_CHANGES'].includes(v.state) && !v.data.evidenceFileIds.length && <small className="verification-submit-hint">Chọn Bổ sung hồ sơ để thêm tài liệu minh chứng <span className="verification-submit-tail">trước khi gửi.</span></small>}</td>
      </tr>)}</tbody></table></div>}
    {school && <div className="proposal-table"><table><thead><tr><th>Doanh nghiệp</th><th>Mã ĐKKD</th><th>Liên hệ</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>{filteredItems.map(v => {
        const isSelected = selectedSchoolRecord?.verificationId === v.verificationId;
        return <tr key={v.verificationId} className={isSelected ? 'table-row-selected' : undefined}
          {...recordRow(() => setExpanded(v.verificationId), action.busy)}>
          <td><h3 className="workflow-table-title" title={v.data.registeredName}>{v.data.registeredName}</h3><small title={v.data.address}>{v.data.address}</small></td>
          <td><code>{v.data.registrationCode}</code></td>
          <td>{v.data.contactName}<small title={v.data.contactEmail}>{v.data.contactEmail}</small></td>
          <td><span className={`status-pill pill-${v.state.toLowerCase()}`}><span className="pill-dot" />{states[v.state] || v.state}</span></td>
          <td><button type="button" className="secondary" aria-expanded={isSelected} disabled={action.busy}
            onClick={() => setExpanded(isSelected ? '__none__' : v.verificationId)}>{isSelected ? 'Ẩn chi tiết' : 'Xem hồ sơ'}</button></td>
        </tr>;
      })}{!loading && !error && filteredItems.length === 0 && <tr><td colSpan={5}>{items.length === 0 ? 'Chưa có hồ sơ xác minh trong phạm vi này.' : 'Không có hồ sơ xác minh khớp với bộ lọc hiện tại.'}</td></tr>}</tbody></table></div>}
    <div className="workflow-card-list">
      {visibleDetails.map(v => <WorkflowDetailDialog key={v.verificationId} label="Chi tiết hồ sơ xác minh" blocked={action.busy}
        onClose={() => { setExpanded(null); setFocusedRecord(null); }}>
        <article ref={v.verificationId === focusId ? focusedRef : undefined} tabIndex={-1} className={`${school ? 'workflow-detail-drawer' : 'workflow-item-card'} state-border-${v.state.toLowerCase()}`}>
        <div className={school ? 'workflow-card-top' : 'workflow-card-top verification-detail-header'}>
          <div>
            <h3>{v.data.registeredName} · {states[v.state] || v.state}</h3>
            <p className="workflow-card-meta">Mã ĐKKD: <strong>{v.data.registrationCode}</strong> · Trường nhận: <strong>{schools[v.data.schoolOrgId] || 'Trường tiếp nhận'}</strong> · {v.data.address}</p>
          </div>
          <div className="placement-title-group">
            <span className={`status-pill pill-${v.state.toLowerCase()}`}>
              <span className="pill-dot" />
              {states[v.state] || v.state}
            </span>
          </div>
          {!school && <button type="button" className="secondary verification-detail-close" aria-label="Đóng chi tiết"
            disabled={action.busy} onClick={() => { setExpanded(null); setFocusedRecord(null); }}>
            <Icon name="close" size={16} /><span>Đóng chi tiết</span>
          </button>}
        </div>

        <VerificationJourney state={v.state} hasEvidence={v.data.evidenceFileIds.length > 0} />
        <div className="placement-meta-grid">
          <div className="placement-meta-item">
            <span className="placement-meta-label">Thông tin liên hệ</span>
            <span className="placement-meta-value verification-contact"><span>{v.data.contactName}</span><a href={'mailto:' + v.data.contactEmail}>{v.data.contactEmail}</a><a href={'tel:' + v.data.contactPhone}>{v.data.contactPhone}</a></span>
          </div>
          <div className="placement-meta-item">
            <span className="placement-meta-label">Hồ sơ đính kèm</span>
            <span className="placement-meta-value">{v.data.evidenceFileIds.length} minh chứng đã liên kết</span>
          </div>
          {v.decisionRef && <div className="placement-meta-item">
            <span className="placement-meta-label">Căn cứ quyết định</span>
            <span className="placement-meta-value"><code>{v.decisionRef}</code></span>
          </div>}
          {v.validUntil && <div className="placement-meta-item">
            <span className="placement-meta-label">Hiệu lực xác thực</span>
            <span className="placement-meta-value">
              {v.state === 'EXPIRED' ? `Đã hết hạn ngày ${formatExpiry(v.validUntil)}` : `Đến hết ngày ${formatExpiry(v.validUntil)}`}
            </span>
          </div>}
        </div>

        {!school && v.state === 'EXPIRED' && !openSchoolIds.has(v.data.schoolOrgId) && (
          <div className="workflow-feedback-box">
            <p>Xác thực cho kỳ trước đã hết hạn. Hãy gia hạn xác thực để tiếp tục gửi đề nghị hợp tác cho kỳ mới.</p>
            <button type="button" className="t5-btn-teal" disabled={action.busy || creatingWithFiles} onClick={() => startRenewal(v)}>Gia hạn cho kỳ mới</button>
          </div>
        )}

        {v.missingFields.length > 0 && <div className="workflow-feedback-box">
          <p>Cần bổ sung: {v.missingFields.map(f => fieldLabels[f] || f).join(', ')}</p>
        </div>}

        {school && v.state === 'SUBMITTED' && (
          <ReviewDecision
            busy={action.busy}
            fields={['registrationCode', 'registeredName', 'address', 'contactName', 'contactEmail', 'contactPhone', 'evidenceFileIds']}
            submit={data => action.command('/school/verifications/' + v.verificationId + '/decision', 'PATCH', { expectedVersion: v.version, ...data })}
          />
        )}

      </article></WorkflowDetailDialog>)}
    </div>

    {editing !== undefined && (
      <VerificationEditor
        schoolScope={schoolFilter}
        org={org}
        key={editing?.verificationId || (renewSource ? 'renew:' + renewSource.verificationId : 'new')}
        existing={editing}
        renewFrom={editing ? null : renewSource}
        busy={action.busy || creatingWithFiles}
        submitError={createError || action.message}
        rejectedFields={createError?createFields:action.fieldErrors.map(field=>field.field)}
        evidenceSeed={editing && evidenceHandoff?.recordId === editing.verificationId ? evidenceHandoff.seed : undefined}
        initialFileIds={editing && evidenceHandoff?.recordId === editing.verificationId ? evidenceHandoff.initialFileIds : undefined}
        openExisting={record => {
          setCreateError(''); setEvidenceHandoff(null); createAttemptRef.current = null;
          setRenewSource(null); setEditing(undefined); setFocusedRecord(record); setExpanded(record.verificationId);
        }}
        onCancel={() => {
          createAbortRef.current?.abort();
          setCreatingWithFiles(false); setCreateError(''); setEvidenceHandoff(null); createAttemptRef.current = null;
          setRenewSource(null); setEditing(undefined);
        }}
        save={async (data: VerificationInput, queuedFiles: QueuedEvidenceFile[] = []) => {
          if (editing || !queuedFiles.length) {
            setCreateError('');
            return action.command(
              '/enterprise/verifications' + (editing ? '/' + editing.verificationId : ''),
              editing ? 'PATCH' : 'POST',
              editing ? { expectedVersion: editing.version, data } : data,
            );
          }
          if (creatingWithFiles) return;
          const body = JSON.stringify(data);
          if (!createAttemptRef.current || createAttemptRef.current.body !== body) {
            createAttemptRef.current = { body, key: newIdempotencyKey() };
          }
          const controller = new AbortController();
          createAbortRef.current = controller;
          setCreatingWithFiles(true);
          setCreateError('');
          let created: Verification;
          try {
            created = await api<Verification>('/enterprise/verifications', {
              method: 'POST',
              body,
              signal: controller.signal,
              headers: { 'X-Organization-Id': org, 'Idempotency-Key': createAttemptRef.current.key },
            });
            createAttemptRef.current = null;
          } catch (createErr) {
            if (!controller.signal.aborted) {
              const definitive = createErr instanceof ApiError && [400, 401, 403, 404, 409, 422].includes(createErr.status)
                && createErr.errorCode !== 'REQUEST_IN_PROGRESS';
              if (definitive) createAttemptRef.current = null;
              setCreateError(workflowError(createErr));setCreateFields(createErr instanceof ApiError?createErr.fieldErrors.map(field=>field.field):[]);
              setCreatingWithFiles(false);
            }
            return;
          }

          if (controller.signal.aborted) return;
          setRefresh(n => n + 1);
          const cleanIds: string[] = [];
          const pendingFiles: VerificationFile[] = [];
          let rejectedCount = 0;
          let failedUpload: VerificationEvidenceSeed['failed'] = null;

          for (const item of queuedFiles) {
            if (controller.signal.aborted) break;
            try {
              const uploaded = validateVerificationFile(
                await uploadVerificationFile(org, created.verificationId, item.file, item.key, controller.signal),
                created.verificationId,
              );
              if (uploaded.scanStatus === 'CLEAN') cleanIds.push(uploaded.fileId);
              else if (uploaded.scanStatus === 'PENDING') pendingFiles.push(uploaded);
              else rejectedCount++;
            } catch (uploadErr) {
              if (controller.signal.aborted) break;
              const definitive = uploadErr instanceof ApiError && [400, 401, 403, 404, 409, 413, 422].includes(uploadErr.status)
                && uploadErr.errorCode !== 'REQUEST_IN_PROGRESS';
              failedUpload = {
                file: item.file,
                key: definitive ? newIdempotencyKey() : item.key,
                message: verificationFileError(uploadErr),
                retryable: !definitive,
              };
              break;
            }
          }

          if (controller.signal.aborted) return;

          if (!failedUpload && !pendingFiles.length && rejectedCount === 0 && cleanIds.length === queuedFiles.length) {
            try {
              await api<Verification>('/enterprise/verifications/' + created.verificationId, {
                method: 'PATCH',
                signal: controller.signal,
                headers: { 'X-Organization-Id': org, 'Idempotency-Key': newIdempotencyKey() },
                body: JSON.stringify({ expectedVersion: created.version, data: { ...created.data, evidenceFileIds: cleanIds } }),
              });
              if (!controller.signal.aborted) {
                changed();
                window.dispatchEvent(new Event('cooperation-data-updated'));
              }
              return;
            } catch (patchErr) {
              if (controller.signal.aborted) return;
              setCreateError(workflowError(patchErr));setCreateFields(patchErr instanceof ApiError?patchErr.fieldErrors.map(field=>field.field):[]);
            }
          }

          const notice = pendingFiles.length
            ? 'Hồ sơ nháp đã được lưu. Hệ thống đang kiểm tra an toàn tài liệu vừa chọn.'
            : rejectedCount > 0
              ? 'Hồ sơ nháp đã được lưu, nhưng tài liệu chưa đạt kiểm tra an toàn nên chưa được gắn vào hồ sơ.'
              : '';
          setEvidenceHandoff({
            recordId: created.verificationId,
            initialFileIds: cleanIds,
            seed: { pending: pendingFiles, failed: failedUpload, notice },
          });
          setEditing(created);
          setCreatingWithFiles(false);
        }}
      />
    )}

    {total > 1 && <PagerNav page={page} totalPages={total} busy={action.busy || loading} onChange={setPage} ariaLabel="Phân trang xác minh" />}
  </section>;
}
