import {CohortCandidateIntake} from './CohortCandidateIntake';
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useWorkspacePageVisible } from '../../../routing/BrowserRouting';
import { api, ApiError, type Grant, type Me } from '../../../api';
import { EmptyState, Icon, LoadingState, Notice } from '../../../components';
import { academicTermDisplay, academicTermScopeLabel, type AcademicTermReference } from '../../../ui/academicTerms';
import { cohortInScope, groupInScope, usableAssignments } from '../access';
import { liveWorkspaceGateway, WorkspacePendingError, WorkspaceScopeError } from '../api';
import { formatEntityShort, formatGroupTitle, formatUserLabel } from '../displayLabels';
import type { Cohort, ContextAssignment, InternshipGroup, WorkspaceAssignment, WorkspaceGateway } from '../types';
import '../styles.css';
import { TaskBoard } from './TaskBoard';
import { MentorInvitationForm } from './MentorInvitations';
import { HrCohortManagement, HrCreateCohort } from './HrCohortActions';
import { HrGroupManagement } from './HrGroupManagement';
import { HrCaseTracker } from './HrCaseTracker';
import { CohortManagement } from './CohortManagement';
import { PlacementCandidateSelector } from './PlacementCandidateSelector';
import {GroupWorkspaceDetail} from './GroupWorkspaceDetail';
import { readAll } from '../../cooperation/portal/data';
import { readMeetingResume } from '../../collaboration/meetingResume';
import { useWorkspaceLogo } from '../../cooperation/portal/workspaceLogo';
import { useContextBarCollapsed } from '../../cooperation/portal/useContextBarCollapsed';
import '../../cooperation/portal/context-bar.css';
import {canLeaveDemand} from '../../cooperation/navigation';
import {type WorkingAssignmentChange,workingAssignmentKey} from '../workingAssignment';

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
  let title = cohort.name.replace(/^(?:DEMO|TEST)-[\w-]+\s+[-–—]\s+/i, '').trim();
  if (/^utb-synth-\d{8}-v\d+-/i.test(cohort.code)) {
    if (title === cohort.code) title = '';
    else if (title.endsWith(' ' + cohort.code)) title = title.slice(0, -cohort.code.length).trim();
  }
  return title || 'Đợt thực tập';
}

type JourneyStep = 'create' | 'intake' | 'grouping';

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
  onAssignmentChange?: WorkingAssignmentChange;
  onRefreshAssignments?: ()=>void;
}) {
  const [attempt, setAttempt] = useState(0);
  const pageVisible = useWorkspacePageVisible();
  const { collapsed: barCollapsed, scopeRef } = useContextBarCollapsed();
  const [state, setState] = useState<ReadState<ContextAssignment[]>>({ status: 'loading' });
  const [selectedId, setSelectedId] = useState('');
  const [now, setNow] = useState(Date.now);
  const selectionKey = gateway === liveWorkspaceGateway && !initialCase ? workingAssignmentKey(me.userId) : undefined;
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
  // Restore only a choice revalidated by both workspace reads and the shell's
  // assignment callback; stored identifiers never establish authority.
  useEffect(() => {
    if (pageVisible && selectedAssignmentId === '' && selectedId && assignments.some(item => item.id === selectedId)) {
      onAssignmentChange?.(selectedId);
    }
  }, [pageVisible, selectedAssignmentId, selectedId, state, now, onAssignmentChange]);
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
  const optionTitle = (item: WorkspaceAssignment) => {
    const role = item.kind === 'HR' ? 'Nhân sự' : 'Người hướng dẫn';
    const enterprise = item.scope.enterpriseOrgId ? organizationNames[item.scope.enterpriseOrgId] || 'Doanh nghiệp' : 'Chưa xác định doanh nghiệp';
    const school = schoolNameFor(item.scope.schoolOrgId) || 'Trường tiếp nhận';
    const term = termNameFor(item.scope.termId);
    return [role, enterprise, school, term,
      item.scope.groupId ? 'Nhóm ' + formatEntityShort(item.scope.groupId) : ''].filter(Boolean).join(' · ');
  };
  const optionLabel = (item: WorkspaceAssignment) => {
    const role = item.kind === 'HR' ? 'Nhân sự' : 'Người hướng dẫn';
    const enterprise = item.scope.enterpriseOrgId ? organizationNames[item.scope.enterpriseOrgId] || 'Doanh nghiệp' : 'Chưa xác định doanh nghiệp';
    const hasDifferentSchool = assignments.some(other => other.id !== item.id && other.kind === item.kind
      && other.scope.enterpriseOrgId === item.scope.enterpriseOrgId
      && other.scope.schoolOrgId !== item.scope.schoolOrgId);
    const hasDuplicateTerm = assignments.some(other => other.id !== item.id && other.kind === item.kind
      && other.scope.enterpriseOrgId === item.scope.enterpriseOrgId && other.scope.schoolOrgId === item.scope.schoolOrgId
      && other.scope.termId !== item.scope.termId);
    const school = hasDifferentSchool ? (schoolNameFor(item.scope.schoolOrgId) || 'Trường tiếp nhận') : '';
    const term = hasDuplicateTerm ? (termNameFor(item.scope.termId) || 'Kỳ ' + formatEntityShort(item.scope.termId)) : '';
    return [role, enterprise, school, term,
      item.scope.groupId ? 'Nhóm ' + formatEntityShort(item.scope.groupId) : ''].filter(Boolean).join(' · ');
  };
  useEffect(() => { if (pageVisible) onKindChange?.(selected?.kind || null); }, [selected?.kind, pageVisible]);
  const refresh = () => { onRefreshAssignments?.(); setSelectedId(''); setState({ status: 'loading' }); setAttempt(value => value + 1); };

  const contextFeedback = state.status === 'loading' ? <div className="t3-context-feedback"><LoadingState label="Đang xác nhận phân công…" /></div>
        : state.status === 'error' ? <div className="t3-context-feedback"><Failure error={state.error} retry={refresh} /></div>
        : assignments.length === 0 ? <div className="t3-context-feedback"><EmptyState icon="lock" title="Chưa có phân công phù hợp"
          description="Bạn cần phân công HR hoặc Mentor còn hiệu lực và quyền xem trong đúng phạm vi. Liên hệ người phụ trách để kiểm tra." /></div>
        : !selected ? <p className="t3-context-feedback muted">Chọn phân công để xem dữ liệu thực tập trong đúng phạm vi.</p> : null;
  const contextBar = <section className={'portal-context-bar t3-context-bar t3-chrome-bar' + (barCollapsed ? ' is-collapsed' : '')} aria-label="Phạm vi thực tập">
      <div className="t3-chrome-head">
        <div className="t3-chrome-heading">
          <span className="t3-chrome-eyebrow">KHÔNG GIAN THỰC TẬP</span>
          <h1 ref={headingRef} tabIndex={-1} className="t3-chrome-title">{pageTitle || 'Không gian thực tập'}</h1>
        </div>
        <div className="portal-context-actions t3-context-actions">
          {accountMenu || <span className="portal-role"><span>{selected?.kind === 'HR' ? 'HR' : selected?.kind === 'MENTOR' ? 'MT' : 'T3'}</span>
            {selected?.kind === 'HR' ? 'Nhân sự' : selected?.kind === 'MENTOR' ? 'Người hướng dẫn' : 'Thực tập'}</span>}
        </div>
      </div>
      <div ref={scopeRef} className="t3-chrome-body" aria-hidden={barCollapsed} inert={barCollapsed}>
        <div className="portal-organization-field"><span className={'portal-organization-icon' + (organizationLogo ? ' has-logo' : '')}>
          {organizationLogo ? <img className="portal-organization-logo" src={organizationLogo} alt="" /> : <Icon name="briefcase" size={22} />}
        </span>
          <div className="portal-context-select">
            <label htmlFor="internship-assignment" className="t3-select-kicker">Phân công đang làm việc</label>
            <select id="internship-assignment" title={selected ? optionTitle(selected) : undefined} value={selected?.id || ''} disabled={state.status !== 'ready' || !assignments.length}
              onChange={event => {
                const id = event.target.value;
                if(!canLeaveDemand() || onAssignmentChange?.(id)===false)return;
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
      {contextFeedback}
    </section>;
  return <div className="internship-workspace stack enterprise-workspace">
    {pageVisible && (topbarTarget === undefined ? contextBar : topbarTarget ? createPortal(contextBar, topbarTarget) : contextFeedback)}
    {selected && <AssignmentWorkspace key={selected.id + ':' + selected.version + ':' + attempt}
      assignment={selected} viewerName={me.displayName} gateway={gateway} reset={refresh} initialCaseId={initialCase?.caseId} onSectionChange={onSectionChange}
      canInviteMentor={selected.kind === 'HR' && grants.some(grant => grant.role === 'ENTERPRISE'
        && grant.organizationId === selected.scope.enterpriseOrgId && grant.permissions.includes('t3:mentor:invite'))}
      onOpenSentInvitations={onOpenSentInvitations}
      selectionKey={selectionKey ? selectionKey + ':cohort:' + selected.id : undefined}
      scopeSummary={[schoolNameFor(selected.scope.schoolOrgId), termNameFor(selected.scope.termId)].filter(Boolean).join(' · ')}
      section={selected.kind === 'HR' ? section || 'all' : 'all'} />}
  </div>;
}

function AssignmentWorkspace({ assignment, viewerName, gateway, reset, initialCaseId, section, onSectionChange, selectionKey, scopeSummary, onOpenSentInvitations, canInviteMentor }: {
  assignment: WorkspaceAssignment; viewerName: string; gateway: WorkspaceGateway; reset: () => void; initialCaseId?: string;
  section: HrSection | 'all'; onSectionChange?: (section: HrSection) => void; selectionKey?: string; scopeSummary?: string;
  onOpenSentInvitations?: () => void; canInviteMentor: boolean;
}) {
  const [state, setState] = useState<ReadState<Cohort[]>>({ status: 'loading' });
  const [cohortId, setCohortId] = useState(() => readSelection(selectionKey) ?? '');
  const [reload, setReload] = useState(0);
  const [createOpen, setCreateOpen] = useState<boolean | null>(null);
  const [intake,setIntake]=useState<'direct'|'file'|'manual'|'candidates'>('direct');
  const [cohortQuery, setCohortQuery] = useState('');
  const [intakeLocked,setIntakeLocked]=useState(false);
  const [inGroupDetail, setInGroupDetail] = useState(false);
  const [journeyStep, setJourneyStep] = useState<JourneyStep | null>(null);
  useEffect(() => { setInGroupDetail(false); }, [section, cohortId]);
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
  function goToJourneyStep(step: JourneyStep) {
    const next = step === 'grouping' ? 'groups' : 'cohorts';
    if (step === 'create') setCreateOpen(true);
    if (step === 'intake') {
      setCreateOpen(false);
      setIntake('candidates');
    }
    setJourneyStep(step);
    if (section !== next) onSectionChange?.(next);
  }
  useEffect(() => {
    if (!journeyStep || section !== (journeyStep === 'grouping' ? 'groups' : 'cohorts')) return;
    const target = journeyStep === 'create' ? '#hr-create-cohort input'
      : !cohort ? '#internship-cohort'
      : journeyStep === 'intake' ? '#hr-cohort-detail input[type="search"]' : '#hr-group-size';
    let focusFrame = 0;
    const routeFrame = requestAnimationFrame(() => {
      focusFrame = requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>(target);
        if (!field) return;
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: 'center' });
        setJourneyStep(null);
      });
    });
    return () => { cancelAnimationFrame(routeFrame); cancelAnimationFrame(focusFrame); };
  }, [journeyStep, section, cohort, showCreate]);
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
      lockChanged={setIntakeLocked} onIntake={()=>goToJourneyStep('intake')} onOpenSentInvitations={onOpenSentInvitations}
      changed={() => setReload(value => value + 1)} denied={reset}
      versionChanged={version => setState(previous => previous.status === 'ready'
        ? {...previous,value:previous.value.map(item=>item.cohortId===cohort.cohortId?{...item,version}:item)}:previous)} />;
  const scopeFields = <>
      {section !== 'overview' && section !== 'groups' && assignment.kind === 'MENTOR' && <strong className="internship-role">KHÔNG GIAN MENTOR</strong>}
    {state.status === 'loading' ? <LoadingState label="Đang tải đợt thực tập…" />
      : state.status === 'error' ? <Failure error={state.error} retry={reset} />
      : state.value.length === 0 ? <EmptyState icon="calendar" title="Chưa có đợt thực tập" description="Chưa có đợt thực tập trong phạm vi phân công này." />
      : <div className="internship-context"><label htmlFor="internship-cohort">Đợt thực tập</label>
        <select id="internship-cohort" value={cohortId} disabled={intakeLocked} onChange={event => selectCohort(event.target.value)}>
          <option value="">Chọn đợt thực tập…</option>
          {state.value.map(item => {
            const title = cohortTitle(item);
            const duplicate = state.value.some(other => other.cohortId !== item.cohortId && cohortTitle(other) === title);
            return <option key={item.cohortId} value={item.cohortId}>{duplicate ? `${title} · ${item.code}` : title}</option>;
          })}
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
  const currentStep: JourneyStep = section === 'groups' ? 'grouping' : showCreate ? 'create' : 'intake';
  const hrJourney = gateway === liveWorkspaceGateway && assignment.kind === 'HR' && onSectionChange
    && (section === 'cohorts' || section === 'groups') && state.status === 'ready' && (
      <ol className="t3-hr-journey" aria-label="Trình tự tổ chức đợt và chia nhóm">
        {([
          { step: 'create', title: 'Tạo đợt thực tập', description: `${state.value.length} đợt hiện có` },
          { step: 'intake', title: 'Nhận sinh viên vào đợt', description: cohort ? cohortTitle(cohort) : 'Chọn đợt để tiếp nhận' },
          { step: 'grouping', title: 'Chia nhóm thực tập', description: 'Chọn sĩ số và xem trước' },
        ] as const).map(({ step, title, description }, index) => <li key={step}>
          <button type="button" className="secondary t3-hr-step" aria-current={step === currentStep ? 'step' : undefined}
            disabled={intakeLocked || (step !== 'create' && state.value.length === 0)} onClick={() => goToJourneyStep(step)}>
            <span className="t3-hr-step-number" aria-hidden="true">{index + 1}</span>
            <span className="t3-hr-step-copy"><strong>{title}</strong><small>{description}</small></span>
            <Icon name="chevron-right" size={16} />
          </button>
        </li>)}
      </ol>
    );
  const groupToolbar = cohort && (section === 'groups' || section === 'mentors');
  return <div className="hr-workspace">
    {assignment.kind === 'HR' && section !== 'overview' && section !== 'all' && onSectionChange &&
      <div><button type="button" className="text-button" onClick={() => onSectionChange('overview')}>
        <Icon name="arrow-left" size={16} />Về Tổng quan HR
      </button></div>}
    {!inGroupDetail && hrJourney}
    {!groupToolbar && !inGroupDetail && <section className={'hr-workspace-context t3-scope-toolbar' + (section === 'overview' ? ' hr-overview-scope' : '')}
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
        <th scope="row">{cohortTitle(item)}</th><td><span className="t3-code-pill">{item.code}</span></td>
        <td><span className="t3-status-pill" data-tone={item.cohortId === cohortId ? 'teal' : 'neutral'}>{item.cohortId === cohortId ? 'Đang xem' : 'Chưa chọn'}</span></td>
        <td><button className="secondary" disabled={intakeLocked} aria-pressed={item.cohortId === cohortId} onClick={() => selectCohort(item.cohortId)}>{item.cohortId === cohortId ? 'Đang xem' : 'Xem chi tiết'}</button></td>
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
      <section id="hr-cohort-detail" className="panel stack t3-intake-methods">
        <div className="t3-card-heading">
          <div>
            <h3>Nhận hồ sơ tiếp nhận từ danh sách</h3>
            <p className="muted">{cohortTitle(cohort)}</p>
          </div>
          {onSectionChange && <button type="button" className="secondary" onClick={() => onSectionChange('groups')}>Sang Nhóm thực tập để chia nhóm</button>}
        </div>
        <div className="button-row" aria-label="Cách tiếp nhận">
          <button className="secondary" disabled={intakeLocked} aria-pressed={intake==='direct'} onClick={()=>setIntake('direct')}>Chọn hồ sơ tiếp nhận</button>
          <button className="secondary" disabled={intakeLocked} aria-pressed={intake === 'candidates'} onClick={() => setIntake('candidates')}>Chọn sinh viên đã được duyệt</button>
          <button className="secondary" disabled={intakeLocked} aria-pressed={intake === 'file'} onClick={() => setIntake('file')}>Tải tệp CSV/XLSX</button>
          <button className="secondary" disabled={intakeLocked} aria-pressed={intake === 'manual'} onClick={() => setIntake('manual')}>Nhập danh sách mã tiếp nhận</button>
        </div>
        <div hidden={intake!=='direct'}><PlacementCandidateSelector key={assignment.id+':'+cohort.cohortId} assignment={assignment} cohort={cohort} changed={()=>setReload(value=>value+1)} denied={reset} lockChanged={setIntakeLocked}/></div>
        <div hidden={intake !== 'candidates'}><CohortCandidateIntake assignment={assignment} cohort={cohort} changed={() => setReload(value => value + 1)} denied={reset}/></div>
        <div hidden={intake !== 'file'}><CohortManagement key={cohort.cohortId + ':' + cohort.version} assignment={assignment} cohort={cohort}
          changed={() => setReload(value => value + 1)} denied={reset} fileImportOnly /></div>
        <div hidden={intake !== 'manual'}>{cohortActions}</div>
      </section>}
    {cohort && section !== 'cohorts' && section !== 'overview' && <GroupWorkspace key={cohort.cohortId + ':' + cohort.version}
      canInviteMentor={canInviteMentor}
      assignment={assignment} viewerName={viewerName} cohort={cohort} gateway={gateway} reset={reset} initialCaseId={initialCaseId} section={section} navigate={onSectionChange} scopeFields={groupToolbar ? scopeFields : null} groupActions={section === 'groups' ? cohortActions : null} onDetailChange={setInGroupDetail} />}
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
  return <><dl className="hr-kpi-grid">{metrics.map(metric => <div key={metric.label} className={'hr-kpi-card' + (navigate ? ' is-clickable' : '')}
    role={navigate ? 'button' : undefined}
    tabIndex={navigate ? 0 : undefined}
    aria-label={navigate ? `${metric.label}: ${metric.count ?? '—'} — ${metric.link}` : undefined}
    onClick={navigate ? () => navigate(metric.target) : undefined}
    onKeyDown={navigate ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate(metric.target); } } : undefined}>
    <dt><span>{metric.label}</span></dt>
    <dd className="t3-kpi-value">{metric.count ?? '—'}</dd>
    <div className="t3-kpi-footer"><small>{metric.sub}</small>{navigate && <span className="hr-kpi-link">{metric.link}</span>}</div>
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

function GroupWorkspace({ assignment, viewerName, cohort, gateway, reset, initialCaseId, section, cohortCount, navigate, groupActions, scopeFields, onOpenSentInvitations, onDetailChange, canInviteMentor }: {
  assignment: WorkspaceAssignment; viewerName?: string; cohort: Cohort; gateway: WorkspaceGateway; reset: () => void;
  initialCaseId?: string; section: HrSection | 'all'; cohortCount?: number; navigate?: (section: HrSection) => void; groupActions?: ReactNode; scopeFields?: ReactNode;
  onOpenSentInvitations?: () => void; onDetailChange?: (open: boolean) => void; canInviteMentor?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<ReadState<InternshipGroup[]>>({ status: 'loading' });
  const groupStorageKey = gateway === liveWorkspaceGateway ? `t3:group:${assignment.id}:${cohort.cohortId}:${section}` : undefined;
  const viewStorageKey = gateway === liveWorkspaceGateway ? `t3:groupView:${assignment.id}:${cohort.cohortId}:${section}` : undefined;
  const [groupId, setGroupId] = useState(() => (groupStorageKey ? readSelection(groupStorageKey) || '' : ''));
  const [reload, setReload] = useState(0);
  const [mentorNames, setMentorNames] = useState<Record<string, string>>({});
  const [detailView, setDetailView] = useState(() => (viewStorageKey ? readSelection(viewStorageKey) || 'overview' : 'overview'));
  useEffect(() => { rememberSelection(groupStorageKey, groupId); }, [groupStorageKey, groupId]);
  useEffect(() => { rememberSelection(viewStorageKey, detailView); }, [viewStorageKey, detailView]);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void gateway.readGroups(assignment, cohort, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.some(group => !groupInScope(group, cohort, assignment))) throw new WorkspaceScopeError();
      setState({ status: 'ready', value });
      const savedMeeting = groupStorageKey ? readMeetingResume(assignment.userId) : null;
      if (savedMeeting && value.some(group => group.groupId === savedMeeting.groupId)) {
        setDetailView('meetings');
        setGroupId(savedMeeting.groupId);
        return;
      }
      let openMeetings = false;
      try {
        if (sessionStorage.getItem('utbridora:open-meetings') === '1') {
          sessionStorage.removeItem('utbridora:open-meetings');
          openMeetings = true;
        }
      } catch {}
      if (openMeetings) setDetailView('meetings');
      setGroupId(current => value.some(group => group.groupId === current) ? current
        : initialCaseId ? value.find(group => group.caseIds.includes(initialCaseId))?.groupId || ''
        : openMeetings && value.length > 0 ? value[0].groupId : '');
    }).catch(error => { if (!controller.signal.aborted) setState({ status: 'error', error }); });
    return () => controller.abort();
  }, [assignment, cohort, gateway, initialCaseId, reload]);
  useEffect(() => {
    const openMeetings = () => {
      try { sessionStorage.removeItem('utbridora:open-meetings'); } catch {}
      setDetailView('meetings');
      if (state.status === 'ready' && state.value.length > 0) {
        setGroupId(current => state.value.some(g => g.groupId === current) ? current : state.value[0].groupId);
      }
    };
    window.addEventListener('utbridora:open-meetings', openMeetings);
    return () => window.removeEventListener('utbridora:open-meetings', openMeetings);
  }, [state]);
  const selected = state.status === 'ready' ? state.value.find(item => item.groupId === groupId) : undefined;
  const mentorGroupIdsKey = section === 'mentors' && gateway === liveWorkspaceGateway && state.status === 'ready'
    ? state.value.filter(g => g.mentorUserIds.length > 0).map(g => g.groupId).join(',')
    : '';
  useEffect(() => {
    if (!mentorGroupIdsKey) { setMentorNames({}); return; }
    const ids = mentorGroupIdsKey.split(',').filter(Boolean);
    const controller = new AbortController();
    void Promise.allSettled(
      ids.map(id =>
        api<{ userNames?: Record<string, string> }>('/t3/groups/' + encodeURIComponent(id) + '/members', {
          headers: { 'X-Context-Assignment-Id': assignment.id },
          signal: controller.signal,
        }),
      ),
    ).then(results => {
      if (controller.signal.aborted) return;
      const next: Record<string, string> = {};
      for (const res of results) {
        if (res.status !== 'fulfilled') continue;
        for (const [uid, name] of Object.entries(res.value.userNames || {})) {
          if (name?.trim()) next[uid] = name.trim();
        }
      }
      setMentorNames(next);
    });
    return () => controller.abort();
  }, [assignment.id, mentorGroupIdsKey]);
  useEffect(() => { onDetailChange?.(Boolean(selected)); return () => onDetailChange?.(false); }, [selected, onDetailChange]);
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
    item.groupId, formatGroupTitle(item, section === 'groups' ? index + 1 : undefined),
  ]) : []);
  const search = query.trim().toLocaleLowerCase('vi');
  const visibleGroups = state.status === 'ready' ? state.value.filter(item =>
    [item.code, groupLabels.get(item.groupId)].some(value => value?.toLocaleLowerCase('vi').includes(search))) : [];
  const groupCount = state.status === 'ready'
    ? search ? `${visibleGroups.length}/${state.value.length} nhóm` : `${state.value.length} nhóm`
    : '';
  return <div className={'internship-groups' + (section === 'groups' ? ' t3-group-page' : '')}>
    {!selected && (scopeFields || state.status === 'ready' && state.value.length > 0) &&
      <section className="hr-workspace-context t3-scope-toolbar t3-group-toolbar" aria-label="Phạm vi nhóm thực tập">
        {scopeFields}
        {state.status === 'ready' && state.value.length > 0 && <label>Tìm nhóm thực tập<input type="search" value={query}
          onChange={e => setQuery(e.target.value)} placeholder="Nhập tên nhóm" /></label>}
        {groupActions}
      </section>}
    {state.status === 'ready' && assignment.kind === 'HR' && (section === 'overview' || section === 'all') && <section className="panel stack hr-overview-metrics">
      <h3>Tổng quan đợt</h3><p>{cohortTitle(cohort)}</p>
      <dl className="internship-facts">
        <div><dt>Nhóm hiện có</dt><dd>{state.value.length}</dd></div>
        <div><dt>Hồ sơ đã xếp nhóm</dt><dd>{new Set(state.value.flatMap(group => group.caseIds)).size}</dd></div>
        <div><dt>Mentor đang được phân công</dt><dd>{new Set(state.value.flatMap(group => group.mentorUserIds)).size}</dd></div>
      </dl>
      <p className="muted">Số hồ sơ đã xếp nhóm lấy từ các nhóm trong phạm vi; chưa tính hồ sơ đang chờ chia nhóm.</p>
    </section>}
    {section === 'groups' && state.status === 'ready' && !selected && <header className="t3-group-list-heading">
      <div><span>Nhóm theo đợt thực tập</span><h3>{cohortTitle(cohort)}</h3></div>
      <p className="internship-group-count" aria-live="polite">{groupCount}</p>
    </header>}
    {section === 'overview' ? null : state.status === 'loading' ? <LoadingState label="Đang tải nhóm được phân công…" />
      : state.status === 'error' ? <Failure error={state.error} retry={reset} />
      : state.value.length === 0 ? (assignment.kind === 'HR' && section === 'groups'
        ? <EmptyState icon="users" title="Chưa có nhóm thực tập trong đợt này"
            description="Nhập sĩ số rồi bấm Xem trước nhóm. Nếu chưa tiếp nhận sinh viên vào đợt, hãy hoàn tất bước tiếp nhận trước.">
            {navigate && <button type="button" className="secondary" onClick={() => navigate('cohorts')}>Về Đợt thực tập</button>}
          </EmptyState>
        : <EmptyState icon="users" title="Chưa có nhóm được phân công" description="Nhóm sẽ xuất hiện sau khi người phụ trách hoàn tất phân công." />)
      : selected ? <GroupWorkspaceDetail key={assignment.id + ':' + selected.groupId} assignment={assignment} cohort={cohort} group={selected} initialView={detailView} onViewChange={setDetailView} viewerName={viewerName}
        canInviteMentor={canInviteMentor}
        groupTitle={groupLabels.get(selected.groupId)} cohortTitle={cohortTitle(cohort)}
        onGroupRenamed={section === 'groups' && gateway === liveWorkspaceGateway && assignment.kind === 'HR' ? (name, version) => {
          setState(current => current.status === 'ready' ? { status: 'ready', value: current.value.map(item =>
            item.groupId === selected.groupId ? { ...item, name, version } : item) } : current);
        } : undefined}
        onReloadGroup={() => setReload(value => value + 1)}
        live={gateway === liveWorkspaceGateway && (section === 'all' || section === 'groups')}
        back={() => {
          setGroupId('');
          requestAnimationFrame(() => document.getElementById('t3-open-group-' + selected.groupId)?.focus());
        }} denied={reset}
        members={gateway === liveWorkspaceGateway
          ? <HrGroupManagement key={selected.groupId} assignment={assignment} group={selected} groups={state.value} groupLabels={groupLabels}
              readOnly={section === 'mentors'} changed={() => setReload(value => value + 1)} />
          : <GroupMembers group={selected} />}
        tasks={<TaskBoard initialView="board" assignment={assignment} group={selected} showReports={false}/>}
        mentors={gateway === liveWorkspaceGateway && assignment.kind === 'HR' && (section === 'mentors' || section === 'all')
          ? <MentorInvitationForm key={selected.groupId} assignment={assignment} group={selected} groups={state.value} groupLabels={groupLabels}/> : null}/>

      : <>{section !== 'groups' && <p className="internship-group-count" aria-live="polite">{groupCount}</p>}
        {visibleGroups.length === 0 && <p>Không tìm thấy nhóm phù hợp.</p>}
        {section === 'mentors' ? <div className="t3-table-scroll t3-mentor-table"><table><thead><tr>
          <th>Nhóm</th><th>Hồ sơ</th><th>Mentor phụ trách</th><th>Trạng thái</th><th>Thao tác</th>
        </tr></thead><tbody>{visibleGroups.map(group => {
          const openGroup = () => { setDetailView('overview'); setGroupId(group.groupId); };
          return <tr key={group.groupId} className="is-clickable" onClick={event => {
            if ((event.target as HTMLElement).closest('button, a, input, select')) return;
            openGroup();
          }}>
            <th scope="row">{groupLabels.get(group.groupId)}</th><td>{group.caseIds.length}</td>
            <td>{[...new Set(group.mentorUserIds)].map(id => (
              mentorNames[id]
                ? <span className="t3-status-pill" data-tone="blue" key={id}>{mentorNames[id]}</span>
                : <span className="t3-code-pill" key={id} title={id}>{formatEntityShort(id, 'Mentor #')}</span>
            ))}{!group.mentorUserIds.length && <span className="muted">Chưa gán</span>}</td>
            <td><span className="t3-status-pill" data-tone={group.mentorUserIds.length ? 'teal' : 'amber'}>{group.mentorUserIds.length ? 'Đã phân công' : 'Chờ phân công'}</span></td>
            <td><button type="button" className="secondary" aria-label={'Xem nhóm ' + (groupLabels.get(group.groupId) || formatGroupTitle(group)).replace(/^nhóm\s+/iu, '')}
              onClick={openGroup}>Xem nhóm</button></td>
          </tr>;
        })}</tbody></table></div> : <div className={section === 'groups' ? 't3-group-rows' : 'internship-group-grid'}>{visibleGroups.map(group => {
          const heading = groupLabels.get(group.groupId) || formatGroupTitle(group);
          const opener = {
            id: 't3-open-group-' + group.groupId,
            'aria-label': 'Xem nhóm ' + heading.replace(/^nhóm\s+/iu, ''),
            onClick: () => { setDetailView('overview'); setGroupId(group.groupId); },
          };
          return <button key={group.groupId} type="button" className="secondary internship-group-card t3-group-row" {...opener}>
            <span className="t3-group-card-head"><span className="internship-group-icon"><Icon name="users" size={20} /></span>
              <span className="t3-group-card-copy"><strong>{heading}</strong>{section !== 'groups' && <small className="muted">{cohortTitle(cohort)}</small>}</span>
            </span>
            <span className="t3-group-counts"><span className="t3-status-pill" data-tone="teal">{group.caseIds.length} sinh viên</span>
              <span className="t3-status-pill" data-tone={group.mentorUserIds.length ? 'blue' : 'amber'}>{group.mentorUserIds.length
                ? `${new Set(group.mentorUserIds).size} người hướng dẫn` : 'Chưa có người hướng dẫn'}</span>
            </span>
            <span className={'t3-group-row-arrow' + (section === 'groups' ? '' : ' t3-group-card-foot')} aria-hidden="true">
              <Icon name="chevron-right" size={18} />
            </span>
          </button>;
        })}</div>}</>}
  </div>;
}

function GroupMembers({ group }: { group: InternshipGroup }) {
  return (
    <section className="panel gd-members-card" aria-label="Sinh viên trong nhóm">
      <div className="gd-members-card__head">
        <h4>Sinh viên trong nhóm ({group.caseIds.length})</h4>
      </div>
      {group.caseIds.length ? (
        <ul className="gd-members-scroll">
          {group.caseIds.map(id => (
            <li key={id} className="gd-member-item">
              <span className="gd-member-name">Hồ sơ {formatEntityShort(id)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nhóm chưa có sinh viên.</p>
      )}
    </section>
  );
}
