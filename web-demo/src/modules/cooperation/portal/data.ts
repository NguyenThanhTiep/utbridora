import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api';
import { workflowError } from '../proposals/api';
import type { Demand } from '../types';
import type { CooperationRecord, VerificationRecord } from '../WorkflowViews';
import type { PortalSide } from './navigation';
import { cooperationInScope, demandInScope, scopeQuery } from './scope';

export type Resource<T> = { items: T[]; loading: boolean; error: string };
export type ScopeSchool = { schoolOrgId: string; name: string };
type Data = { key: string; demands: Resource<Demand>; cooperations: Resource<CooperationRecord>; verifications: Resource<VerificationRecord> };
const empty = <T,>(loading = true): Resource<T> => ({ items: [], loading, error: '' });

/** Read every page before showing totals; a single page never stands in for a global KPI. */
export async function readAll<T>(org: string, path: string, signal: AbortSignal): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; ; page++) {
    const value = await api<{ content: T[]; totalPages: number }>(`${path}${path.includes('?') ? '&' : '?'}page=${page}&size=100`,
      { signal, headers: { 'X-Organization-Id': org } });
    if (!Number.isInteger(value.totalPages) || value.totalPages < 0) {
      throw new Error('Không thể tải đầy đủ danh sách.');
    }
    rows.push(...value.content);
    if (page + 1 >= value.totalPages) return rows;
    if (page >= 10000) throw new Error('Không thể tải đầy đủ danh sách.');
  }
}

export function usePortalRefresh() {
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const refreshVisible = () => { if (!document.hidden) reload(); };
    const timer = window.setInterval(refreshVisible, 30000);
    window.addEventListener('cooperation-updated', reload);
    window.addEventListener('cooperation-data-updated', reload);
    window.addEventListener('focus', refreshVisible); document.addEventListener('visibilitychange', refreshVisible);
    return () => { window.clearInterval(timer); window.removeEventListener('cooperation-updated', reload); window.removeEventListener('cooperation-data-updated', reload);
      window.removeEventListener('focus', refreshVisible); document.removeEventListener('visibilitychange', refreshVisible); };
  }, [reload]);
  return { revision, reload };
}

export function useApprovedScopeSchools(org: string, revision: number) {
  const [state, setState] = useState<{ org: string; schools: Resource<ScopeSchool> }>({ org: '', schools: empty() });
  useEffect(() => {
    if (!org) return;
    const controller = new AbortController();
    void readAll<ScopeSchool>(org, '/enterprise/demand-references/schools?approvedOnly=true', controller.signal)
      .then(items => { if (!controller.signal.aborted) setState({ org, schools: { items, loading: false, error: '' } }); })
      .catch(error => { if (!controller.signal.aborted) setState({ org, schools: { items: [], loading: false, error: workflowError(error) } }); });
    return () => controller.abort();
  }, [org, revision]);
  return state.org === org ? state.schools : empty<ScopeSchool>();
}

export function usePortalData(org: string, side: PortalSide, termId = '', schoolOrgId = '', revision = 0, enabled = true) {
  const key = side + ':' + org + ':' + schoolOrgId + ':' + termId;
  const [data, setData] = useState<Data>({ key: '', demands: empty(), cooperations: empty(), verifications: empty() });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    // Background refresh must not unmount a form with an uncertain command still awaiting retry.
    setData(previous => previous.key === key ? previous : { key, demands: empty(side === 'enterprise'), cooperations: empty(), verifications: empty() });
    function load<T>(name: 'demands' | 'cooperations' | 'verifications', path: string, matches?: (item: T) => boolean) {
      void readAll<T>(org, path, controller.signal).then(items => {
        if (!controller.signal.aborted) setData(old => ({ ...old, [name]: { items: matches ? items.filter(matches) : items, loading: false, error: '' } }));
      }).catch(error => {
        if (!controller.signal.aborted) setData(old => ({ ...old, [name]: { items: [], loading: false, error: workflowError(error) } }));
      });
    }
    const scope = { schoolOrgId, termId }, query = scopeQuery(scope).toString();
    if (side === 'enterprise') load<Demand>('demands', '/enterprise/demands' + (query ? '?' + query : ''), row => demandInScope(row, scope));
    const cooperationQuery = scopeQuery(scope);
    if (side === 'enterprise') cooperationQuery.set('includeDecisionTime', 'true');
    load<CooperationRecord>('cooperations', `/${side}/cooperations${cooperationQuery.size ? '?' + cooperationQuery : ''}`,
      row => cooperationInScope(row, scope));
    load<VerificationRecord>('verifications', `/${side}/verifications${schoolOrgId ? '?' + new URLSearchParams({ schoolOrgId }) : ''}`,
      row => !schoolOrgId || row.data.schoolOrgId === schoolOrgId);
    return () => controller.abort();
  }, [key, org, side, termId, schoolOrgId, revision, enabled]);
  return data.key === key ? data : { key, demands: empty<Demand>(), cooperations: empty<CooperationRecord>(), verifications: empty<VerificationRecord>() };
}
