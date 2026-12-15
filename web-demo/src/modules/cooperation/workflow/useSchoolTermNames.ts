import { useEffect, useState } from 'react';
import { readAll } from '../portal/data';
import { academicTermDisplay, academicTermLabel, type AcademicTermReference } from '../../../ui/academicTerms';

export function useEnterpriseTermNames(org: string, schoolIds: string[], enabled: boolean) {
  const key = enabled ? org + ':' + [...new Set(schoolIds.filter(Boolean))].sort().join(',') : '';
  const [result, setResult] = useState<{ key: string; names: Record<string, string> }>({ key: '', names: {} });
  useEffect(() => {
    const ids = [...new Set(schoolIds.filter(Boolean))].sort();
    if (!enabled || !ids.length) return;
    const controller = new AbortController();
    void Promise.allSettled(ids.map(schoolOrgId => readAll<AcademicTermReference & { termId: string }>(org,
      '/enterprise/demand-references/terms?' + new URLSearchParams({ schoolOrgId }), controller.signal)))
      .then(settled => {
        if (controller.signal.aborted) return;
        const entries: [string, string][] = [];
        for (const item of settled) {
          if (item.status === 'fulfilled') {
            for (const row of item.value) {
              if (row.termId && row.termCode) entries.push([row.termId, academicTermDisplay(row).name]);
            }
          }
        }
        setResult({ key, names: Object.fromEntries(entries) });
      });
    return () => controller.abort();
  }, [org, key, enabled]);
  return enabled && result.key === key ? result.names : {};
}

export function useSchoolTermNames(org: string, enabled: boolean) {
  const [result, setResult] = useState<{ org: string; names: Record<string, string> }>({ org: '', names: {} });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void readAll<AcademicTermReference & { termId: string; schoolOrgId: string }>(org,
      '/terms?' + new URLSearchParams({ schoolOrgId: org }), controller.signal)
      .then(rows => {
        if (!controller.signal.aborted) setResult({ org, names: Object.fromEntries(rows
          .filter(row => row.schoolOrgId === org && row.termId && row.termCode).map(row => [row.termId, academicTermLabel(row)])) });
      }).catch(() => { if (!controller.signal.aborted) setResult({ org, names: {} }); });
    return () => controller.abort();
  }, [org, enabled]);
  return enabled && result.org === org ? result.names : {};
}
