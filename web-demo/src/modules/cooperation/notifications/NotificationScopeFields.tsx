import { useEffect, useId, useState } from 'react';
import { Icon, Notice } from '../../../components';
import { readAll, type Resource, type ScopeSchool } from '../portal/data';
import type { PortalSide } from '../portal/navigation';
import { workflowError } from '../proposals/api';
import { academicTermLabel, type AcademicTermReference } from '../../../ui/academicTerms';

type Term = AcademicTermReference & { termId: string; status?: string };
const termStatusSuffix = (status?: string) => (status === 'CLOSED' ? ' (Đã đóng)' : status === 'DRAFT' ? ' (Nháp)' : '');
export function NotificationScopeFields({ org, side, schoolOrgId, termId, schools, unapprovedScope, openVerification, change }: {
  org: string; side: PortalSide; schoolOrgId: string; termId: string; schools: Resource<ScopeSchool>; unapprovedScope: boolean;
  openVerification?: () => void; change: (school: string, term: string) => void;
}) {
  const id = useId();
  const [terms, setTerms] = useState<Term[]>([]), [error, setError] = useState('');
  const noApprovedSchools = !schools.loading && !schools.error && schools.items.length === 0;
  const guidance = unapprovedScope ? 'Doanh nghiệp chưa được trường đã chọn xác minh.' : 'Chưa có trường nào xác minh doanh nghiệp.';
  useEffect(() => {
    setTerms([]); setError(''); if (!schoolOrgId) return;
    const c = new AbortController();
    const path = side === 'enterprise' ? '/enterprise/demand-references/terms' : '/terms';
    void readAll<Term>(org, path + '?' + new URLSearchParams({ schoolOrgId }), c.signal)
      .then(rows => { if (!c.signal.aborted) setTerms(rows); }).catch(reason => { if (!c.signal.aborted) setError(workflowError(reason)); });
    return () => c.abort();
  }, [org, side, schoolOrgId]);
  return <><div className="notification-scope" role="group" aria-label="Phạm vi dữ liệu"><div className="notification-scope-fields">
    {side === 'enterprise' && <div className="portal-school-filter">
      {noApprovedSchools && openVerification ? <button type="button" className="secondary portal-school-verification" onClick={openVerification} aria-describedby={id + '-verification'}>
        <Icon name="shield" size={16} /> Xác minh theo trường
      </button> : <><label htmlFor={id + '-school'}>Trường theo dõi</label><select id={id + '-school'} value={schoolOrgId}
        disabled={!schools.items.length} onChange={event => change(event.target.value, '')}>
        <option value="">{schools.loading ? 'Đang tải trường…' : schools.error ? 'Chưa tải được trường' : noApprovedSchools ? 'Chưa có trường xác minh' : 'Tất cả trường'}</option>
        {schools.items.map(school => <option key={school.schoolOrgId} value={school.schoolOrgId}>{school.name}</option>)}
      </select></>}
      {(unapprovedScope || noApprovedSchools) && <div id={id + '-verification'} className="portal-school-guidance">
        <span role="status">{guidance}</span>
        {unapprovedScope && !noApprovedSchools && openVerification && <button type="button" onClick={openVerification}>Xác minh theo trường</button>}
      </div>}
    </div>}
    <div className="portal-term-field"><span className="portal-term-icon" aria-hidden="true"><Icon name="calendar" size={18} /></span><label htmlFor={id + '-term'}>Kỳ theo dõi</label><select id={id + '-term'} value={termId} disabled={!schoolOrgId}
      onChange={event => change(schoolOrgId, event.target.value)}><option value="">Tất cả kỳ</option>
      {terms.map(term => <option key={term.termId} value={term.termId} title={term.termCode}>{academicTermLabel(term)}{termStatusSuffix(term.status)}</option>)}
    </select></div></div></div>
    {(schools.error || error) && <div className="portal-context-error"><Notice message={schools.error || error} tone="error" /></div>}
  </>;
}
