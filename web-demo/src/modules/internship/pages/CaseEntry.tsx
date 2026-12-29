import { useEffect, useMemo, useState } from 'react';
import { type Me, type Grant } from '../../../api';
import { Notice } from '../../../components';
import { InternshipWorkspace } from './InternshipWorkspace';
import { readCase, type CaseRef } from '../cases';
import { ScopeOperations } from './OperationsPage';
import type { OperationsScope } from '../operations-types';
import { CaseStatus } from './CaseStatus';
import {WeeklyReports} from './WeeklyReports';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';
import { StudentCaseOverview } from '../../student/pages/StudentCaseOverview';

/** Deep link remains a T3 read: the Placement link itself confers no case/task authority. */
export function CaseEntry({ caseId, me, grants }: { caseId: string; me: Me; grants: Grant[] }) {
  const focusedReport=useNoticeFocus('case');
  const [operations, setOperations] = useState(true);
  const [value, setValue] = useState<CaseRef | null>(null), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  useEffect(() => {
    const c = new AbortController();setValue(null);setError('');
    void readCase(caseId, me, grants, c.signal).then(result => {
      if (c.signal.aborted) return;
      if (result.caseId !== caseId) {setError('Không thể xác nhận hồ sơ thực tập.');return;}
      setValue(result);
    }).catch(() => {if (!c.signal.aborted) setError('Không đọc được hồ sơ thực tập. Kiểm tra phân công và quyền truy cập hiện hành.');});
    return () => c.abort();
  }, [caseId, revision, me, grants]);
  const schoolGrant = value && grants.find(g=>g.role==='SCHOOL_STAFF' && g.organizationId===value.schoolOrgId && g.permissions.includes('t3:workspace:read'));
  const scope = useMemo<OperationsScope | null>(()=>value && schoolGrant ? {mode:'school',schoolId:value.schoolOrgId,enterpriseId:value.enterpriseOrgId,termId:value.termId,userId:me.userId,permissions:schoolGrant.permissions} : null,[value,schoolGrant,me.userId]);
  const followup = new URLSearchParams(location.search).get('followup');
  const student = me.memberships.every(m => m.role === 'STUDENT');
  const refresh = <button type="button" className="secondary t3-case-refresh-btn" onClick={() => setRevision(n => n + 1)}>Tải lại hồ sơ thực tập</button>;
  const status = value?.caseId === caseId && <CaseStatus value={value} />;
  if (student) return <StudentCaseOverview caseId={caseId} userId={me.userId} caseRef={value?.caseId === caseId ? value : null} status={status} error={<Notice message={error} tone="error" />} refresh={refresh} />;
  return <div className="stack t3-case-entry"><section className="panel t3-case-summary-card">
      <header className="t3-case-hero">
        <div className="t3-case-hero-main">
          <h2>Hồ sơ thực tập</h2>
          <div className="t3-case-hero-meta">{status}</div>
        </div>
        <div className="t3-case-hero-actions">{refresh}</div>
      </header><Notice message={error} tone="error" />
    {!value && !error && <p role="status">Đang kiểm tra quyền truy cập hồ sơ…</p>}
    </section>{value?.caseId === caseId && scope && (operations
      ? <ScopeOperations key={caseId+':'+revision} scope={scope} caseId={caseId} includePolicy={followup==='policy'} showQualityUnavailable={followup==='quality'} denied={()=>{setValue(null);setError('Quyền truy cập hồ sơ đã thay đổi. Hãy xác nhận lại quyền.');}} />
      : <button className="secondary" onClick={()=>setOperations(true)}>Mở vận hành hồ sơ theo quyền nhà trường</button>)}
    {value?.caseId===caseId&&scope&&focusedReport===caseId&&<WeeklyReports caseIds={[caseId]} student={false} mentor={false} denied={()=>{setValue(null);setError('Quyền truy cập hồ sơ đã thay đổi.');}}/>}
    {value?.caseId === caseId && !scope && me.memberships.some(m => m.role === 'ENTERPRISE')
      && <InternshipWorkspace me={me} grants={grants} initialCase={value} section="groups" topbarTarget={null} />}</div>;
}
