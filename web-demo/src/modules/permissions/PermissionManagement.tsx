import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '../../api';
import { EmptyState, Icon, LoadingState, Notice } from '../../components';
import { PermissionPicker } from '../../components/PermissionPicker';
import { DateInput } from '../../ui/DateInput';
import { formatDateTimeDMY } from '../../ui/dateFormat';
import { PagerNav } from '../../ui/PagerNav';
import { WorkflowDetailDialog } from '../cooperation/ui/WorkflowDetailDialog';
import { groupPermissions, grantState, permissionAreas, permissionAreaForKind, permissionLabel, safeManagePath,
  type GrantHistory, type GrantPage, type GrantView, type Overview, type PermissionArea, type PermissionDefinition, type PermissionHelp } from './types';
import './permission-management.css';

type Tab = 'received' | 'issued' | 'grant' | 'help';
const kinds: Record<string, string> = { MANDATE: 'Đại diện chính tổ chức', SCHOOL_DELEGATION: 'Phân công cán bộ trường',
  CONTEXT_ASSIGNMENT: 'Điều phối / HR / Mentor', SCREENING_ASSIGNMENT: 'Phỏng vấn và bài test',
  FREELANCE_ASSIGNMENT: 'Quản lý dự án Freelance', MEMBERSHIP: 'Vai trò thành viên' };
const profileFields: Record<string, string> = { displayName: 'Họ tên', studentCode: 'Mã sinh viên', majorCode: 'Ngành học', skills: 'Kỹ năng',
  projects: 'Dự án', certificates: 'Chứng chỉ', cv: 'CV', evidence: 'Minh chứng', email: 'Email', phone: 'Điện thoại' };
const errorMessage = (error: unknown) => error instanceof ApiError
  ? `${error.message}${error.errorCode ? ' (' + error.errorCode + ')' : ''}${error.requestId ? ' · Mã tra cứu: ' + error.requestId : ''}`
  : error instanceof Error ? error.message : 'Không tải được dữ liệu. Kiểm tra kết nối và thử lại.';
const localTime = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
};
const sameSet = (left: string[], right: string[]) => left.length === right.length && left.every(code => right.includes(code));
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const reasonNames: Record<string, string> = { DUTIES_CHANGED: 'Thay đổi nhiệm vụ', PERMISSION_CORRECTION: 'Điều chỉnh quyền đã cấp',
  PERIOD_CHANGED: 'Điều chỉnh thời hạn', ASSIGNMENT_ENDED: 'Kết thúc phân công', OTHER_AUTHORIZED_CHANGE: 'Điều chỉnh theo quyết định khác' };

function useRead<T>(path: string | null, revision = 0) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(!!path);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError(''); setLoading(!!path);
    if (path) void api<T>(path, { signal: controller.signal }).then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(reason => { if (!controller.signal.aborted) setError(errorMessage(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, revision]);
  return { data, error, loading };
}
function ManageLink({ path, children }: { path: string | null | undefined; children: ReactNode }) {
  const href = safeManagePath(path);
  return href ? <a className="permission-link" href={href}>{children}<Icon name="arrow-right" size={15}/></a> : null;
}

export function PermissionManagement({ area: initialArea = 'general' }: { area?: PermissionArea }) {
  const [tab, setTab] = useState<Tab>(initialArea === 'general' ? 'received' : 'help');
  const [area, setArea] = useState<PermissionArea>(initialArea), [revision, setRevision] = useState(0), [message, setMessage] = useState('');
  const [sessionChanged, setSessionChanged] = useState(false);
  const overview = useRead<Overview>('/permission-management/overview', revision);
  // Presentation only: the server projection already filters manageable grants and grant routes.
  // Role names and received grants cannot establish management access.
  const canGrant = (overview.data?.routes.length ?? 0) > 0;
  const canInspectIssued = canGrant || (overview.data?.issuedTotal ?? 0) > 0;
  const visibleTab: Tab = tab === 'issued' && !canInspectIssued || tab === 'grant' && !canGrant ? 'received' : tab;
  const selfOnly = !!overview.data && !canInspectIssued;
  useEffect(() => {
    if (overview.data && (tab === 'issued' && !canInspectIssued || tab === 'grant' && !canGrant)) setTab('received');
  }, [overview.data, tab, canInspectIssued, canGrant]);
  useEffect(() => { setArea(initialArea); if (initialArea !== 'general') setTab('help'); }, [initialArea]);
  useEffect(() => {
    const refresh = () => { setRevision(value => value + 1); setSessionChanged(true); };
    window.addEventListener('session-restored', refresh);
    return () => window.removeEventListener('session-restored', refresh);
  }, []);
  const changed = (text: string) => { setMessage(text); setRevision(value => value + 1); };
  return <div className="permission-management stack">
    <section className="permission-intro panel">
      <div><span className="permission-kicker">QUYỀN VÀ PHÂN CÔNG</span><h2>{selfOnly ? 'Quyền truy cập của tôi' : 'Một nơi để biết ai được làm gì'}</h2>
        <p>{selfOnly ? 'Xem quyền được giao, người cấp, phạm vi và thời hạn của bạn. Nếu cần bổ sung, mở hướng dẫn tìm nơi cấp quyền.' : 'Xem quyền hiện hành, người cấp, tổ chức và thời hạn. Chỉ quản lý các phân công thuộc thẩm quyền của bạn.'}</p></div>
      <button type="button" className="secondary" onClick={() => { setRevision(value => value + 1); setSessionChanged(false); }}><Icon name="refresh" size={16}/>Tải lại quyền</button>
    </section>
    <Notice message={message} tone="success"/>
    <Notice message={sessionChanged ? 'Đã đăng nhập lại. Dữ liệu quyền đang được đối chiếu lại với máy chủ.' : ''}/>
    <nav className="permission-tabs" aria-label="Các phần quản lý quyền">
      {([['received', 'Quyền tôi được giao'], ['issued', 'Phân công tôi quản lý'], ['grant', 'Cấp quyền đúng nơi'], ['help', 'Thiếu quyền: tìm nơi cấp']] as const).filter(([id]) => id === 'issued' ? canInspectIssued : id === 'grant' ? canGrant : true).map(([id, label]) =>
        <button key={id} type="button" className="permission-tab" aria-current={visibleTab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}
    </nav>
    {overview.loading ? <LoadingState/> : overview.error ? <section className="panel"><Notice message={overview.error} tone="error"/>
      <p>Chưa xác minh được quyền hiện hành. Hãy tải lại; các thao tác quản lý đang tạm khóa.</p>
      <button type="button" className="secondary" onClick={() => setRevision(value => value + 1)}>Thử tải lại</button></section>
      : overview.data && <>
        <div className={'permission-summary' + (selfOnly ? ' is-self' : '')} aria-label="Tổng quan quyền"><button type="button" className="permission-summary-card" onClick={() => setTab('received')}><span className="permission-summary-icon"><Icon name="shield"/></span><span><strong>{overview.data.receivedTotal}</strong><small>Phân công được giao</small></span><Icon name="chevron-right" size={17}/></button>
          {canInspectIssued && <button type="button" className="permission-summary-card" onClick={() => setTab('issued')}><span className="permission-summary-icon"><Icon name="users"/></span><span><strong>{overview.data.issuedTotal}</strong><small>Phân công được quản lý</small></span><Icon name="chevron-right" size={17}/></button>}
          {canGrant && <button type="button" className="permission-summary-card" onClick={() => setTab('grant')}><span className="permission-summary-icon"><Icon name="key"/></span><span><strong>{overview.data.routes.length}</strong><small>Nơi cấp quyền hiện hành</small></span><Icon name="chevron-right" size={17}/></button>}</div>
        <p className="permission-asof">Đối chiếu lúc {formatDateTimeDMY(overview.data.asOf)} · Thời gian hiển thị theo máy của bạn.</p>
        {(visibleTab === 'received' || visibleTab === 'issued') && <GrantList key={visibleTab} mode={visibleTab} catalog={overview.data.catalog} revision={revision} changed={changed} openHelp={target => { setArea(target || 'general'); setTab('help'); }}/>}
        {visibleTab === 'grant' && <section className="panel permission-routes"><h2>Cấp mới theo đúng nghiệp vụ</h2>
          <p>Chọn nhiệm vụ cần giao. Danh sách này chỉ gồm nơi bạn đang được phép quản lý; form sẽ kiểm lại người nhận, phạm vi và quyền nguồn.</p>
          {overview.data.routes.length === 0 ? <EmptyState title="Bạn chưa có phạm vi cấp quyền" description="Mở phần Thiếu quyền để biết người có thể cấp cho bạn. Chức danh và quyền đọc không tự cho phép cấp lại."/>
            : <div className="permission-route-grid">{overview.data.routes.map(route => <article key={route.id}><span>{route.category}</span><h3>{route.title}</h3><p>{route.description}</p><ManageLink path={route.path}>Mở nơi cấp quyền</ManageLink></article>)}</div>}
          <p className="permission-hint">Bổ sung hoặc giảm quyền đã cấp: mở “Phân công tôi quản lý” → “Chi tiết và điều chỉnh”. Quyền đại diện chính cần quy trình duyệt của Admin.</p>
        </section>}
        {visibleTab === 'help' && <PermissionHelpPanel area={area} changeArea={setArea} revision={revision}/>}
      </>}
  </div>;
}

function GrantList({ mode, catalog, revision, changed, openHelp }: { mode: 'received' | 'issued'; catalog: PermissionDefinition[];
  revision: number; changed: (message: string) => void; openHelp: (area?: PermissionArea) => void }) {
  const [search, setSearch] = useState(''), [query, setQuery] = useState(''), [kind, setKind] = useState(''), [state, setState] = useState('');
  const [page, setPage] = useState(0), [selected, setSelected] = useState<GrantView | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(0); }, 300); return () => window.clearTimeout(timer); }, [search]);
  const parameters = new URLSearchParams({ view: mode, page: String(page), size: '25', ...(query ? { search: query } : {}), ...(kind ? { kind } : {}), ...(state ? { state } : {}) });
  const rows = useRead<GrantPage>('/permission-management/grants?' + parameters, revision);
  useEffect(() => { setSelected(null); }, [revision]);
  return <section className="panel permission-list">
    <div className="permission-section-head"><div><h2>{mode === 'received' ? 'Quyền tôi được giao' : 'Phân công tôi quản lý'}</h2>
      <p>{mode === 'received' ? 'Phân biệt quyền được giao với quyền thực sự đang có hiệu lực. Vai trò nền chỉ là giới hạn, không thay thế phân công nghiệp vụ.'
        : 'Chỉ hiện thông tin trong phạm vi bạn được quản lý. Quyền xem danh sách không đồng nghĩa được sửa mọi phân công.'}</p></div>
      <button type="button" className="secondary" onClick={() => openHelp()}><Icon name="info" size={16}/>Tôi đang thiếu quyền</button></div>
    <div className="permission-filters">
      <label>Tìm người, email, tổ chức hoặc quyền<input type="search" value={search} maxLength={150} onChange={event => setSearch(event.target.value)} placeholder="Nhập tên, email, tổ chức…"/></label>
      <label>Nhóm phân công<select aria-label="Nhóm phân công" value={kind} onChange={event => { setKind(event.target.value); setPage(0); }}><option value="">Tất cả nhóm</option>{Object.entries(kinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>Trạng thái<select aria-label="Trạng thái" value={state} onChange={event => { setState(event.target.value); setPage(0); }}><option value="">Tất cả trạng thái</option><option value="effective">Đang có hiệu lực</option><option value="scheduled">Chưa đến hiệu lực</option><option value="blocked">Chưa đủ điều kiện</option><option value="inactive">Hết hạn / đã thu hồi</option></select></label>
    </div>
    {rows.loading ? <LoadingState/> : rows.error ? <Notice message={rows.error} tone="error"/> : rows.data && <>
      <p className="permission-result" role="status">Tìm thấy {rows.data.totalElements} phân công{query || kind || state ? ' theo bộ lọc' : ''}.</p>
      {rows.data.content.length === 0 ? <EmptyState icon="key" title={query || kind || state ? 'Không có kết quả phù hợp' : mode === 'received' ? 'Chưa có phân công để hiển thị' : 'Chưa có phân công trong phạm vi quản lý'}
        description={query || kind || state ? 'Thử đổi từ khóa hoặc bỏ bộ lọc. Tìm kiếm không mở rộng phạm vi bạn được xem.' : 'Mở Thiếu quyền: tìm nơi cấp để biết bước tiếp theo.'}/>
        : <div className="permission-cards">{rows.data.content.map(row => <GrantCard key={row.kind + row.id} row={row} catalog={catalog} select={() => setSelected(row)} help={() => openHelp(permissionAreaForKind(row.kind))}/>)}</div>}
      {rows.data.totalPages > 1 && <PagerNav ariaLabel="Phân trang phân công" page={rows.data.page} totalPages={rows.data.totalPages} totalElements={rows.data.totalElements} unitLabel="phân công" onChange={setPage} busy={rows.loading}/>}
    </>}
    {selected && <GrantDetail key={selected.kind + selected.id + selected.version} row={selected} catalog={catalog} close={() => setSelected(null)} changed={changed}/>}
  </section>;
}
function GrantCard({ row, catalog, select, help }: { row: GrantView; catalog: PermissionDefinition[]; select: () => void; help: () => void }) {
  const state = grantState(row), labels = row.permissionCodes.slice(0, 3).map(code => permissionLabel(code, catalog));
  return <article className="permission-card"><div className="permission-card-top"><span className="permission-kind">{row.directExecution?'Đại diện trực tiếp thực hiện':kinds[row.kind] || row.kind}</span><span className={'permission-status is-' + state.tone}>{state.label}</span></div>
    <h3>{row.displayName || 'Chưa có tên hiển thị'}</h3><p className="permission-email">{row.email || 'Chưa có email'}</p>
    <p className="permission-organization"><Icon name="building" size={16}/>{row.organizationName || 'Phạm vi hệ thống'}</p><p>{row.scopeLabel}</p>
    <ul className="permission-chips">{labels.map(label => <li key={label}>{label}</li>)}{row.permissionCodes.length > 3 && <li>+{row.permissionCodes.length - 3} quyền</li>}</ul>
    <dl><div><dt>Người cấp</dt><dd>{row.grantorName || 'Theo nguồn nghiệp vụ'}</dd></div><div><dt>Hiệu lực đến</dt><dd>{row.validUntil ? formatDateTimeDMY(row.validUntil) : 'Theo hiệu lực nguồn'}</dd></div></dl>
    {row.explanation && <p className="permission-hint">{row.explanation}</p>}
    <button type="button" className="secondary" onClick={select}><Icon name="eye" size={16}/>Chi tiết và điều chỉnh</button>
    {!row.effective && row.kind !== 'MEMBERSHIP' && <button type="button" className="permission-help-button" onClick={help}>Tìm nơi cấp / xử lý điều kiện →</button>}
  </article>;
}
function PermissionList({ codes, effectiveCodes, catalog }: { codes: string[]; effectiveCodes: string[]; catalog: PermissionDefinition[] }) {
  return <div className="permission-groups">{groupPermissions(codes, catalog).map(group => <section key={group.id}><h4>{group.label}</h4><ul>{group.options.map(option => <li key={option.code}>
    <span><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}<code>{option.code}</code></span>
    <span className={'permission-status is-' + (effectiveCodes.includes(option.code) ? 'effective' : 'waiting')}>{effectiveCodes.includes(option.code) ? 'Có hiệu lực' : 'Cần kiểm tra điều kiện'}</span>
  </li>)}</ul></section>)}</div>;
}
function GrantDetail({ row, catalog, close, changed }: { row: GrantView; catalog: PermissionDefinition[]; close: () => void; changed: (message: string) => void }) {
  const [action, setAction] = useState<'view' | 'amend' | 'revoke'>('view'), [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false), [exitTarget, setExitTarget] = useState<'view' | 'close' | null>(null);
  const [historyPage, setHistoryPage] = useState(0);
  const history = useRead<{ content: GrantHistory[]; totalElements: number }>('/permission-management/history?' + new URLSearchParams({ kind: row.kind, id: row.id, page: String(historyPage), size: '25' }));
  const state = grantState(row);
  const attemptExit = (target: 'view' | 'close') => { if (unsaved) setExitTarget(target); else if (target === 'close') close(); else setAction('view'); };
  return <WorkflowDetailDialog label="Chi tiết phân quyền" onClose={() => attemptExit('close')} blocked={busy} className="permission-detail-dialog">
    <header className="permission-dialog-header"><div><span className="permission-kicker">{row.directExecution?'Đại diện trực tiếp thực hiện':kinds[row.kind] || row.kind}</span><h2>{row.displayName}</h2><p>{row.email}</p></div><button type="button" className="secondary" disabled={busy} onClick={() => attemptExit('close')}><Icon name="close" size={16}/>Đóng chi tiết</button></header>
    <div className="permission-detail-body">{exitTarget && <section className="permission-discard" role="alert"><strong>Nội dung điều chỉnh chưa được lưu</strong><p>Bạn có thể tiếp tục chỉnh sửa hoặc bỏ phần đang soạn. Quyền trên máy chủ chưa thay đổi.</p>
      <div className="permission-actions"><button type="button" className="secondary" onClick={() => setExitTarget(null)}>Tiếp tục chỉnh sửa</button>
        <button type="button" onClick={() => { const target = exitTarget; setExitTarget(null); setUnsaved(false); if (target === 'close') close(); else setAction('view'); }}>{exitTarget === 'close' ? 'Bỏ chỉnh sửa và đóng' : 'Bỏ chỉnh sửa và quay lại'}</button></div></section>}
      <dl className="permission-facts"><div><dt>Tổ chức</dt><dd>{row.organizationName || 'Phạm vi hệ thống'}</dd></div><div><dt>Phạm vi</dt><dd>{row.scopeLabel}</dd></div>
      <div><dt>Người cấp</dt><dd>{row.grantorName || 'Theo nguồn nghiệp vụ'}</dd></div><div><dt>Trạng thái</dt><dd>{state.label}</dd></div><div><dt>Từ</dt><dd>{row.validFrom ? formatDateTimeDMY(row.validFrom) : 'Theo hiệu lực nguồn'}</dd></div><div><dt>Đến</dt><dd>{row.validUntil ? formatDateTimeDMY(row.validUntil) : 'Theo hiệu lực nguồn'}</dd></div></dl>
      <Notice message={row.explanation}/>{row.directExecution&&<Notice message="Quyền trực tiếp do Admin phê duyệt. Muốn bổ sung hoặc thu hồi, nhờ Admin mở hồ sơ tổ chức → Quyền đại diện → Điều chỉnh quyền trực tiếp / giao tiếp. Đại diện không tự sửa quyết định này."/>}
      {action === 'view' ? <>{row.kind==='MANDATE'&&<section><h3>Quyền trực tiếp đã được Admin chọn</h3><p>{row.directPermissionCodes?.map(code=>permissionLabel(code,catalog)).join(', ')||'Chưa cấp quyền trực tiếp mới.'}</p><p>{row.directScope==='ACTIVE_TERMS'?'Xem các phân công Đại diện trực tiếp thực hiện theo từng kỳ để biết hiệu lực thực tế.':'Từng kế hoạch hoặc dự án vẫn kiểm điều kiện nghiệp vụ riêng.'}</p></section>}<h3>{row.kind==='MANDATE'?'Giới hạn quyền được giao tiếp':'Quyền trong phân công này'}</h3>{row.permissionCodes.length ? <PermissionList codes={row.permissionCodes} effectiveCodes={row.effectivePermissionCodes} catalog={catalog}/>
        : <p>Quyền được xác định theo loại phân công và phạm vi cụ thể.</p>}
        {row.profileReadFields && <section className="permission-profile-fields"><h3>Thông tin sinh viên được phép xem</h3>
          {row.profileReadFields.length ? <ul className="permission-chips">{row.profileReadFields.map(code => <li key={code}>{profileFields[code] || code}{row.effectiveProfileReadFields?.includes(code) ? ' · Có hiệu lực' : ' · Cần kiểm tra điều kiện'}</li>)}</ul>
            : <p>Phân công này không cấp trường thông tin hồ sơ sinh viên.</p>}
          <p className="permission-hint">Quyền xem hồ sơ chỉ cho phép đúng các phần thông tin được cấp và còn hiệu lực trong phạm vi này.</p></section>}
        <div className="permission-actions">{row.canAmend && row.amendment && <button type="button" onClick={() => setAction('amend')}><Icon name="edit" size={16}/>Bổ sung / giảm quyền / thời hạn</button>}
          {row.canRevoke && row.revocation && <button type="button" className="secondary" onClick={() => setAction('revoke')}><Icon name="trash" size={16}/>Thu hồi phân công</button>}
          <ManageLink path={row.managePath}>Mở nghiệp vụ gốc</ManageLink></div>
        {!row.canAmend && <p className="permission-hint">Bạn chưa được phép sửa trực tiếp phân công này. Quyết định đại diện chính phải qua quy trình duyệt độc lập. <a href={'/workspace/permissions?area=' + permissionAreaForKind(row.kind)}>Tìm đúng người và nơi cấp bổ sung →</a></p>}
        <section className="permission-history"><h3>Lịch sử cấp và điều chỉnh</h3>{history.loading ? <LoadingState/> : history.error ? <Notice message={history.error} tone="error"/>
          : history.data?.content.length ? <ol>{history.data.content.map((entry, index) => <li key={entry.id || index}><strong>{historyLabel(entry.action)}</strong><span>{formatDateTimeDMY(entry.occurredAt)} · {entry.actorName || 'Người có thẩm quyền'}</span>{entry.reasonCode && <span>Lý do: {reasonNames[entry.reasonCode] || entry.reasonCode}</span>}</li>)}</ol>
          : <p>Chưa có sự kiện được phép hiển thị trong phạm vi này.</p>}
          {!!history.data && history.data.totalElements > 25 && <PagerNav ariaLabel="Phân trang lịch sử phân quyền" page={historyPage} totalPages={Math.ceil(history.data.totalElements / 25)} totalElements={history.data.totalElements} unitLabel="sự kiện" onChange={setHistoryPage} busy={history.loading}/>}</section>
      </> : <GrantChange row={row} catalog={catalog} mode={action} busy={busy} setBusy={setBusy} onDirtyChange={setUnsaved} cancel={() => attemptExit('view')} changed={changed}/>}
    </div>
  </WorkflowDetailDialog>;
}
function historyLabel(action: string) {
  if (/REVOK|WITHDRAW/.test(action)) return 'Thu hồi phân công';
  if (/AMEND|UPDATE|CHANGED|PERMISSIONS_ADDED|REPLACE/.test(action)) return 'Điều chỉnh quyền / thời hạn';
  if (/GRANT|CREATE|CONFIRM|ISSUE|ASSIGN|ACCEPT/.test(action)) return 'Cấp hoặc xác nhận phân công';
  return action;
}

function GrantChange({ row, catalog, mode, busy, setBusy, cancel, changed, onDirtyChange }: { row: GrantView; catalog: PermissionDefinition[]; mode: 'amend' | 'revoke'; busy: boolean;
  setBusy: (value: boolean) => void; cancel: () => void; changed: (message: string) => void; onDirtyChange: (dirty: boolean) => void }) {
  const edit = row.amendment, values = edit?.values || {}, permissionField = edit?.permissionField;
  const previousCodes = strings(permissionField ? values[permissionField] : []), previousFields = strings(values.profileReadFields);
  const fromField = edit?.validFromField || 'validFrom', untilField = edit?.validUntilField || 'validUntil';
  const initialCodes = previousCodes.filter(code => edit?.allowedPermissionCodes.includes(code));
  const hasSchoolFieldMask = row.kind === 'SCHOOL_DELEGATION' && !!edit?.allowedProfileReadFields;
  const [codes, setCodes] = useState(initialCodes);
  const [fields, setFields] = useState(hasSchoolFieldMask && !initialCodes.includes('student_profile:school:read') ? []
    : edit?.allowedProfileReadFields ? previousFields.filter(code => edit.allowedProfileReadFields!.includes(code)) : previousFields);
  const noLongerAllowedCodes = previousCodes.filter(code => !edit?.allowedPermissionCodes.includes(code));
  const noLongerAllowedFields = edit?.allowedProfileReadFields ? previousFields.filter(code => !edit.allowedProfileReadFields!.includes(code)) : [];
  const sourceFrom = typeof values[fromField] === 'string' ? values[fromField] as string : row.validFrom || '';
  const sourceUntil = typeof values[untilField] === 'string' ? values[untilField] as string : row.validUntil || '';
  const revokeDecisionRequired = mode === 'revoke' && (row.revocation?.requiresDecisionRef || Object.hasOwn(row.revocation?.values || {}, 'decisionRef'));
  const [from, setFrom] = useState(localTime(sourceFrom));
  const [until, setUntil] = useState(localTime(sourceUntil));
  const [reason, setReason] = useState(''), [decision, setDecision] = useState(''), [confirmed, setConfirmed] = useState(false), [review, setReview] = useState(false), [error, setError] = useState('');
  const reviewSection = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!review) return;
    const frame = window.requestAnimationFrame(() => { reviewSection.current?.scrollIntoView({ block: 'start' }); reviewSection.current?.focus({ preventScroll: true }); });
    return () => window.cancelAnimationFrame(frame);
  }, [review]);
  const key = useRef<string | null>(null);
  const [stale, setStale] = useState(false);
  const start = Date.parse(from === localTime(sourceFrom) ? sourceFrom : from), end = Date.parse(until === localTime(sourceUntil) ? sourceUntil : until);
  const periodValid = Number.isFinite(start) && Number.isFinite(end) && start < end
    && (!edit?.minValidFrom || start >= Date.parse(edit.minValidFrom)) && (!edit?.maxValidUntil || end <= Date.parse(edit.maxValidUntil));
  const changedPeriod = localTime(sourceFrom) !== from || localTime(sourceUntil) !== until;
  const dirty = !sameSet(codes, previousCodes) || !sameSet(fields, previousFields) || changedPeriod;
  useEffect(() => { onDirtyChange(dirty || !!reason || !!decision); }, [dirty, reason, decision, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const fieldMaskValid = !hasSchoolFieldMask || codes.includes('student_profile:school:read') === (fields.length > 0);
  const valid = !stale && !!reason && (mode === 'revoke' ? !revokeDecisionRequired || !!decision.trim() : !!decision.trim() && dirty && periodValid && (!permissionField || codes.length > 0) && fieldMaskValid);
  const invalidateReview = () => { setReview(false); setConfirmed(false); key.current = null; setError(''); };
  const added = codes.filter(code => !previousCodes.includes(code)), removed = previousCodes.filter(code => !codes.includes(code));
  const native = mode === 'amend' ? edit : row.revocation;
  const submit = async () => {
    if (!valid || !confirmed || !review || !native || busy) return;
    // Never treat network failure as proof that a mutation did not commit. Keep one key until the form changes.
    key.current ||= crypto.randomUUID(); setBusy(true); setError('');
    const body: Record<string, unknown> = { ...native.values, expectedVersion: row.version, reasonCode: reason };
    if (mode === 'amend') {
      body[fromField] = new Date(start).toISOString(); body[untilField] = new Date(end).toISOString(); body.decisionRef = decision.trim();
      if (permissionField) body[permissionField] = codes;
      if (edit?.allowedProfileReadFields) body.profileReadFields = fields;
    }
    if (revokeDecisionRequired) body.decisionRef = decision.trim();
    try {
      await api(native.path, { method: mode === 'amend' ? 'PUT' : row.revocation!.method,
        headers: { ...native.headers, 'Idempotency-Key': key.current }, body: JSON.stringify(body) });
      changed(mode === 'amend' ? 'Đã điều chỉnh phân công. Người nhận và các phân công phụ thuộc cần đăng nhập lại để cập nhật quyền.'
        : 'Đã thu hồi phân công. Các quyền phụ thuộc được kiểm lại; người nhận cần đăng nhập lại.');
    } catch (cause) {
      const stale = cause instanceof ApiError && [403, 404, 409].includes(cause.status);
      setError(errorMessage(cause) + (stale ? ' Hãy đóng chi tiết và tải lại quyền trước khi tiếp tục; hệ thống không tự ghi đè.' : ' Kiểm tra kết quả tại danh sách trước khi thử lại.'));
      if (stale) { setReview(false); setConfirmed(false); setStale(true); }
    } finally { setBusy(false); }
  };
  return <section className="permission-change"><h3>{mode === 'amend' ? 'Điều chỉnh phân công' : 'Thu hồi phân công'}</h3>
    <p>{row.displayName} · {row.email} · {row.organizationName}</p><p className="permission-hint">{row.scopeLabel}. Phiên bản đang đối chiếu: {row.version}.</p>
    <form onSubmit={event => { event.preventDefault(); if (valid) { setReview(true); setConfirmed(false); } }}>
      <fieldset disabled={busy || stale}>
        {mode === 'amend' && <>
          {(noLongerAllowedCodes.length > 0 || noLongerAllowedFields.length > 0) && <Notice message={'Quyền nguồn đã thu hẹp. Bản điều chỉnh sẽ bỏ phần không còn được cấp: ' + [...noLongerAllowedCodes.map(code => permissionLabel(code, catalog)), ...noLongerAllowedFields.map(code => profileFields[code] || code)].join(', ') + '. Kiểm tra thay đổi trước khi xác nhận.'}/>}
          {permissionField && edit && <PermissionPicker label="Quyền được phép điều chỉnh" value={codes} onChange={next => { setCodes(next); if (hasSchoolFieldMask && !next.includes('student_profile:school:read')) setFields([]); invalidateReview(); }} groups={groupPermissions(edit.allowedPermissionCodes, catalog)}/>}
          {!permissionField && <Notice message="Loại phân công này gắn với nhiệm vụ cố định. Bạn có thể điều chỉnh thời hạn; để giao nhiệm vụ khác, cấp phân công mới tại nghiệp vụ gốc."/>}
          {!!edit?.allowedProfileReadFields?.length && <><PermissionPicker label="Thông tin sinh viên được xem" value={fields} disabled={hasSchoolFieldMask && !codes.includes('student_profile:school:read')} onChange={next => { setFields(next); invalidateReview(); }} groups={[{ id: 'profile', label: 'Trường dữ liệu hồ sơ', description: 'Chỉ chọn dữ liệu cần thiết cho nhiệm vụ.', options: edit.allowedProfileReadFields.map(code => ({ code, label: profileFields[code] || code })) }]}/>
            <p className="permission-hint">{hasSchoolFieldMask && !codes.includes('student_profile:school:read') ? 'Chọn quyền Xem hồ sơ sinh viên để chọn thông tin được xem. Bỏ quyền này sẽ bỏ các trường thông tin kèm theo.' : 'Quyền xem hồ sơ phải kèm ít nhất một phần thông tin cần thiết cho nhiệm vụ.'}</p></>}
          <div className="permission-form-grid"><label>Hiệu lực từ<DateInput aria-label="Hiệu lực từ" type="datetime-local" value={from} min={edit?.minValidFrom && localTime(edit.minValidFrom)} max={edit?.maxValidUntil && localTime(edit.maxValidUntil)} onChange={event => { setFrom(event.target.value); invalidateReview(); }} required/></label>
            <label>Hiệu lực đến<DateInput aria-label="Hiệu lực đến" type="datetime-local" value={until} min={from} max={edit?.maxValidUntil && localTime(edit.maxValidUntil)} onChange={event => { setUntil(event.target.value); invalidateReview(); }} required/></label></div>
          {!periodValid && <p role="alert">Thời hạn phải hợp lệ và nằm trong quyền nguồn. Ngày kết thúc phải sau ngày bắt đầu.</p>}
          {edit?.maxValidUntil && <p className="permission-hint">Quyền nguồn cho phép đến {formatDateTimeDMY(edit.maxValidUntil)}.</p>}
        </>}
        {(mode === 'amend' || revokeDecisionRequired) && <label>Căn cứ quyết định<input value={decision} maxLength={120} required placeholder="Ví dụ: QĐ phân công số 12/2026" onChange={event => { setDecision(event.target.value); invalidateReview(); }}/></label>}
        <label>Lý do điều chỉnh<select aria-label="Lý do điều chỉnh" value={reason} required onChange={event => { setReason(event.target.value); invalidateReview(); }}><option value="">Chọn lý do…</option>{Object.entries(reasonNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        {mode === 'amend' && !dirty && <p className="permission-hint">Chọn quyền hoặc thời hạn khác hiện tại để tiếp tục.</p>}
        <button type="submit" className="secondary" disabled={!valid}>Xem lại thay đổi</button>
      </fieldset>
    </form>
    {review && <section ref={reviewSection} tabIndex={-1} className="permission-change-review" aria-label="Kiểm tra trước khi xác nhận"><h4>Kiểm tra trước khi xác nhận</h4>
      <dl><div><dt>Người nhận</dt><dd>{row.displayName} · {row.email}</dd></div><div><dt>Phạm vi</dt><dd>{row.scopeLabel}</dd></div><div><dt>Lý do</dt><dd>{reasonNames[reason]}</dd></div></dl>
      {mode === 'amend' ? <><p>Bổ sung: {added.length ? added.map(code => permissionLabel(code, catalog)).join(', ') : 'Không bổ sung quyền'}</p>
        <p>Giảm: {removed.length ? removed.map(code => permissionLabel(code, catalog)).join(', ') : 'Không giảm quyền'}</p>
        {edit?.allowedProfileReadFields && <p>Thông tin sinh viên được xem sau sửa: {fields.length ? fields.map(code => profileFields[code] || code).join(', ') : 'Không chọn trường dữ liệu'}</p>}
        <p>Thời hạn sau sửa: {formatDateTimeDMY(start)} → {formatDateTimeDMY(end)}.</p><p>Căn cứ: {decision.trim()}</p></>
        : <><p>Thu hồi toàn bộ phân công này. Phân công con dựa trên nguồn này có thể mất hiệu lực. Các nguồn quyền độc lập khác vẫn được máy chủ đối chiếu.</p>{revokeDecisionRequired && <p>Căn cứ: {decision.trim()}</p>}</>}
      <label className="permission-confirm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)}/>Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.</label>
      <button type="button" disabled={busy || !confirmed} onClick={() => void submit()}>{busy ? 'Đang ghi nhận…' : mode === 'amend' ? 'Xác nhận điều chỉnh' : 'Xác nhận thu hồi'}</button>
    </section>}
    <Notice message={error} tone="error"/>
    <button type="button" className="secondary" disabled={busy} onClick={cancel}>Quay lại chi tiết</button>
  </section>;
}
function PermissionHelpPanel({ area, changeArea, revision }: { area: PermissionArea; changeArea: (value: PermissionArea) => void; revision: number }) {
  const help = useRead<PermissionHelp>('/permission-management/help?area=' + area, revision);
  return <section className="panel permission-help"><h2>Thiếu quyền: biết người và nơi cần cấp</h2>
    <label>Bạn đang vướng ở nghiệp vụ nào?<select aria-label="Bạn đang vướng ở nghiệp vụ nào?" value={area} onChange={event => changeArea(event.target.value as PermissionArea)}>{permissionAreas.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
    <p>Gửi người cấp: tên / email tài khoản, tổ chức, kỳ hoặc nhóm, việc cần làm và mã lỗi nếu có. Không gửi mật khẩu hoặc mã xác thực.</p>
    {help.loading ? <LoadingState/> : help.error ? <Notice message={help.error} tone="error"/> : help.data && <><h3>{help.data.title}</h3>
      <ol className="permission-help-steps">{help.data.steps.map((step, index) => <li key={index}><div><h4>{step.title}</h4><p>{step.description}</p>{step.canOpen === false
        ? <p className="permission-request-destination">Người có thẩm quyền thực hiện tại: <code>{safeManagePath(step.path) || 'Màn hình quản lý của người cấp'}</code></p>
        : <ManageLink path={step.path}>Mở nơi kiểm tra / cấp quyền</ManageLink>}</div></li>)}</ol>
      {help.data.notes.length > 0 && <aside className="permission-hint"><h4>Cần kiểm tra thêm</h4><ul>{help.data.notes.map((note, index) => <li key={index}>{note}</li>)}</ul></aside>}</>}
    <aside className="permission-hint"><strong>Sau khi quyền đã được cấp</strong><p>Đăng nhập lại nếu phiên cũ bị thu hồi, chọn đúng tổ chức / kỳ / nhóm rồi mở lại nghiệp vụ. Quyền đầy đủ vẫn cần trạng thái hồ sơ, sự đồng ý và điều kiện nghiệp vụ hợp lệ.</p></aside>
  </section>;
}
