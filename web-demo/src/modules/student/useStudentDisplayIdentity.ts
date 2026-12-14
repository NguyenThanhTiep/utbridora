import { useCallback, useEffect, useState } from 'react';
import type { Grant } from '../../api';
import { getMyAcademicIdentity, type AcademicIdentity } from './api';
import { useStudentTerm } from './preferences';

// Display-only self identity. Never replace Me.displayName (the account alias).
export function useStudentDisplayIdentity(userId: string, schools: Grant[], enabled: boolean) {
  const scopeKey = schools.map(school => school.organizationId).sort().join(',');
  const scope = useStudentTerm(enabled ? schools : []);
  const [selection, setSelection] = useState<{ owner: string; scopes: string; termId: string } | null>(null);
  const selectTerm = useCallback((termId: string) => {
    setSelection(previous => previous?.owner === userId && previous.scopes === scopeKey && previous.termId === termId
      ? previous : { owner: userId, scopes: scopeKey, termId });
  }, [userId, scopeKey]);
  const selected = selection?.owner === userId && selection.scopes === scopeKey ? selection.termId : scope.termId;
  const term = enabled ? scope.terms?.find(item => item.termId === selected && schools.some(school => school.organizationId === item.schoolOrgId)) : undefined;
  const key = enabled && term ? [userId, scopeKey, term.schoolOrgId, term.termId].join('|') : '';
  const [loaded, setLoaded] = useState<{ key: string; identity: AcademicIdentity } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoaded(null);
    if (key && term) void getMyAcademicIdentity(term.termId, controller.signal).then(value => {
      if (controller.signal.aborted || value.studentUserId !== userId || value.termId !== term.termId || value.schoolOrgId !== term.schoolOrgId
        || typeof value.fullName !== 'string' || !value.fullName.trim() || typeof value.studentCode !== 'string' || !value.studentCode.trim()) return;
      setLoaded({ key, identity: { ...value, fullName: value.fullName.trim(), studentCode: value.studentCode.trim() } });
    }).catch(() => { /* Keep the account alias when academic identity is unavailable. */ });
    return () => controller.abort();
  }, [key, userId, term?.termId, term?.schoolOrgId]);
  return { identity: key && loaded?.key === key ? loaded.identity : null, selectTerm };
}
