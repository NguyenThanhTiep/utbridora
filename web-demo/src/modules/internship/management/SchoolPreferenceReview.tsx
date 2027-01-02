import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon, Notice } from '../../../components';
import { academicTermScopeLabel } from '../../../ui/academicTerms';
import { formatDateDMY } from '../../../ui/dateFormat';
import { scopedRead } from '../../cooperation/proposals/api';
import { WorkflowDetailDialog } from '../../cooperation/ui/WorkflowDetailDialog';
import { recordRow } from '../../cooperation/ui/recordRow';
import { useSchoolTermNames } from '../../cooperation/workflow/useSchoolTermNames';
import { useOrganizationNames } from '../../useOrganizationNames';
import type { WorkspacePage } from '../types';
import { accessLost, workflowError } from '../workflow-api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { ManagementPager, shortId, dateLabel, useManagementRead } from './read';
import './school-preference-review.css';

type Scope = { schoolOrgId: string; termId: string; termCode: string };
type Preference = { preferenceId: string; studentUserId: string; schoolOrgId: string; termId: string; opportunityId: string; version: number; status: string; message: string | null; createdAt: string; reviewedAt: string | null; withdrawnAt: string | null;
  display?: { fullName?: string; studentCode?: string; opportunityTitle?: string } };
const names: Record<string,string> = { SUBMITTED: 'Chờ rà soát', REVIEWED: 'Đã rà soát', WITHDRAWN: 'Sinh viên đã rút' };

function PreferenceBadge({ status }: { status: string }) {
  return <span className="preference-review-badge" data-status={status}>{names[status] || status}</span>;
}

function PreferenceLabels({ item }: { item: Preference }) {
  const fullName = item.display?.fullName?.trim();
  const code = item.display?.studentCode?.trim();
  const title = item.display?.opportunityTitle?.trim();
  return <div className="preference-review-labels">
    <strong>{fullName || (code ? 'MSSV ' + code : 'Sinh viên ' + shortId(item.studentUserId))}</strong>
    {fullName && code && <small>MSSV {code}</small>}
    <span>{title || 'Cơ hội ' + shortId(item.opportunityId)}</span>
  </div>;
}

export function SchoolPreferenceReview() {
  const [page,setPage]=useState(0),[selected,setSelected]=useState<string | null>(null),[revision,setRevision]=useState(0),[locked,setLocked]=useState(false);
  const scopes=useManagementRead<WorkspacePage<Scope>>('/school/preferences/scopes?page='+page,undefined,revision);
  const scope = selected === null && scopes.data?.totalElements === 1
    ? scopes.data.content[0]
    : scopes.data?.content.find(item => item.schoolOrgId + ':' + item.termId === selected);
  const scopeKey = scope ? scope.schoolOrgId + ':' + scope.termId : '';
  const orgs = useOrganizationNames();
  const schoolId = scope?.schoolOrgId || scopes.data?.content[0]?.schoolOrgId || '';
  const termNames = useSchoolTermNames(schoolId, !!schoolId);
  const refreshScopes = () => { setSelected(''); setRevision(n => n + 1); };
  const scopeTermName = (item: Scope) => (item.schoolOrgId === schoolId && termNames[item.termId]) || academicTermScopeLabel(item.termCode);

  return <div className="school-preference-review">
    <section className="panel preference-review-scope">
      <Notice message={scopes.error} tone="error" />
      <div className="preference-review-toolbar">
        <label>Phạm vi rà soát nguyện vọng
          <select aria-label="Phạm vi rà soát nguyện vọng" value={scopeKey} disabled={locked || scopes.loading}
            onChange={event => setSelected(event.target.value)}>
            <option value="">Chọn trường và kỳ…</option>
            {scopes.data?.content.map(item => <option key={item.schoolOrgId + ':' + item.termId} value={item.schoolOrgId + ':' + item.termId}
              title={item.termCode}>{orgs[item.schoolOrgId] || 'Trường ' + shortId(item.schoolOrgId)} · {scopeTermName(item)}</option>)}
          </select>
        </label>
        <button className="secondary preference-review-button" disabled={locked || scopes.loading} onClick={refreshScopes}>
          <Icon name="refresh" size={17} />Xác nhận lại quyền rà soát
        </button>
      </div>
      {scopes.loading && <p role="status">Đang tải phạm vi rà soát…</p>}
      {scopes.data?.totalElements === 0 && <p>Chưa có quyền rà soát nguyện vọng còn hiệu lực.</p>}
      {!!scopes.data && scopes.data.totalPages > 1 && <ManagementPager data={scopes.data} disabled={locked || scopes.loading}
        change={next => { setSelected(''); setPage(next); }} />}
    </section>
    {scope && <PreferenceScope key={scopeKey + ':' + revision} scope={scope} title={scopeTermName(scope)} lock={setLocked} denied={refreshScopes} />}
  </div>;
}
function PreferenceScope({scope,title,lock,denied}:{scope:Scope;title:string;lock:(v:boolean)=>void;denied:()=>void}) {
  const [page,setPage]=useState(0),[status,setStatus]=useState(''),[revision,setRevision]=useState(0),[id,setId]=useState('');
  const [rows,setRows]=useState<WorkspacePage<Preference>>(),[detail,setDetail]=useState<Preference>(),[error,setError]=useState(''),[reason,setReason]=useState(''),[confirm,setConfirm]=useState(false),[saved,setSaved]=useState('');
  const [loading,setLoading]=useState(false),[stale,setStale]=useState(false);
  const command=useWorkflowCommand(undefined,denied,e=>accessLost(e) || e instanceof ApiError && e.status===404);
  const busy=command.busy || command.pending;
  useEffect(()=>{lock(busy);return ()=>lock(false);},[busy,lock]);
  useEffect(()=>{if(command.failureStatus===409)setStale(true);},[command.failureStatus]);
  useEffect(()=>{const c=new AbortController();setRows(undefined);setDetail(undefined);setError('');setLoading(true);
    const query=new URLSearchParams({termId:scope.termId,page:String(page),...(status?{status}:{})});
    void scopedRead<WorkspacePage<Preference>>(scope.schoolOrgId,'/school/preferences?'+query,c.signal).then(value=>{
      if(c.signal.aborted)return;if(value.content.some(v=>v.schoolOrgId!==scope.schoolOrgId || v.termId!==scope.termId)){denied();return;}setRows(value);
    }).catch(e=>{if(!c.signal.aborted){if(accessLost(e) || e instanceof ApiError && e.status===404)denied();else setError(workflowError(e));}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return ()=>c.abort();
  },[scope.schoolOrgId,scope.termId,page,status,revision]);
  useEffect(()=>{if(!id)return;const c=new AbortController();setDetail(undefined);setConfirm(false);
    void scopedRead<Preference>(scope.schoolOrgId,'/school/preferences/'+id,c.signal).then(v=>{
      if(c.signal.aborted)return;if(v.preferenceId!==id || v.schoolOrgId!==scope.schoolOrgId || v.termId!==scope.termId){denied();return;}setDetail(v);setStale(false);
    }).catch(e=>{if(!c.signal.aborted){if(accessLost(e) || e instanceof ApiError && e.status===404)denied();else setError(workflowError(e));}});return ()=>c.abort();
  },[id,revision,scope.schoolOrgId,scope.termId]);
  useEffect(()=>{const refresh=()=>{if(!document.hidden && !busy)setRevision(n=>n+1);};window.addEventListener('focus',refresh);return ()=>window.removeEventListener('focus',refresh);},[busy]);
  const reload = () => { command.setMessage(''); setRevision(n => n + 1); };
  const reloadButton = <button type="button" className="secondary preference-review-button" disabled={busy} onClick={reload}>
    <Icon name="refresh" size={17} />Tải lại nguyện vọng
  </button>;
  const open = (preferenceId: string) => {
    setId(preferenceId);
    setReason('');
    setSaved('');
    setConfirm(false);
    setError('');
  };

  return <section className="panel preference-review-results">
    <header className="preference-review-heading">
      <span className="preference-review-icon"><Icon name="graduation" size={20} /></span>
      <div><h2>Danh sách nguyện vọng</h2><p>{title}</p></div>
      {rows && <span className="preference-review-total">{rows.totalElements.toLocaleString('vi-VN')} nguyện vọng</span>}
    </header>
    {!id && <Notice message={error} tone="error" />}
    <div className="preference-review-toolbar">
      <label>Trạng thái nguyện vọng
        <select aria-label="Trạng thái nguyện vọng" disabled={busy} value={status} onChange={event => {
          setStatus(event.target.value);
          setPage(0);
          setId('');
        }}>
          <option value="">Tất cả</option>
          {Object.entries(names).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      {!id && reloadButton}
    </div>

    {loading && <p className="preference-review-empty" role="status">Đang tải nguyện vọng…</p>}
    {!!rows?.content.length && <div className="preference-review-table" role="region" aria-label="Bảng nguyện vọng" tabIndex={0}><table role="table">
      <thead role="rowgroup"><tr role="row"><th scope="col">Sinh viên và cơ hội</th><th scope="col">Trạng thái</th><th scope="col">Ngày gửi</th>
        <th scope="col"><span className="preference-review-sr-only">Xem chi tiết</span></th></tr></thead>
      <tbody role="rowgroup">{rows.content.map(item => <tr role="row" key={item.preferenceId} {...recordRow(() => open(item.preferenceId), busy)} tabIndex={-1}>
        <td role="cell"><PreferenceLabels item={item} /></td>
        <td role="cell"><PreferenceBadge status={item.status} /></td>
        <td role="cell"><time dateTime={item.createdAt}>{formatDateDMY(item.createdAt)}</time></td>
        <td role="cell"><button className="secondary preference-review-open" type="button" aria-label="Xem nguyện vọng"
          title="Xem nguyện vọng" aria-haspopup="dialog" disabled={busy} onClick={() => open(item.preferenceId)}>
          <Icon name="chevron-right" size={18} />
        </button></td>
      </tr>)}</tbody>
    </table></div>}
    {rows && !rows.content.length && <div className="preference-review-empty">
      <Icon name="search" size={22} /><strong>Chưa có nguyện vọng trong bộ lọc này.</strong>
    </div>}
    {rows && rows.totalPages > 1 && <ManagementPager data={rows} disabled={busy || loading} change={next => { setPage(next); setId(''); }} />}

    {id && <WorkflowDetailDialog label="Nguyện vọng sinh viên" className="preference-review-dialog" compact blocked={busy} onClose={() => setId('')}>
      <header className="candidate-dialog-header">
        <h2>Chi tiết nguyện vọng</h2>
        <button type="button" className="secondary preference-review-button" disabled={busy} onClick={() => setId('')}>
          <Icon name="close" size={16} />Đóng
        </button>
      </header>
      <div className="preference-review-detail">
        <Notice message={error} tone="error" />
        <Notice message={saved} />
        <CommandFeedback command={command} />
        {!detail && !error && <p role="status">Đang tải chi tiết…</p>}
        {detail && <section className="preference-review-record" aria-label="Chi tiết nguyện vọng">
          <PreferenceLabels item={detail} />
          <div className="preference-review-record-heading"><PreferenceBadge status={detail.status} /><span>Ngày gửi {dateLabel(detail.createdAt)}</span></div>
          <div className="preference-review-note"><h3>Lời nhắn của sinh viên</h3><p>{detail.message || 'Không có lời nhắn'}</p></div>
          {detail.reviewedAt && <p>Đã rà soát {dateLabel(detail.reviewedAt)}</p>}
          {detail.withdrawnAt && <p>Đã rút {dateLabel(detail.withdrawnAt)}</p>}
          {stale && <p role="alert">Nguyện vọng đã thay đổi. Hãy tải lại trước khi tiếp tục rà soát.</p>}
          {detail.status === 'SUBMITTED' && <form className="preference-review-form" onSubmit={event => {
            event.preventDefault();
            if (!confirm || stale) return;
            command.run<Preference>('/school/preferences/' + detail.preferenceId + '/review', {
              expectedVersion: detail.version, reasonCode: reason,
            }, value => {
              if (value.preferenceId !== detail.preferenceId || value.schoolOrgId !== scope.schoolOrgId || value.termId !== scope.termId) {
                denied();
                return;
              }
              setConfirm(false);
              setSaved('Đã ghi nhận rà soát nguyện vọng.');
              setRevision(n => n + 1);
            });
          }}>
            <fieldset disabled={busy || stale}>
              <label>Mã lý do rà soát<input aria-label="Mã lý do rà soát" value={reason} onChange={event => setReason(event.target.value.toUpperCase())}
                pattern="[A-Z0-9_]{3,64}" minLength={3} maxLength={64} required aria-describedby="preference-reason-hint" /></label>
              <small id="preference-reason-hint" className="muted" role={reason && !/^[A-Z0-9_]{3,64}$/.test(reason) ? 'alert' : undefined}>Chỉ dùng chữ in hoa, chữ số và dấu gạch dưới, 3–64 ký tự. Ví dụ: DU_DIEU_KIEN.</small>
              <label className="preference-review-confirm"><input type="checkbox" checked={confirm}
                onChange={event => setConfirm(event.target.checked)} />Tôi xác nhận đã rà soát ý định này.</label>
              <button disabled={!confirm || !/^[A-Z0-9_]{3,64}$/.test(reason)}>Ghi nhận đã rà soát</button>
            </fieldset>
          </form>}
        </section>}
        {reloadButton}
      </div>
    </WorkflowDetailDialog>}
  </section>;
}
