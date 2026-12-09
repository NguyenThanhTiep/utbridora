import {CohortCandidateIntake} from './CohortCandidateIntake';
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { api, ApiError, type Grant, type Me } from '../../../api';
import { EmptyState, Icon, LoadingState, Notice } from '../../../components';
import { academicTermDisplay, academicTermScopeLabel, type AcademicTermReference } from '../../../ui/academicTerms';
import { cohortInScope, groupInScope, usableAssignments } from '../access';
import { liveWorkspaceGateway, WorkspacePendingError, WorkspaceScopeError } from '../api';
import { formatEntityShort, formatGroupCode, formatUserLabel } from '../displayLabels';
import type { Cohort, ContextAssignment, InternshipGroup, WorkspaceAssignment, WorkspaceGateway } from '../types';
import '../styles.css';
import { TaskBoard } from './TaskBoard';
import { MentorInvitationForm } from './MentorInvitations';
import { HrCohortManagement, HrCreateCohort } from './HrCohortActions';
import { HrGroupManagement } from './HrGroupManagement';
import { HrCaseTracker } from './HrCaseTracker';
import { CohortManagement } from './CohortManagement';
import { readAll } from '../../cooperation/portal/data';
import { useWorkspaceLogo } from '../../cooperation/portal/workspaceLogo';
import '../../cooperation/portal/context-bar.css';

type ReadState<T> = { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error'; error: unknown };

function readSelection(key?: string) {
  if (!key) return null;
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function rememberSelection(key: string | undefined, id: string) {
  if (!key) return;
  try { sessionStorage.setItem(key, id); } catch { /* The current selection still works without storage. */ }
}

function cohortTitle(cohort: Cohort) {
  return cohort.name.replace(/^DEMO-[\w-]+\s+[-–—]\s+/i, '').trim() || 'Đợt thực tập';
}

function Failure({ error, retry }: { error: unknown; retry: () => void }) {
  const pending = error instanceof WorkspacePendingError;
  const denied = error instanceof ApiError && [403, 404].includes(error.status);
  const message = pending ? error.message : denied
    ? 'Bạn không còn quyền trong phạm vi này. Hãy tải lại phân công hoặc liên hệ người phụ trách.'
    : error instanceof WorkspaceScopeError ? error.message
    : 'Không thể tải dữ liệu thực tập. Vui lòng thử lại.';
  return <div className="internship-feedback">
    <EmptyState icon={pending ? 'clock' : denied ? 'lock' : 'alert'}
      title={pending ? 'Chờ tích hợp dữ liệu' : denied ? 'Không có quyền truy cập' : 'Chưa tải được dữ liệu'} description={message}>
      <button className="secondary" onClick={retry}><Icon name="refresh" size={16} />Thử lại</button>
    </EmptyState>
    {error instanceof ApiError && error.requestId && <p className="muted">Mã hỗ trợ: <code>{error.requestId}</code></p>}
  </div>;
}

type CaseTarget = { caseId: string; schoolOrgId: string; enterpriseOrgId: string; termId: string; contextAssignmentId?: string };
export type HrSection = 'overview' | 'cohorts' | 'groups' | 'mentors' | 'cases';
export function InternshipWorkspace({ me, grants, gateway = liveWorkspaceGateway, initialCase, section, onKindChange, onSectionChange, topbarTarget, accountMenu, pageTitle, headingRef, onOpenSentInvitations, selectedAssignmentId, onAssignmentChange, onRefreshAssignments }: {
  me: Me; grants: Grant[]; gateway?: WorkspaceGateway; initialCase?: CaseTarget; section?: HrSection;
  onKindChange?: (kind: 'HR' | 'MENTOR' | null) => void;
  onSectionChange?: (section: HrSection) => void;
  topbarTarget?: HTMLElement | null;
  accountMenu?: ReactNode;
  pageTitle?: string;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  onOpenSentInvitations?: () => void;
  selectedAssignmentId?: string;
  onAssignmentChange?: (id:string)=>void;
  onRefreshAssignments?: ()=>void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ReadState<ContextAssignment[]>>({ status: 'loading' });
  const [selectedId, setSelectedId] = useState('');
  const [now, setNow] = useState(Date.now);
  const selectionKey = gateway === liveWorkspaceGateway && !initialCase ? 'utbridora-internship:' + me.userId : undefined;
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' }); setSelectedId('');
    void gateway.readAssignments(controller.signal).then(value => {
      if (!controller.signal.aborted) {
        const loadedAt = Date.now();
        setNow(loadedAt); setState({ status: 'ready', value });
        const available = usableAssignments(value, me, grants, loadedAt);
        if (initialCase) {
          setSelectedId(available.find(a =>
            (!initialCase.contextAssignmentId || a.id === initialCase.contextAssignmentId)
            && a.scope.schoolOrgId === initialCase.schoolOrgId && a.scope.enterpriseOrgId === initialCase.enterpriseOrgId
            && a.scope.termId === initialCase.termId)?.id || '');
        } else {
          const remembered = readSelection(selectionKey);
          const valid = remembered === '' || available.some(item => item.id === remembered);
          setSelectedId(valid ? remembered ?? '' : available.length === 1 ? available[0].id : '');
        }
      }
    }).catch(error => { if (!controller.signal.aborted) setState({ status: 'error', error }); });
    return () => controller.abort();
  }, [gateway, me.userId, attempt, initialCase, grants, selectionKey]);
  // Expiry invalidates the displayed group without waiting for another click.
  useEffect(() => {
    if (state.status !== 'ready') return;
    const next = state.value.flatMap(item => [Date.parse(item.validFrom), Date.parse(item.validUntil)])
      .filter(time => Number.isFinite(time) && time > now).sort((a, b) => a - b)[0];
    if (!next) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(next - Date.now() + 1, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [state, now]);
  const assignments = state.status === 'ready' ? usableAssignments(state.value, me, grants, now) : [];
  const selected = assignments.find(item => item.id === (selectedAssignmentId ?? selectedId));
  const organizationLogo = useWorkspaceLogo(gateway === liveWorkspaceGateway ? selected?.scope.enterpriseOrgId ?? undefined : undefined, attempt);
  const organizationIds = [...new Set(assignments.flatMap(item =>
    [item.scope.enterpriseOrgId, item.scope.schoolOrgId].filter((id): id is string => !!id)))].sort();
  const organizationKey = `${me.userId}:${organizationIds.join(',')}`;
  const [organizationState, setOrganizationState] = useState<{ key: string; names: Record<string, string> }>({ key: '', names: {} });
  useEffect(() => {
    if (gateway !== liveWorkspaceGateway || organizationIds.length === 0) return;
    const controller = new AbortController();
    void api<{ id: string; name: string }[]>('/cooperation/organizations', { signal: controller.signal })
      .then(rows => {
        if (!controller.signal.aborted) setOrganizationState({ key: organizationKey, names: Object.fromEntries(
          rows.filter(row => organizationIds.includes(row.id) && row.name?.trim()).map(row => [row.id, row.name])) });
      }).catch(() => {
        if (!controller.signal.aborted) setOrganizationState({ key: organizationKey, names: {} });
      });
    return () => controller.abort();
  }, [gateway, organizationKey]);
  const organizationNames = organizationState.key === organizationKey ? organizationState.names : {};
  const scopePairsKey = assignments.map(item => `${item.scope.enterpriseOrgId || ''}:${item.scope.schoolOrgId || ''}`).sort().join('|');
  const [scopeState, setScopeState] = useState<{ key: string; schools: Record<string, string>; terms: Record<string, string> }>({ key: '', schools: {}, terms: {} });
  useEffect(() => {
    if (gateway !== liveWorkspaceGateway || !assignments.length) return;
    const controller = new AbortController();
    const enterprises = [...new Set(assignments.map(item => item.scope.enterpriseOrgId).filter((v): v is string => !!v))];
    const pairs = [...new Map(assignments.filter(item => item.scope.enterpriseOrgId && item.scope.schoolOrgId)
      .map(item => [`${item.scope.enterpriseOrgId}:${item.scope.schoolOrgId}`, { enterpriseId: item.scope.enterpriseOrgId!, schoolId: item.scope.schoolOrgId! }])).values()];
    void Promise.all([
      Promise.allSettled(enterprises.map(enterpriseId => readAll<{ schoolOrgId: string; name: string }>(enterpriseId, '/enterprise/demand-references/schools', controller.signal))),
      Promise.allSettled(pairs.map(pair => readAll<AcademicTermReference & { termId: string }>(pair.enterpriseId,
        '/enterprise/demand-references/terms?' + new URLSearchParams({ schoolOrgId: pair.schoolId }), controller.signal))),
    ]).then(([schoolsResults, termsResults]) => {
      if (controller.signal.aborted) return;
      const schools: Record<string, string> = {};
      schoolsResults.forEach(result => {
        if (result.status === 'fulfilled') result.value.forEach(item => { if (item.schoolOrgId && item.name) schools[item.schoolOrgId] = item.name; });
      });
      const terms: Record<string, string> = {};
      termsResults.forEach(result => {
        if (result.status === 'fulfilled') result.value.forEach(item => {
          if (!item.termId) return;
          const termName = academicTermDisplay(item).name;
          terms[item.termId] = termName !== item.termCode && item.startDate && item.endDate ? termName : academicTermScopeLabel(item.termCode);
        });
      });
      setScopeState({ key: scopePairsKey, schools, terms });
    });
    return () => controller.abort();
  }, [gateway, scopePairsKey]);
  const scopeMaps: Pick<typeof scopeState, 'schools' | 'terms'> = scopeState.key === scopePairsKey
    ? scopeState : { schools: {}, terms: {} };
  const schoolNameFor = (schoolOrgId?: string) => (schoolOrgId && (scopeMaps.schools[schoolOrgId] || organizationNames[schoolOrgId])) || '';
  const termNameFor = (termId?: string) => (termId && scopeMaps.terms[termId]) || '';
  const optionLabel = (item: WorkspaceAssignment) => {
    const role = item.kind === 'HR' ? 'Nhân sự' : 'Người hướng dẫn';
    const enterprise = item.scope.enterpriseOrgId ? organizationNames[item.scope.enterpriseOrgId] || 'Doanh nghiệp' : 'Chưa xác định doanh nghiệp';
    const school = schoolNameFor(item.scope.schoolOrgId) || 'Trường tiếp nhận';
    const term = termNameFor(item.scope.termId);
    const hasDuplicateTerm = assignments.some(other => other.id !== item.id && other.kind === item.kind
      && other.scope.enterpriseOrgId === item.scope.enterpriseOrgId && other.scope.schoolOrgId === item.scope.schoolOrgId
      && other.scope.termId !== item.scope.termId);
    return [role, enterprise, school, term || (hasDuplicateTerm ? 'Kỳ ' + formatEntityShort(item.scope.termId) : ''),
      item.scope.groupId ? 'Nhóm ' + formatEntityShort(item.scope.groupId) : ''].filter(Boolean).join(' · ');
  };
  useEffect(() => { onKindChange?.(selected?.kind || null); }, [selected?.kind]);
  const refresh = () => {onRefreshAssignments?.();setSelectedId(''); onRefreshAssignments?.(); setState({ status: 'loading' }); setAttempt(value => value + 1); };

  const contextBar = <section className="portal-context-bar t3-context-bar t3-chrome-bar" aria-label="Phạm vi thực tập">
      <div className="t3-chrome-head">
        <div className="t3-chrome-heading">
          <span className="t3-chrome-eyebrow">KHÔNG GIAN THỰC TẬP</span>
          <h1 ref={headingRef} tabIndex={-1} className="t3-chrome-title">{pageTitle || 'Không gian thực tập'}</h1>
        </div>
        <div className="portal-context-actions t3-context-actions">
          <button type="button" className="secondary" disabled={state.status === 'loading'} onClick={refresh}>
            <Icon name="refresh" size={16} />Tải lại phân công</button>
          {accountMenu || <span className="portal-role"><span>{selected?.kind === 'HR' ? 'HR' : selected?.kind === 'MENTOR' ? 'MT' : 'T3'}</span>
            {selected?.kind === 'HR' ? 'Nhân sự' : selected?.kind === 'MENTOR' ? 'Người hướng dẫn' : 'Thực tập'}</span>}
        </div>
      </div>
      <div className="t3-chrome-body">
        <div className="portal-organization-field"><span className={'portal-organization-icon' + (organizationLogo ? ' has-logo' : '')}>
          {organizationLogo ? <img className="portal-organization-logo" src={organizationLogo} alt="" /> : <Icon name="briefcase" size={22} />}
        </span>
          <div className="portal-context-select">
            <label htmlFor="internship-assignment" className="t3-select-kicker">Phân công đang làm việc</label>
            <select id="internship-assignment" title={selected ? optionLabel(selected) : undefined} value={selected?.id || ''} disabled={state.status !== 'ready' || !assignments.length}
              onChange={event => {
                const id = event.target.value;
                setSelectedId(id);
                rememberSelection(selectionKey, id);
              }}>
              <option value="">{state.status === 'loading' ? 'Đang tải phân công…' : 'Chọn phân công…'}</option>
              {assignments.map(item => <option key={item.id} value={item.id}>{optionLabel(item)}</option>)}
            </select></div></div>
        <div className="notification-scope t3-context-scope"><div className="notification-scope-fields">
          <div className="t3-context-school-pill" title="Trường tiếp nhận"><span className="t3-context-value">
            {selected ? schoolNameFor(selected.scope.schoolOrgId) || 'Chưa có tên trường' : 'Chưa chọn trường'}</span></div>
          <div className="t3-context-term-pill" title="Kỳ thực tập">
            <span className="t3-term-icon" aria-hidden="true"><Icon name="calendar" size={18} /></span>
            <span className="t3-context-value">{selected ? termNameFor(selected.scope.termId) || 'Chưa có tên kỳ' : 'Chưa chọn kỳ'}</span>
          </div>
        </div></div>
      </div>
      {state.status === 'loading' ? <div className="t3-context-feedback"><LoadingState label="Đang xác nhận phân công…" /></div>
        : state.status === 'error' ? <div className="t3-context-feedback"><Failure error={state.error} retry={refresh} /></div>
        : assignments.length === 0 ? <div className="t3-context-feedback"><EmptyState icon="lock" title="Chưa có phân công phù hợp"
          description="Bạn cần phân công HR hoặc Mentor còn hiệu lực và quyền xem trong đúng phạm vi. Liên hệ người phụ trách để kiểm tra." /></div>
        : !selected ? <p className="t3-context-feedback muted">Chọn phân công để xem dữ liệu thực tập trong đúng phạm vi.</p> : null}
    </section>;
  return <div className="internship-workspace stack">
    {topbarTarget === undefined ? contextBar : topbarTarget ? createPortal(contextBar, topbarTarget) : null}
    {selected && <AssignmentWorkspace key={selected.id + ':' + selected.version + ':' + attempt}
      assignment={selected} gateway={gateway} reset={refresh} initialCaseId={initialCase?.caseId} onSectionChange={onSectionChange}
      onOpenSentInvitations={onOpenSentInvitations}
      selectionKey={selectionKey ? selectionKey + ':cohort:' + selected.id : undefined}
      scopeSummary={[schoolNameFor(selected.scope.schoolOrgId), termNameFor(selected.scope.termId)].filter(Boolean).join(' · ')}
      section={selected.kind === 'HR' ? section || 'all' : 'all'} />}
  </div>;
}

function AssignmentWorkspace({ assignment, gateway, reset, initialCaseId, section, onSectionChange, selectionKey, scopeSummary, onOpenSentInvitations }: {
  assignment: WorkspaceAssignment; gateway: WorkspaceGateway; reset: () => void; initialCaseId?: string;
  section: HrSection | 'all'; onSectionChange?: (section: HrSection) => void; selectionKey?: string; scopeSummary?: string;
  onOpenSentInvitations?: () => void;
}) {
  const [state, setState] = useState<ReadState<Cohort[]>>({ status: 'loading' });
  const [cohortId, setCohortId] = useState(() => readSelection(selectionKey) ?? '');
  const [reload, setReload] = useState(0);
  const [createOpen, setCreateOpen] = useState<boolean | null>(null);
  const [intake,setIntake]=useState<'file'|'manual'|'candidates'>('candidates');
  const [cohortQuery, setCohortQuery] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void gateway.readCohorts(assignment, controller.signal).then(async value => {
      if (controller.signal.aborted) return;
      if (value.some(cohort => !cohortInScope(cohort, assignment))) throw new WorkspaceScopeError();
      setState({ status: 'ready', value });
      setCohortId(current => value.some(cohort => cohort.cohortId === current) ? current
        : !initialCaseId && section !== 'cohorts' && value.length > 0 ? value[0].cohortId : '');
      if (initialCaseId) {
        for (const cohort of value) {
          const groups = await gateway.readGroups(assignment, cohort, controller.signal);
          if (controller.signal.aborted) return;
          if (groups.some(group => groupInScope(group, cohort, assignment) && group.caseIds.includes(initialCaseId))) {setCohortId(cohort.cohortId);break;}
        }
      }
    }).catch(error => { if (!controller.signal.aborted) setState({ status: 'error', error }); });
    return () => controller.abort();
  }, [assignment, gateway, initialCaseId, reload]);
  const cohort = state.status === 'ready' ? state.value.find(item => item.cohortId === cohortId) : undefined;
  const visibleCohorts = state.status === 'ready' ? state.value.filter(item =>
    (item.name + ' ' + item.code).toLocaleLowerCase('vi').includes(cohortQuery.trim().toLocaleLowerCase('vi'))) : [];
  const showCreate = createOpen ?? (state.status === 'ready' && state.value.length === 0);
  function selectCohort(id: string) {
    setCohortId(id);
    rememberSelection(selectionKey, id);
    if (id && section === 'cohorts') {
      window.requestAnimationFrame(() => {
        document.getElementById('hr-cohort-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  const cohortActions = cohort && gateway === liveWorkspaceGateway && assignment.kind === 'HR' &&
    (section === 'all' || section === 'cohorts' || section === 'groups') && <HrCohortManagement
      key={cohort.cohortId} assignment={assignment} cohort={cohort} section={section}
      changed={() => setReload(value => value + 1)} denied={reset}
      versionChanged={version => setState(previous => previous.status === 'ready'
        ? {...previous,value:previous.value.map(item=>item.cohortId===cohort.cohortId?{...item,version}:item)}:previous)} />;
  const scopeFields = <>
      {section !== 'overview' && section !== 'groups' && assignment.kind === 'MENTOR' && <strong className="internship-role">KHÔNG GIAN MENTOR</strong>}
    {state.status === 'loading' ? <LoadingState label="Đang tải đợt thực tập…" />
      : state.status === 'error' ? <Failure error={state.error} retry={reset} />
      : state.value.length === 0 ? <EmptyState icon="calendar" title="Chưa có đợt thực tập" description="Chưa có đợt thực tập trong phạm vi phân công này." />
      : <div className="internship-context"><label htmlFor="internship-cohort">Đợt thực tập</label>
        <select id="internship-cohort" value={cohortId} onChange={event => selectCohort(event.target.value)}>
          <option value="">Chọn đợt thực tập…</option>
          {state.value.map(item => <option key={item.cohortId} value={item.cohortId}>
            {section === 'overview' || section === 'groups' ? cohortTitle(item) : `${item.code} — ${item.name}`}
          </option>)}
        </select></div>}
      {section !== 'cohorts' && state.status === 'ready' && state.value.length > 0 && !cohort && <span className="t3-scope-summary">
        {`${state.value.length} đợt khả dụng`}
      </span>}
      {section === 'cohorts' && state.status === 'ready' && <>
        <label>Tìm đợt thực tập<input type="search" placeholder="Tên hoặc mã đợt" value={cohortQuery} onChange={e => setCohortQuery(e.target.value)} /></label>
        {gateway === liveWorkspaceGateway && <button type="button" aria-expanded={showCreate} aria-controls="hr-create-cohort"
          onClick={() => setCreateOpen(true)}>+ Tạo đợt thực tập</button>}
      </>}
  </>;
  const hrJourney = assignment.kind === 'HR' && (section === 'cohorts' || section === 'groups') && state.status === 'ready' && (
    <ol className="t3-hr-journey" aria-label="Trình tự tổ chức đợt và chia nhóm">
      <li className={state.value.length > 0 ? 'is-done' : 'is-current'}>
        <span>{state.value.length > 0 ? '✓' : '1'}</span>
        <div><strong>Tạo đợt thực tập</strong><small>{state.value.length > 0 ? `Đã có ${state.value.length} đợt` : 'Bấm «+ Tạo đợt thực tập» để bắt đầu'}</small></div>
      </li>
      <li className={section === 'groups' ? 'is-done' : cohort ? 'is-current' : 'is-upcoming'}>
        <span>{section === 'groups' ? '✓' : '2'}</span>
        <div><strong>Nhận hồ sơ tiếp nhận vào đợt</strong><small>{cohort ? `Đợt đang chọn: ${cohort.code}` : 'Chọn 1 đợt để nhập danh sách tiếp nhận'}</small></div>
      </li>
      <li className={section === 'groups' ? 'is-current' : 'is-upcoming'}>
        <span>3</span>
        <div><strong>Xem trước & xác nhận chia nhóm</strong><small>{section === 'groups' ? 'Nhập sĩ số mỗi nhóm ở thanh bên dưới' : 'Chuyển sang Nhóm thực tập sau khi nhận hồ sơ'}</small></div>
      </li>
    </ol>
  );
  const groupToolbar = cohort && (section === 'groups' || section === 'mentors');
  return <div className="hr-workspace">
    {hrJourney}
    {!groupToolbar && <section className={'hr-workspace-context t3-scope-toolbar' + (section === 'overview' ? ' hr-overview-scope' : '')}
      aria-label="Phạm vi đợt thực tập">{scopeFields}</section>}
    {gateway === liveWorkspaceGateway && assignment.kind === 'HR' && (section === 'all'
      || section === 'cohorts' && showCreate) &&
      <div id="hr-create-cohort"><HrCreateCohort close={section === 'cohorts' ? () => setCreateOpen(false) : undefined} scopeSummary={scopeSummary} assignment={assignment} created={value => {
      setState(previous => previous.status === 'ready' ? { status: 'ready', value: [...previous.value, value] } : previous);
      selectCohort(value.cohortId);
      setCreateOpen(false);
    }} /></div>}
    {assignment.kind === 'HR' && section === 'cohorts' && state.status === 'ready' && <section className="panel stack hr-cohort-directory">
      <div className="t3-card-heading"><h3>Danh sách đợt thực tập</h3><span className="muted">{state.value.length} đợt thực tập</span></div>
      {state.value.length > 0 && <div className="t3-table-scroll t3-cohort-scroll"><table><thead><tr>
        <th>Tên đợt</th><th>Mã đợt</th><th>Trạng thái</th><th>Thao tác</th>
      </tr></thead><tbody>{visibleCohorts.map(item => <tr key={item.cohortId} className={item.cohortId === cohortId ? 'is-active-row' : undefined}>
        <th scope="row">{item.name}</th><td><span className="t3-code-pill">{item.code}</span></td>
        <td><span className="t3-status-pill" data-tone={item.cohortId === cohortId ? 'teal' : 'neutral'}>{item.cohortId === cohortId ? 'Đang xem' : 'Chưa chọn'}</span></td>
        <td><button className="secondary" aria-pressed={item.cohortId === cohortId} onClick={() => selectCohort(item.cohortId)}>Xem chi tiết →</button></td>
      </tr>)}</tbody></table>{visibleCohorts.length === 0 && <p>Không tìm thấy đợt phù hợp.</p>}</div>}
      {state.value.length === 0 && <EmptyState icon="calendar" title="Chưa có đợt trong phạm vi này." description="Tạo đợt đầu tiên để bắt đầu." />}
    </section>}
    {assignment.kind === 'HR' && section === 'overview' && state.status === 'ready' && <section className="hr-overview">
      {cohort ? <GroupWorkspace key={cohort.cohortId + ':' + cohort.version} assignment={assignment} cohort={cohort}
        gateway={gateway} reset={reset} section="overview" cohortCount={state.value.length} navigate={onSectionChange} />
        : <HrOverviewMetrics cohortCount={state.value.length} navigate={onSectionChange} />}
    </section>}
    {section === 'all' && cohortActions}
    {gateway === liveWorkspaceGateway && assignment.kind === 'HR' && cohort && section === 'cohorts' &&
      <section className="panel stack t3-intake-methods">
        <div className="t3-card-heading">
          <div>
            <h3>Nhận hồ sơ tiếp nhận từ danh sách</h3>
            <p className="muted">Đợt đang chọn: <strong>{cohort.code} — {cohort.name}</strong></p>
          </div>
          {onSectionChange && <button type="button" className="secondary" onClick={() => onSectionChange('groups')}>Sang Nhóm thực tập để chia nhóm →</button>}
        </div>
        <div className="button-row" aria-label="Cách tiếp nhận">
          <button className="secondary" aria-pressed={intake === 'candidates'} onClick={() => setIntake('candidates')}>Chọn sinh viên đã được duyệt</button>
          <button className="secondary" aria-pressed={intake === 'file'} onClick={() => setIntake('file')}>Tải tệp CSV/XLSX</button>
          <button className="secondary" aria-pressed={intake === 'manual'} onClick={() => setIntake('manual')}>Nhập danh sách mã tiếp nhận</button>
        </div>
        <div hidden={intake !== 'candidates'}><CohortCandidateIntake assignment={assignment} cohort={cohort} changed={() => setReload(value => value + 1)} denied={reset}/></div>
        <div hidden={intake !== 'file'}><CohortManagement key={cohort.cohortId + ':' + cohort.version} assignment={assignment} cohort={cohort}
          changed={() => setReload(value => value + 1)} denied={reset} fileImportOnly /></div>
        <div hidden={intake !== 'manual'}>{cohortActions}</div>
      </section>}
    {cohort && section !== 'cohorts' && section !== 'overview' && <GroupWorkspace key={cohort.cohortId + ':' + cohort.version}
      assignment={assignment} cohort={cohort} gateway={gateway} reset={reset} initialCaseId={initialCaseId} section={section} navigate={onSectionChange} scopeFields={groupToolbar ? scopeFields : null} groupActions={section === 'groups' ? cohortActions : null} />}
    {!cohort && state.status === 'ready' && state.value.length > 0 && section !== 'cohorts' &&
      <p className="hr-step-hint">Chọn một đợt thực tập ở trên để tiếp tục.</p>}
  </div>;
}

function HrOverviewMetrics({ cohortCount, groups, navigate }: {
  cohortCount: number; groups?: InternshipGroup[]; navigate?: (section: HrSection) => void;
}) {
  const metrics = [
    { label: 'Đợt thực tập', count: cohortCount, sub: 'Trong phạm vi phân công', target: 'cohorts', link: 'Quản lý đợt' },
    { label: 'Nhóm thực tập', count: groups?.length, sub: 'Trong đợt đang xem', target: 'groups', link: 'Xem nhóm' },
    { label: 'Hồ sơ đã xếp nhóm', count: groups && new Set(groups.flatMap(g => g.caseIds)).size, sub: 'Đã phân công vào nhóm', target: 'groups', link: 'Chi tiết nhóm' },
    { label: 'Người hướng dẫn', count: groups && new Set(groups.flatMap(g => g.mentorUserIds)).size, sub: 'Đã được phân công', target: 'mentors', link: 'Xem danh sách' },
  ] as const;
  const unassigned = groups?.filter(g => !g.mentorUserIds.length).length;
  const priorities: [string, string, HrSection][] = [
    [cohortCount ? 'Chọn đợt để quản lý tiếp nhận' : 'Tạo đợt thực tập đầu tiên', cohortCount ? 'Theo dõi danh sách đợt và hạn tiếp nhận' : 'Khởi tạo đợt thực tập theo trường và kỳ', 'cohorts'],
    ...(cohortCount ? [['Nhận hồ sơ tiếp nhận vào đợt', 'Nhập danh sách CSV/XLSX hoặc dán mã tiếp nhận', 'cohorts'] as [string, string, HrSection]] : []),
    ...(groups ? [['Xem hồ sơ và phương án chia nhóm', `${groups.length} nhóm trong đợt đang chọn`, 'groups'] as [string, string, HrSection]] : []),
    ...(unassigned ? [[unassigned + ' nhóm cần người hướng dẫn', 'Mời người phụ trách cho các nhóm chưa phân công', 'mentors'] as [string, string, HrSection]] : []),
  ];
  return <><dl className="hr-kpi-grid">{metrics.map(metric => <div key={metric.label} className="hr-kpi-card">
    <dt><span>{metric.label}</span></dt>
    <dd className="t3-kpi-value">{metric.count ?? '—'}</dd>
    <div className="t3-kpi-footer"><small>{metric.sub}</small>{navigate && <button className="text-button" onClick={() => navigate(metric.target)}>{metric.link} →</button>}</div>
  </div>)}</dl>
  {navigate && <div className="t3-overview-columns"><section className="panel stack">
    <div className="t3-card-heading"><h3>Công việc cần theo dõi</h3></div>
    <ul className="t3-priorities">{priorities.map(([title, sub, target]) => <li key={title}>
      <div><strong>{title}</strong><span>{sub}</span></div>
      <button className="text-button" aria-label={'Xem: ' + title} onClick={() => navigate(target)}>Xem<Icon name="chevron-right" size={14} /></button></li>)}</ul>
  </section><nav className="panel stack t3-quick-actions" aria-label="Thao tác nhanh"><h3>Thao tác nhanh</h3>
    <button className="t3-quick-action is-primary" onClick={() => navigate('cohorts')}><span>Quản lý đợt thực tập</span><Icon name="chevron-right" size={16} /></button>
    <button className="secondary t3-quick-action" onClick={() => navigate('groups')}><span>Phân nhóm thực tập</span><Icon name="chevron-right" size={16} /></button>
    <button className="secondary t3-quick-action" onClick={() => navigate('mentors')}><span>Mời người hướng dẫn</span><Icon name="chevron-right" size={16} /></button>
    <button className="secondary t3-quick-action" onClick={() => navigate('cases')}><span>Theo dõi hồ sơ thực tập</span><Icon name="chevron-right" size={16} /></button>
  </nav></div>}</>;
}

function GroupWorkspace({ assignment, cohort, gateway, reset, initialCaseId, section, cohortCount, navigate, groupActions, scopeFields, onOpenSentInvitations }: {
  assignment: WorkspaceAssignment; cohort: Cohort; gateway: WorkspaceGateway; reset: () => void;
  initialCaseId?: string; section: HrSection | 'all'; cohortCount?: number; navigate?: (section: HrSection) => void; groupActions?: ReactNode; scopeFields?: ReactNode;
  onOpenSentInvitations?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<ReadState<InternshipGroup[]>>({ status: 'loading' });
  const [groupId, setGroupId] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void gateway.readGroups(assignment, cohort, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.some(group => !groupInScope(group, cohort, assignment))) throw new WorkspaceScopeError();
      setState({ status: 'ready', value });
      setGroupId(current => value.some(group => group.groupId === current) ? current
        : initialCaseId ? value.find(group => group.caseIds.includes(initialCaseId))?.groupId || '' : '');
    }).catch(error => { if (!controller.signal.aborted) setState({ status: 'error', error }); });
    return () => controller.abort();
  }, [assignment, cohort, gateway, initialCaseId, reload]);
  const selected = state.status === 'ready' ? state.value.find(item => item.groupId === groupId) : undefined;
  if (section === 'overview' && cohortCount !== undefined) {
    return <><HrOverviewMetrics navigate={navigate} cohortCount={cohortCount} groups={state.status === 'ready' ? state.value : undefined} />
      {state.status === 'loading' && <LoadingState label="Đang tải nhóm được phân công…" />}
      {state.status === 'error' && <Failure error={state.error} retry={reset} />}</>;
  }
  if (section === 'cases') {
    if (state.status === 'loading') return <LoadingState label="Đang tải nhóm được phân công…" />;
    if (state.status === 'error') return <Failure error={state.error} retry={reset} />;
    return <HrCaseTracker assignment={assignment} groups={state.value} />;
  }
  const groupLabels = new Map(state.status === 'ready' ? state.value.map((item, index) => [
    item.groupId, section === 'groups' && /^G-[0-9a-f-]{12,}$/i.test(item.code) ? `Nhóm ${index + 1}` : 'Nhóm ' + formatGroupCode(item.code),
  ]) : []);
  const search = query.trim().toLocaleLowerCase('vi');
  const visibleGroups = state.status === 'ready' ? state.value.filter(item =>
    [item.code, groupLabels.get(item.groupId)].some(value => value?.toLocaleLowerCase('vi').includes(search))) : [];
  return <div className={'internship-groups' + (section === 'groups' ? ' t3-group-page' : '')}>
    {(scopeFields || !selected && state.status === 'ready' && state.value.length > 0) &&
      <section className="hr-workspace-context t3-scope-toolbar t3-group-toolbar" aria-label="Phạm vi nhóm thực tập">
        {scopeFields}
        {!selected && state.status === 'ready' && state.value.length > 0 && <label>Tìm nhóm thực tập<input type="search" value={query}
          onChange={e => setQuery(e.target.value)} placeholder="Tên hoặc mã nhóm" /></label>}
        {!selected && groupActions}
      </section>}
    {state.status === 'ready' && assignment.kind === 'HR' && (section === 'overview' || section === 'all') && <section className="panel stack hr-overview-metrics">
      <h3>Tổng quan đợt {cohort.code}</h3>
      <dl className="internship-facts">
        <div><dt>Nhóm hiện có</dt><dd>{state.value.length}</dd></div>
        <div><dt>Hồ sơ đã xếp nhóm</dt><dd>{new Set(state.value.flatMap(group => group.caseIds)).size}</dd></div>
        <div><dt>Mentor đang được phân công</dt><dd>{new Set(state.value.flatMap(group => group.mentorUserIds)).size}</dd></div>
      </dl>
      <p className="muted">Số hồ sơ đã xếp nhóm lấy từ các nhóm trong phạm vi; chưa tính hồ sơ đang chờ chia nhóm.</p>
    </section>}
    {section === 'overview' ? null : state.status === 'loading' ? <LoadingState label="Đang tải nhóm được phân công…" />
      : state.status === 'error' ? <Failure error={state.error} retry={reset} />
      : state.value.length === 0 ? (assignment.kind === 'HR' && section === 'groups'
        ? <EmptyState icon="users" title="Chưa có nhóm thực tập trong đợt này"
            description={`Đợt đang chọn: ${cohort.code} — ${cohort.name}. Nhập «Số hồ sơ mỗi nhóm» ở thanh trên rồi bấm «Xem trước nhóm» → «Xác nhận chia nhóm». Nếu đợt chưa có hồ sơ tiếp nhận, hãy quay lại mục Đợt thực tập để nhận hồ sơ trước.`}>
            {navigate && <button type="button" className="secondary" onClick={() => navigate('cohorts')}>Về Đợt thực tập để nhận hồ sơ</button>}
          </EmptyState>
        : <EmptyState icon="users" title="Chưa có nhóm được phân công" description="Nhóm sẽ xuất hiện sau khi người phụ trách hoàn tất phân công." />)
      : selected ? <div className="internship-group-detail">
        <header className="t3-group-banner"><button className="text-button" onClick={() => setGroupId('')}><Icon name="arrow-left" size={16} />Về danh sách nhóm</button>
        <div className="t3-group-title"><h3 title={selected.code}>{groupLabels.get(selected.groupId)}</h3><small>{cohortTitle(cohort)}</small></div>
        <dl className="internship-facts"><div><dt><Icon name="briefcase" size={16} />Hồ sơ thực tập</dt><dd>{selected.caseIds.length}</dd></div>
          <div><dt><Icon name="users" size={16} />Người hướng dẫn</dt><dd>{new Set(selected.mentorUserIds).size}</dd></div></dl>
        {section === 'mentors' && selected.mentorUserIds.length > 0 && <div className="t3-group-banner-mentors">
          <span className="t3-group-mentors-label">Mentor phụ trách</span>
          <ul className="t3-case-chips" aria-label="Mentor trong nhóm">
            {[...new Set(selected.mentorUserIds)].map(id => <li key={id} title={id}><Icon name="user" size={14} /><span>{formatUserLabel(id, assignment.userId, 'Mentor')}</span></li>)}
          </ul>
        </div>}</header>
        {section !== 'mentors' && !(gateway === liveWorkspaceGateway && assignment.kind === 'HR') &&
          (gateway === liveWorkspaceGateway && assignment.kind === 'MENTOR'
            ? <details className="t3-member-disclosure"><summary>Hồ sơ trong nhóm ({selected.caseIds.length})</summary><GroupMembers group={selected} /></details>
            : <section className="panel stack"><h4>Hồ sơ trong nhóm</h4><GroupMembers group={selected} /></section>)}
        {gateway === liveWorkspaceGateway && assignment.kind === 'HR' && section !== 'mentors' &&
          <HrGroupManagement key={selected.groupId} assignment={assignment} group={selected}
            groups={state.value} groupLabels={groupLabels} changed={() => setReload(value => value + 1)} />}
        {gateway === liveWorkspaceGateway && (section === 'all' || section === 'groups') && <TaskBoard initialView={assignment.kind === 'MENTOR' ? 'overview' : 'board'} assignment={assignment} group={selected} />}
        {gateway === liveWorkspaceGateway && assignment.kind === 'HR' && (section === 'mentors' || section === 'all') &&
          <MentorInvitationForm key={selected.groupId} assignment={assignment} group={selected} groups={state.value} onOpenSentInvitations={onOpenSentInvitations} />}
      </div>
      : <><div className="t3-active-cohort-bar" role="status">
          <span>Đợt đang chọn: <strong>{cohort.code} — {cohort.name}</strong></span>
          <span className="t3-active-cohort-stats">
            <span className="internship-group-count">{state.value.length} nhóm trong phạm vi đã chọn</span>
            <span>·</span>
            <strong>{new Set(state.value.flatMap(g => g.caseIds)).size} hồ sơ thực tập đã xếp nhóm</strong>
          </span>
        </div>
        {visibleGroups.length === 0 && <p>Không tìm thấy nhóm phù hợp.</p>}
        {section === 'mentors' ? <div className="t3-table-scroll"><table><thead><tr>
          <th>Nhóm</th><th>Hồ sơ</th><th>Mentor phụ trách</th><th>Trạng thái</th><th>Thao tác</th>
        </tr></thead><tbody>{visibleGroups.map(group => <tr key={group.groupId}>
          <th scope="row" title={group.code}>{formatGroupCode(group.code)}</th><td>{group.caseIds.length}</td>
          <td>{[...new Set(group.mentorUserIds)].map(id => <span className="t3-code-pill" key={id} title={id}>{formatEntityShort(id, 'Mentor #')}</span>)}{!group.mentorUserIds.length && <span className="muted">Chưa gán</span>}</td>
          <td><span className="t3-status-pill" data-tone={group.mentorUserIds.length ? 'teal' : 'amber'}>{group.mentorUserIds.length ? 'Đã phân công' : 'Chờ phân công'}</span></td>
          <td><button className="secondary" aria-label={'Xem nhóm ' + group.code} onClick={() => setGroupId(group.groupId)}>Xem nhóm →</button></td>
        </tr>)}</tbody></table></div> : <div className={section === 'groups' ? 't3-group-rows' : 'internship-group-grid'}>{visibleGroups.map(group => <article className="internship-group-card" key={group.groupId}>
          <div className="t3-group-card-head"><span className="internship-group-icon"><Icon name="users" size={20} /></span><div><h3 title={group.code}>{groupLabels.get(group.groupId)}</h3><small className="muted">{cohortTitle(cohort)}</small></div></div>
          <p className="t3-group-counts"><span className="t3-status-pill" data-tone="teal">{group.caseIds.length} hồ sơ</span><span className="t3-status-pill" data-tone={group.mentorUserIds.length ? 'blue' : 'amber'}>{group.mentorUserIds.length ? `${new Set(group.mentorUserIds).size} người hướng dẫn` : 'Chưa có người hướng dẫn'}</span></p>
          <div className="t3-group-card-foot"><button className="secondary" onClick={() => setGroupId(group.groupId)}
            aria-label={'Xem nhóm ' + (groupLabels.get(group.groupId)?.slice(5) ?? formatGroupCode(group.code))}>Xem nhóm<Icon name="arrow-right" size={16} /></button></div>
        </article>)}</div>}</>}
  </div>;
}

function GroupMembers({ group }: { group: InternshipGroup }) {
  return group.caseIds.length
    ? <ul className="t3-case-chips">{group.caseIds.map(id => <li key={id}><Icon name="user" size={14}/><code>{id}</code></li>)}</ul>
    : <p className="muted">Nhóm chưa có hồ sơ.</p>;
}
