import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '../../../api';
import { EmptyState, Icon, LoadingState, Notice } from '../../../components';
import { academicTermScopeLabel } from '../../../ui/academicTerms';
import { formatDateDMY } from '../../../ui/dateFormat';
import { assignmentDecisionLabel } from '../../../ui/decisionReference';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { recordRow } from '../../cooperation/ui/recordRow';
import { useEnterpriseTermNames, useSchoolTermNames } from '../../cooperation/workflow/useSchoolTermNames';
import { useOrganizationNames } from '../../useOrganizationNames';
import type { WorkspacePage } from '../types';
import { useWorkflowCommand } from '../useWorkflowCommand';
import { accessLost } from '../workflow-api';
import { CommandFeedback, GrantAssignment, MentorHandover } from './AssignmentForms';
import { dateLabel, ManagementPager, managementBase, shortId, useManagementRead, type ManagedAssignment, type ManagementScope } from './read';
import './assignment-management.css';
import './assignment-workspace.css';

const modeNames = { SCHOOL: 'Xác nhận Coordinator', COORDINATOR: 'Phân công HR', HR: 'Quản lý Mentor' };

function AssignmentStatus({ row }: { row: ManagedAssignment }) {
  const status = !row.assignment.active ? 'revoked' : row.effective ? 'active' : 'inactive';
  const labels = { revoked: 'Đã thu hồi', active: 'Đang có hiệu lực', inactive: 'Ngoài thời hạn' };
  return <span className="assignment-status" data-status={status}>{labels[status]}</span>;
}

export function AssignmentManagementPage({audience}:{audience?:string}={}) {
  const [page, setPage] = useState(0), [id, setId] = useState(''), [revision, setRevision] = useState(0), [locked, setLocked] = useState(false);
  const scopes = useManagementRead<WorkspacePage<ManagementScope>>(managementBase + '/scopes?page=' + page, undefined, revision);
  const visibleScopes=scopes.data?.content.filter(s=>!audience||(audience==='school'?s.mode==='SCHOOL':audience==='enterprise'?['COORDINATOR','HR'].includes(s.mode):false));
  const scope = visibleScopes?.find(s => s.id === id) || (!id ? visibleScopes?.[0] : undefined);
  const names = useOrganizationNames();
  const schoolTerms = useSchoolTermNames(scope?.schoolOrgId || '', !!scope && scope.mode === 'SCHOOL');
  const enterpriseOrg = scope?.mode !== 'SCHOOL' ? scope?.enterpriseOrgId || '' : '';
  const enterpriseSchools = (scopes.data?.content || [])
    .filter(item => item.mode !== 'SCHOOL' && item.enterpriseOrgId === enterpriseOrg)
    .map(item => item.schoolOrgId);
  const enterpriseTerms = useEnterpriseTermNames(enterpriseOrg, enterpriseSchools, !!scope && scope.mode !== 'SCHOOL' && !!enterpriseOrg);
  const terms = scope?.mode === 'SCHOOL' ? schoolTerms : enterpriseTerms;
  const termLabel = (item: ManagementScope) => (item.schoolOrgId === scope?.schoolOrgId && terms[item.termId]) || academicTermScopeLabel(item.termCode);
  const reset = useCallback(() => { setId(''); setRevision(n => n + 1); }, []);
  useEffect(() => {
    if (!scope || locked) return;
    const wait = Date.parse(scope.validUntil) - Date.now();
    const timer = window.setTimeout(() => { setId(''); setRevision(n => n + 1); }, Math.max(0, Math.min(wait + 10, 2_147_483_647)));
    return () => window.clearTimeout(timer);
  }, [scope?.id, scope?.validUntil, locked]);
  const scopePicker = <label>Phạm vi cấp quyền
    <select aria-label="Phạm vi cấp quyền" disabled={locked || scopes.loading} value={scope?.id || ''} onChange={e => setId(e.target.value)}>
      {!scope && <option value="">{scopes.loading ? 'Đang tải phạm vi…' : 'Chọn phạm vi…'}</option>}
      {scopes.data?.content.map(item => <option key={item.id} value={item.id}>
        {modeNames[item.mode]} · {names[item.schoolOrgId] || 'Nhà trường'} · {termLabel(item)}
        {item.enterpriseOrgId ? ' · ' + (names[item.enterpriseOrgId] || 'Doanh nghiệp ' + shortId(item.enterpriseOrgId)) : ''}
      </option>)}
    </select>
  </label>;
  const scopePager = !!scopes.data && scopes.data.totalPages > 1 && <ManagementPager data={scopes.data}
    disabled={locked || scopes.loading} change={next => { setId(''); setPage(next); }} />;
  return <div className="assignment-management assignment-workspace">
    <Notice message={scopes.error} tone="error" />
    {scope ? <EnterpriseScope key={scope.id + ':' + revision} scope={scope}
      schoolName={names[scope.schoolOrgId] || 'Nhà trường'} enterpriseName={scope.enterpriseOrgId ? names[scope.enterpriseOrgId] || 'Doanh nghiệp' : 'Doanh nghiệp'} scopePicker={scopePicker} scopePager={scopePager} locked={locked} lock={setLocked} reset={reset} />
      : <section className="panel assignment-scope-panel">
        {scopes.loading ? <LoadingState /> : scopes.data?.totalElements === 0
          ? <EmptyState title="Chưa có phạm vi cấp quyền phù hợp" description="Bạn cần ủy quyền hoặc phân công còn hiệu lực để quản lý phân công thực tập." />
          : scopePicker}
        <button type="button" className="secondary assignment-button" disabled={scopes.loading} onClick={reset}>
          <Icon name="refresh" size={16} />Tải lại phạm vi cấp quyền
        </button>
      </section>}
  </div>;
}
function EnterpriseScope({ scope, schoolName, enterpriseName, scopePicker, scopePager, locked, lock, reset }: {
  scope: ManagementScope; schoolName:string; enterpriseName:string; scopePicker: ReactNode; scopePager: ReactNode;
  locked: boolean; lock: (value: boolean) => void; reset: () => void;
}) {
  const [page, setPage] = useState(0), [enterprise, setEnterprise] = useState<string | null>(null);
  const options = useManagementRead<WorkspacePage<{ enterpriseOrgId: string; name: string; canConfirm: boolean }>>(scope.mode === 'SCHOOL'
    ? managementBase + '/enterprises?' + new URLSearchParams({ schoolOrgId: scope.schoolOrgId, termId: scope.termId, page: String(page) }) : null);
  const company = options.data?.content.find(option => option.enterpriseOrgId === enterprise)
    || (enterprise === null && options.data?.totalElements === 1 ? options.data.content[0] : undefined);
  const selected = scope.enterpriseOrgId || company?.enterpriseOrgId || '';
  return <>
    <section className="panel assignment-scope-panel">
      <div className="assignment-toolbar">
        {scopePicker}
        {scope.mode === 'SCHOOL' && <label>Doanh nghiệp
          <select aria-label="Doanh nghiệp" disabled={locked || options.loading} value={selected} onChange={e => setEnterprise(e.target.value)}>
            <option value="">{options.loading ? 'Đang tải doanh nghiệp…' : 'Chọn doanh nghiệp…'}</option>
            {options.data?.content.map(item => <option key={item.enterpriseOrgId} value={item.enterpriseOrgId}>
              {item.name}{item.canConfirm ? '' : ' · Chỉ tra cứu và thu hồi'}
            </option>)}
          </select>
        </label>}
        <button type="button" className="secondary assignment-button" disabled={locked} onClick={reset}>
          <Icon name="refresh" size={16} />Tải lại phạm vi cấp quyền
        </button>
      </div>
      <p className="assignment-validity"><Icon name="calendar" size={16} />
        <span>Phạm vi có hiệu lực đến <strong>{dateLabel(scope.validUntil)}</strong></span>
      </p>
      {scopePager}
      {!!options.data && options.data.totalPages > 1 && <ManagementPager data={options.data} disabled={locked || options.loading}
        change={next => { setEnterprise(''); setPage(next); }} />}
      <Notice message={options.error} tone="error" />
      {options.data?.totalElements === 0 && <p>Chưa có doanh nghiệp được xác minh trong kỳ này.</p>}
    </section>
    {selected && <ScopeManagement key={scope.id + ':' + selected} scope={scope} schoolName={schoolName} enterpriseName={company?.name || enterpriseName} enterprise={selected}
      canGrant={scope.mode !== 'SCHOOL' || !!company?.canConfirm} lock={lock} reset={reset} />}
  </>;
}
function ScopeManagement({ scope, schoolName, enterpriseName, enterprise, canGrant, lock, reset }: { scope: ManagementScope; schoolName: string; enterpriseName: string; enterprise: string; canGrant: boolean; lock: (value: boolean) => void; reset: () => void }) {
  const [page, setPage] = useState(0), [inactive, setInactive] = useState(false), [revision, setRevision] = useState(0), [message, setMessage] = useState('');
  const [selected, setSelected] = useState(''), [reason, setReason] = useState(''), [confirm, setConfirm] = useState(false);
  const context = scope.contextId || undefined;
  const query = new URLSearchParams({ schoolOrgId: scope.schoolOrgId, enterpriseOrgId: enterprise, termId: scope.termId }).toString();
  const command = useWorkflowCommand(context, reset, error => accessLost(error) || error instanceof ApiError && error.status === 404);
  const busy = command.busy || command.pending;
  useEffect(() => { lock(busy); return () => lock(false); }, [busy, lock]);
  const rows = useManagementRead<WorkspacePage<ManagedAssignment>>(managementBase + '/assignments?' + query + '&includeInactive=' + inactive + '&page=' + page, context, revision);
  useEffect(() => { if (rows.status === 403 || rows.status === 404) reset(); }, [rows.status, reset]);
  const detail = useManagementRead<ManagedAssignment>(selected ? managementBase + '/assignments/' + selected + '?' + query : null, context, revision);
  const changed = (text: string) => { setMessage(text); setSelected(''); setConfirm(false); setReason(''); setRevision(n => n + 1); };
  const open = (id: string) => { command.setMessage(''); setSelected(id); setConfirm(false); setReason(''); };
  const reload = () => { command.setMessage(''); setConfirm(false); setRevision(n => n + 1); };
  const reloadButton = <button className="secondary assignment-button" type="button" disabled={busy} onClick={reload}>
    <Icon name="refresh" size={16} />{selected ? 'Tải lại chi tiết' : 'Tải lại phân công'}
  </button>;
  const child = scope.mode === 'SCHOOL' ? 'Coordinator' : scope.mode === 'COORDINATOR' ? 'HR' : 'Mentor';
  return <>
    <Notice message={message} />
    {!selected && (command.message || busy) && <section className="panel assignment-feedback"><CommandFeedback command={command} /></section>}
    {scope.mode !== 'HR' && canGrant && <GrantAssignment scope={scope} enterprise={enterprise} query={query} command={command} changed={changed} />}
    {scope.mode === 'HR' && <MentorHandover scope={scope} query={query} command={command} changed={changed} />}
    {scope.mode === 'SCHOOL' && !canGrant && <Notice message="Doanh nghiệp hiện chỉ cho phép tra cứu và thu hồi phân công đã cấp." />}
    <section className="panel assignment-list-panel">
      <header className="assignment-list-heading">
        <h2>Phân công {child} đã cấp</h2>
        {rows.data && <span>{rows.data.totalElements.toLocaleString('vi-VN')} phân công</span>}
      </header>
      <div className="assignment-list-tools">
        <label className="assignment-check"><input type="checkbox" checked={inactive} disabled={busy} onChange={e => { setInactive(e.target.checked); setPage(0); setSelected(''); }} />Bao gồm phân công đã thu hồi</label>
        {!selected && reloadButton}
      </div>
      {rows.loading && <LoadingState />}<Notice message={rows.error} tone="error" />
      {!!rows.data?.content.length && <div className="assignment-table" tabIndex={0} role="region" aria-label="Bảng phân công">
        <table role="table"><thead role="rowgroup"><tr role="row">
          <th scope="col">Người nhận</th><th scope="col">Phạm vi</th><th scope="col">Hiệu lực</th><th scope="col" aria-label="Chi tiết" />
        </tr></thead><tbody role="rowgroup">
          {rows.data.content.map(row => <tr role="row" key={row.assignment.id} {...recordRow(() => open(row.assignment.id), busy)} tabIndex={-1}>
            <td role="cell"><strong>{row.displayName}</strong></td>
            <td role="cell">{row.assignment.scope.groupId ? 'Nhóm ' + shortId(row.assignment.scope.groupId) : 'Toàn phạm vi'}
              {row.assignment.scope.caseId && <small>Hồ sơ {shortId(row.assignment.scope.caseId)}</small>}</td>
            <td role="cell"><AssignmentStatus row={row} /><small>Đến {formatDateDMY(row.assignment.validUntil)}</small></td>
            <td role="cell"><button type="button" className="secondary assignment-open" disabled={busy} aria-haspopup="dialog"
              aria-label="Chi tiết phân công" title="Chi tiết phân công" onClick={() => open(row.assignment.id)}>
              <Icon name="chevron-right" size={18} />
            </button></td>
          </tr>)}
        </tbody></table>
      </div>}
      {rows.data?.totalElements === 0 && <p className="assignment-empty">Chưa có phân công {child} trong phạm vi này.</p>}
      {!!rows.data && rows.data.totalPages > 1 && <ManagementPager data={rows.data} disabled={busy || rows.loading} change={next => { setPage(next); setSelected(''); }} />}
    </section>
    {selected && <WorkflowDetailDialog label="Thông tin phân công" className="assignment-detail-dialog" compact blocked={busy} onClose={() => setSelected('')}>
      <header className="candidate-dialog-header"><h2>Chi tiết phân công</h2>
        <button type="button" className="secondary assignment-button" disabled={busy} onClick={() => setSelected('')}>
          <Icon name="close" size={16} />Đóng
        </button>
      </header>
      <section className="assignment-detail-content" aria-label="Chi tiết phân công">
        <Notice message={detail.error} tone="error" /><CommandFeedback command={command} />
        {detail.loading && <LoadingState />}
        {detail.data && <>
          <div className="assignment-list-heading"><h3>{detail.data.displayName}</h3><AssignmentStatus row={detail.data} /></div>
          <dl className="assignment-facts">
            <div><dt>Căn cứ quyết định</dt><dd>{assignmentDecisionLabel(detail.data.assignment.decisionRef)}</dd></div>
            <div><dt>Hiệu lực từ</dt><dd>{dateLabel(detail.data.assignment.validFrom)}</dd></div>
            <div><dt>Hiệu lực đến</dt><dd>{dateLabel(detail.data.assignment.validUntil)}</dd></div>
          </dl>
          {detail.data.canRevoke && <form className="assignment-revoke" onSubmit={e => {
            e.preventDefault();
            if (!detail.data || !confirm || !/^[A-Z0-9_]{3,64}$/.test(reason)) return;
            command.run('/t3/context-assignments/' + detail.data.assignment.id, {
              expectedVersion: detail.data.assignment.version, reasonCode: reason,
            }, () => changed('Đã thu hồi phân công. Quyền phụ thuộc được kiểm tra lại; người bị ảnh hưởng cần đăng nhập lại.'), 'DELETE');
          }}>
            <fieldset disabled={busy}>
              <label>Mã lý do thu hồi<input value={reason} onChange={e => setReason(e.target.value.toUpperCase())} minLength={3} maxLength={64} pattern="[A-Z0-9_]{3,64}" required /></label>
              <label className="assignment-check"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} />Tôi xác nhận thu hồi và hiểu ảnh hưởng tới quyền phụ thuộc.</label>
              <button disabled={!confirm || !/^[A-Z0-9_]{3,64}$/.test(reason)}>Thu hồi phân công</button>
            </fieldset>
          </form>}
        </>}
        {reloadButton}
      </section>
    </WorkflowDetailDialog>}
  </>;
}
