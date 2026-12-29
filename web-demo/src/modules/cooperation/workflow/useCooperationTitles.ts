import { useEffect, useState } from 'react';
import { api } from '../../../api';
import type { Cooperation, Detail } from './types';

// Shared by every panel on the page so the same cooperation version is read once; entries stay keyed by version.
const sharedTitles = { org: '', titles: new Map<string, { version: number; title: string }>() };
// A list that reloads (scope arrives, next page loads) reuses the pending read instead of cancelling and repeating it.
const pendingTitles = new Map<string, Promise<string | null>>();

function readTitle(org: string, item: Cooperation): Promise<string | null> {
  const saved = sharedTitles.org === org ? sharedTitles.titles.get(item.cooperationId) : undefined;
  if (saved?.version === item.version) return Promise.resolve(saved.title);
  const key = org + '|' + item.cooperationId + '|' + item.version;
  const pending = pendingTitles.get(key);
  if (pending) return pending;
  const read = api<Detail>('/school/cooperations/' + encodeURIComponent(item.cooperationId), { headers: { 'X-Organization-Id': org } })
    .then(detail => {
      if (detail.cooperation.cooperationId !== item.cooperationId || detail.cooperation.demandId !== item.demandId || detail.cooperation.schoolOrgId !== org
        || detail.cooperation.version !== item.version || detail.cooperation.state === 'DRAFT'
        || detail.demand.demandId !== item.demandId || detail.demand.data.schoolOrgId !== org) return null;
      const title = detail.demand.data.title.trim();
      if (!title) return null;
      if (sharedTitles.org === org) {
        sharedTitles.titles.delete(item.cooperationId);
        sharedTitles.titles.set(item.cooperationId, { version: item.version, title });
        if (sharedTitles.titles.size > 200) sharedTitles.titles.delete(sharedTitles.titles.keys().next().value!);
      }
      return title;
    })
    // A failed title lookup must not block the list or its detail action.
    .catch(() => null)
    .finally(() => pendingTitles.delete(key));
  pendingTitles.set(key, read);
  return read;
}

/** Resolve titles through the existing scoped read API; never use enterprise drafts for school labels. */
export function useCooperationTitles(org: string, enabled: boolean, items: Cooperation[]): { key: string; names: Record<string, string>; loading: boolean } {
  const key = org + ':' + enabled + ':' + items.map(item => item.cooperationId + '/' + item.version).join(',');
  const [result, setResult] = useState<{ key: string; names: Record<string, string>; loading: boolean }>({ key: '', names: {}, loading: false });
  useEffect(() => {
    let active = true;
    if (sharedTitles.org !== org) { sharedTitles.org = org; sharedTitles.titles = new Map(); }
    const names: Record<string, string> = {};
    const pending = enabled ? items.filter(item => {
      const saved = sharedTitles.titles.get(item.cooperationId);
      if (saved?.version === item.version) { names[item.cooperationId] = saved.title; return false; }
      return true;
    }) : [];
    setResult({ key, names, loading: pending.length > 0 });
    let next = 0;
    async function worker() {
      while (active && next < pending.length) {
        const item = pending[next++];
        const title = await readTitle(org, item);
        if (!active) return;
        if (title) setResult(old => old.key === key ? { ...old, names: { ...old.names, [item.cooperationId]: title } } : old);
      }
    }
    void Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker)).then(() => {
      if (active) setResult(old => old.key === key ? { ...old, loading: false } : old);
    });
    return () => { active = false; };
  }, [key, org, enabled]);
  return result.key === key ? result : { key, names: {}, loading: enabled && items.length > 0 };
}
