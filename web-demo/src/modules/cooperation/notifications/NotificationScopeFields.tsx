import { useEffect, useId, useState } from 'react';
import { Icon, Notice } from '../../../components';
import { readAll } from '../portal/data';
import type { PortalSide } from '../portal/navigation';
import { workflowError } from '../proposals/api';
import { academicTermLabel, type AcademicTermReference } from '../../../ui/academicTerms';

type School = { schoolOrgId: string; name: string };
type Term = AcademicTermReference & { termId: string; status?: string };
const termStatusSuffix = (status?: string) => (status === 'CLOSED' ? ' (Đã đóng)' : status === 'DRAFT' ? ' (Nháp)' : '');
export function NotificationScopeFields({ org, side, schoolOrgId, termId, change, relatedSchools, startVerification }: {
  org: string; side: PortalSide; schoolOrgId: string; termId: string; change: (school: string, term: string) => void;
  relatedSchools?: { ids: string[]; loading: boolean; error: string }; startVerification?: () => void;
}) {
  const id = useId();
  const choicesKey = org + ':' + (relatedSchools ? JSON.stringify([...relatedSchools.ids].sort()) : 'ALL');
  const choicesEnabled = !relatedSchools || (!relatedSchools.loading && !relatedSchools.error && relatedSchools.ids.length > 0);
  const [schoolChoices, setSchoolChoices] = useState<{ key: string; items: School[]; error: string } | null>(null);
  const [termChoices, setTermChoices] = useState<{ key: string; items: Term[]; error: string } | null>(null);
  const schools = schoolChoices?.key === choicesKey ? (relatedSchools
    ? relatedSchools.ids.map((schoolOrgId, index) => schoolChoices.items.find(row => row.schoolOrgId === schoolOrgId)
      || { schoolOrgId, name: 'Trường có hồ sơ ' + (index + 1) })
    : schoolChoices.items) : [];
  const singleSchool = !!relatedSchools && schools.length === 1 && (!schoolOrgId || schoolOrgId === schools[0].schoolOrgId);
  const effectiveSchoolId = schoolOrgId || (singleSchool ? schools[0].schoolOrgId : '');
  const termsKey = org + ':' + side + ':' + effectiveSchoolId;
  const terms = termChoices?.key === termsKey ? termChoices.items : [];
  const choicesError = schoolChoices?.key === choicesKey ? schoolChoices.error : '';
  const termError = termChoices?.key === termsKey ? termChoices.error : '';
  useEffect(() => {
    if (side !== 'enterprise' || !choicesEnabled) return;
    const c = new AbortController();
    void readAll<School>(org, '/enterprise/demand-references/schools', c.signal)
      .then(items => { if (!c.signal.aborted) setSchoolChoices({ key: choicesKey, items, error: '' }); })
      .catch(reason => { if (!c.signal.aborted) setSchoolChoices({ key: choicesKey, items: [], error: workflowError(reason) }); });
    return () => c.abort();
  }, [org, side, choicesKey, choicesEnabled]);
  useEffect(() => {
    if (!effectiveSchoolId) return;
    const c = new AbortController();
    const path = side === 'enterprise' ? '/enterprise/demand-references/terms' : '/terms';
    void readAll<Term>(org, path + '?' + new URLSearchParams({ schoolOrgId: effectiveSchoolId }), c.signal)
      .then(items => { if (!c.signal.aborted) setTermChoices({ key: termsKey, items, error: '' }); })
      .catch(reason => { if (!c.signal.aborted) setTermChoices({ key: termsKey, items: [], error: workflowError(reason) }); });
    return () => c.abort();
  }, [org, side, effectiveSchoolId, termsKey]);
  if (side === 'enterprise' && relatedSchools) {
    if (relatedSchools.loading) return <p className="overview-school-start" role="status">Đang tải các trường có hồ sơ…</p>;
    if (relatedSchools.error || choicesError) return <div className="portal-context-error"><Notice tone="error" message={relatedSchools.error || choicesError} /></div>;
    if (!relatedSchools.ids.length) return <div className="overview-school-start" role="note">
      <strong>Chưa có hồ sơ làm việc với nhà trường</strong>
      <p>Bắt đầu gửi hồ sơ xác minh tại trường bạn muốn hợp tác.</p>
      <button type="button" className="secondary" onClick={startVerification}><Icon name="plus" size={15} />Tạo hồ sơ xác minh với trường</button>
      {schoolOrgId && <button type="button" className="secondary" onClick={() => change('', '')}>Bỏ lọc trường</button>}
    </div>;
    if (relatedSchools.ids.length && schoolChoices?.key !== choicesKey) return <p className="overview-school-start" role="status">Đang tải tên các trường có hồ sơ…</p>;
  }
  return <><div className="notification-scope" role="group" aria-label="Phạm vi dữ liệu"><div className="notification-scope-fields">
    {side === 'enterprise' && <div><label htmlFor={id + '-school'}>Trường theo dõi</label>{singleSchool
      ? <output id={id + '-school'} className="portal-organization-name" title={schools[0].name}>{schools[0].name}</output>
      : <select id={id + '-school'} value={schoolOrgId} title={schools.find(s => s.schoolOrgId === schoolOrgId)?.name || 'Tất cả trường'}
      onChange={event => change(event.target.value, '')}><option value="">Tất cả trường</option>
      {schoolOrgId && !schools.some(school => school.schoolOrgId === schoolOrgId) && <option value={schoolOrgId}>Trường đang theo dõi</option>}
      {schools.map(school => <option key={school.schoolOrgId} value={school.schoolOrgId}>{school.name}</option>)}
    </select>}</div>}
    <div className="portal-term-field"><span className="portal-term-icon" aria-hidden="true"><Icon name="calendar" size={18} /></span><label htmlFor={id + '-term'}>Kỳ theo dõi</label><select id={id + '-term'} value={termId} disabled={!effectiveSchoolId}
      title={terms.find(t => t.termId === termId) ? academicTermLabel(terms.find(t => t.termId === termId)!) + termStatusSuffix(terms.find(t => t.termId === termId)!.status) : 'Tất cả kỳ'}
      onChange={event => change(effectiveSchoolId, event.target.value)}><option value="">Tất cả kỳ</option>
      {terms.map(term => <option key={term.termId} value={term.termId} title={term.termCode}>{academicTermLabel(term)}{termStatusSuffix(term.status)}</option>)}
    </select></div></div></div>
    {(choicesError || termError) && <div className="portal-context-error"><Notice message={choicesError || termError} tone="error" /></div>}
  </>;
}
