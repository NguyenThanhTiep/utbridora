import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import type { SkillCatalog } from './demand/skillCatalog';
export { formatCriterionDisplay, resolveMajorLabel, resolveSkillLabel } from './referenceLabels';

export type MajorOption = {
  code: string;
  name: string;
  status?: string;
};

export function readDemandMajors(org: string, schoolOrgId: string, termId: string, signal: AbortSignal) {
  return api<MajorOption[]>(`/enterprise/demand-references/majors?${new URLSearchParams({ schoolOrgId, termId })}`,
    { signal, headers: { 'X-Organization-Id': org } });
}

let cachedSkillNames: Record<string, string> | null = null;
let inFlightSkillLoad: Promise<Record<string, string>> | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('session-expired', () => {
    cachedSkillNames = null;
    inFlightSkillLoad = null;
  });
}

async function loadAllTaxonomySkillNames(): Promise<Record<string, string>> {
  if (cachedSkillNames) return cachedSkillNames;
  if (inFlightSkillLoad) return inFlightSkillLoad;

  inFlightSkillLoad = (async () => {
    const map: Record<string, string> = {};
    const controller = new AbortController();
    try {
      let page = 0;
      let totalPages = 1;
      const MAX_PAGES = 10;
      while (page < totalPages && page < MAX_PAGES) {
        const params = new URLSearchParams({
          page: String(page),
          size: '100',
          includeDeprecated: 'true',
        });
        const result = await api<SkillCatalog>(`/taxonomy/skills?${params}`, { signal: controller.signal });
        for (const item of result.skills?.content ?? []) {
          if (item.skillCode && item.name) {
            map[item.skillCode.trim()] = item.name.trim();
          }
        }
        totalPages = Math.max(1, result.skills?.totalPages ?? 1);
        if ((result.skills?.content?.length ?? 0) === 0) break;
        page++;
      }
      if (Object.keys(map).length > 0) {
        cachedSkillNames = map;
      }
      return map;
    } catch {
      return {};
    } finally {
      inFlightSkillLoad = null;
    }
  })();

  return inFlightSkillLoad;
}

export function useTaxonomySkillNames(): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>(() => cachedSkillNames ?? {});

  useEffect(() => {
    let active = true;
    if (cachedSkillNames) {
      setNames(cachedSkillNames);
      return;
    }
    void loadAllTaxonomySkillNames().then(loaded => {
      if (active && Object.keys(loaded).length > 0) {
        setNames(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return names;
}

type MajorScope =
  | { side: 'enterprise'; org?: string; schoolOrgId?: string; termId?: string }
  | { side: 'school'; schoolOrgId?: string; termId?: string };

const majorCache = new Map<string, MajorOption[]>();

if (typeof window !== 'undefined') {
  window.addEventListener('session-expired', () => {
    majorCache.clear();
  });
}

export function useMajorNames(scope: MajorScope): {
  majors: MajorOption[];
  majorNames: Record<string, string>;
  loading: boolean;
} {
  const enterpriseOrg = scope.side === 'enterprise' ? scope.org || '' : '';
  const schoolOrgId = scope.schoolOrgId || '';
  const termId = scope.termId || '';
  const cacheKey = `${scope.side}:${enterpriseOrg}:${schoolOrgId}:${termId}`;

  const [state, setState] = useState<{ key: string; majors: MajorOption[]; loading: boolean }>(() => ({
    key: cacheKey,
    majors: majorCache.get(cacheKey) ?? [],
    loading: Boolean(schoolOrgId && termId && (scope.side === 'school' || enterpriseOrg) && !majorCache.has(cacheKey)),
  }));

  useEffect(() => {
    const canFetch = Boolean(schoolOrgId && termId && (scope.side === 'school' || enterpriseOrg));
    if (!canFetch) {
      setState({ key: cacheKey, majors: [], loading: false });
      return;
    }
    const cached = majorCache.get(cacheKey);
    if (cached) {
      setState({ key: cacheKey, majors: cached, loading: false });
      return;
    }

    const controller = new AbortController();
    setState({ key: cacheKey, majors: [], loading: true });

    const request =
      scope.side === 'enterprise'
        ? readDemandMajors(enterpriseOrg, schoolOrgId, termId, controller.signal)
        : api<MajorOption[]>(
            `/school/terms/${encodeURIComponent(termId)}/majors`,
            { signal: controller.signal, headers: { 'X-Organization-Id': schoolOrgId } },
          );

    void request
      .then(list => {
        if (controller.signal.aborted) return;
        const normalized = Array.isArray(list) ? list : [];
        if (normalized.length > 0) {
          majorCache.set(cacheKey, normalized);
        }
        setState({ key: cacheKey, majors: normalized, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ key: cacheKey, majors: [], loading: false });
        }
      });

    return () => controller.abort();
  }, [cacheKey, scope.side, enterpriseOrg, schoolOrgId, termId]);

  const activeMajors = state.key === cacheKey ? state.majors : majorCache.get(cacheKey) ?? [];
  const majorNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of activeMajors) {
      if (item.code && item.name) {
        map[item.code.trim()] = item.name.trim();
      }
    }
    return map;
  }, [activeMajors]);

  return {
    majors: activeMajors,
    majorNames,
    loading: state.key === cacheKey ? state.loading : false,
  };
}
