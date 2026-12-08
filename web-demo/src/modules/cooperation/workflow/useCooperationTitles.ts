import type { Cooperation } from './types';

/** Use the scoped list projection; schools only receive the most recently submitted title. */
export function useCooperationTitles(org: string, enabled: boolean, items: Cooperation[]): { key: string; names: Record<string, string>; loading: boolean } {
  const key = org + ':' + enabled + ':' + items.map(item => item.cooperationId + '/' + item.version).join(',');
  const names = enabled ? Object.fromEntries(items
    .filter(item => item.demandTitle?.trim())
    .map(item => [item.cooperationId, item.demandTitle!.trim()])) : {};
  return { key, names, loading: false };
}
