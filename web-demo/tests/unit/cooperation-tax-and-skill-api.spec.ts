import { test, expect } from '@playwright/test';
import {
  fetchSchoolTaxAssessment,
  fetchSchoolTaxCheck,
  lookupEnterpriseTaxCode,
} from '../../src/modules/cooperation/workflow/taxApi';
import { readSkillCatalog } from '../../src/modules/cooperation/demand/skillCatalog';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test.describe('cooperation taxApi and skillCatalog HTTP contracts', () => {
  const originalFetch = globalThis.fetch;

  test.afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('lookupEnterpriseTaxCode encodes taxCode and forwards X-Organization-Id header', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return jsonResponse({ normalizedTaxCode: '0101234567', verdict: 'MATCHED_ACTIVE' });
    }) as typeof fetch;

    const controller = new AbortController();
    const res = await lookupEnterpriseTaxCode('org-ent-1', '0101234567-001&x=1', controller.signal);

    expect(res.verdict).toBe('MATCHED_ACTIVE');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/v1/enterprise/verifications/tax-lookup?taxCode=0101234567-001%26x%3D1');
    expect(new Headers(calls[0].init?.headers).get('X-Organization-Id')).toBe('org-ent-1');
    expect(calls[0].init?.signal?.aborted).toBe(false);
  });

  test('fetchSchoolTaxAssessment encodes verificationId and sends GET with school org header', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return jsonResponse({ verdict: 'INFO_MISMATCH', mismatchedFields: ['officialName'] });
    }) as typeof fetch;

    const res = await fetchSchoolTaxAssessment('org-sch-1', 'ver/1?a=2');

    expect(res.verdict).toBe('INFO_MISMATCH');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/v1/school/verifications/ver%2F1%3Fa%3D2/tax-assessment');
    expect(new Headers(calls[0].init?.headers).get('X-Organization-Id')).toBe('org-sch-1');
  });

  test('fetchSchoolTaxCheck uses GET by default and POST when refresh is true', async () => {
    const methods: string[] = [];
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf')) {
        return jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'csrf-tok-1' });
      }
      urls.push(url);
      methods.push((init?.method || 'GET').toUpperCase());
      return jsonResponse({ verificationId: 'v-1', state: 'COMPLETED', attemptCount: 1 });
    }) as typeof fetch;

    const read = await fetchSchoolTaxCheck('org-sch-2', 'v-1');
    const refreshed = await fetchSchoolTaxCheck('org-sch-2', 'v-1', undefined, true);

    expect(read.state).toBe('COMPLETED');
    expect(refreshed.attemptCount).toBe(1);
    expect(urls).toEqual([
      '/api/v1/school/verifications/v-1/tax-check',
      '/api/v1/school/verifications/v-1/tax-check',
    ]);
    expect(methods).toEqual(['GET', 'POST']);
  });

  test('readSkillCatalog trims query, encodes params, and sets size=10 and includeDeprecated=false', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return jsonResponse({
        taxonomyVersion: 'v2',
        skills: { content: [], page: 2, size: 10, totalElements: 0, totalPages: 0 },
      });
    }) as typeof fetch;

    const controller = new AbortController();
    const res = await readSkillCatalog('  Java & Spring  ', 2, controller.signal);

    expect(res.taxonomyVersion).toBe('v2');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/v1/taxonomy/skills?q=Java+%26+Spring&page=2&size=10&includeDeprecated=false');
    expect(calls[0].init?.signal?.aborted).toBe(false);
  });

  test('readSkillCatalog propagates aborted signal state', async () => {
    const controller = new AbortController();
    controller.abort(new Error('search-cancelled'));
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new Error('fetch-aborted');
      return jsonResponse({});
    }) as typeof fetch;

    await expect(readSkillCatalog('react', 0, controller.signal)).rejects.toThrow('search-cancelled');
  });
});
