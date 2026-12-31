import { test, expect } from '@playwright/test';
import { listDemands, prepareSave, saveDemand, listPlacements, placementSummary } from '../../src/modules/cooperation/api';
import type { Demand, DemandInput } from '../../src/modules/cooperation/types';

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleInput: DemandInput = {
  schoolOrgId: '11111111-1111-4111-8111-111111111111',
  termId: '22222222-2222-4222-8222-222222222222',
  title: 'Backend Java Intern',
  quantity: 5,
  description: 'Backend internship role',
  deadline: '2026-05-31T23:59:59Z',
  required: {
    majorCodes: ['SE'],
    dateRange: { startDate: '2026-06-01', endDate: '2026-09-01' },
    skills: [],
  },
  preferred: [],
  benefits: 'Allowance',
  location: 'HCMC',
  academicCatalogVersion: 'academic-v1',
  taxonomyVersion: 'skills-v1',
};

test.describe('cooperation/api demand and placement client', () => {
  test('listDemands builds default pagination query and X-Organization-Id header without deleted flag', async () => {
    let seenUrl = '';
    let seenOrg = '';
    const restore = mockFetch((url, init) => {
      seenUrl = url;
      seenOrg = new Headers(init?.headers).get('X-Organization-Id') || '';
      return jsonResponse({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 });
    });
    try {
      const page = await listDemands('org-ent-1', 0, new AbortController().signal);
      expect(page.totalElements).toBe(0);
      expect(seenUrl).toBe('/api/v1/enterprise/demands?page=0&size=25');
      expect(seenOrg).toBe('org-ent-1');
    } finally {
      restore();
    }
  });

  test('listDemands appends includeDeleted, custom size, and school/term scope filters', async () => {
    let seenUrl = '';
    const restore = mockFetch((url) => {
      seenUrl = url;
      return jsonResponse({ content: [], page: 2, size: 50, totalElements: 0, totalPages: 0 });
    });
    try {
      await listDemands('org-ent-2', 2, new AbortController().signal, true, {
        schoolOrgId: 'school-1',
        termId: 'term-9',
      }, 50);
      expect(seenUrl).toContain('/api/v1/enterprise/demands?page=2&size=50&includeDeleted=true');
      expect(seenUrl).toContain('schoolOrgId=school-1');
      expect(seenUrl).toContain('termId=term-9');
    } finally {
      restore();
    }
  });

  test('prepareSave creates POST attempt for new demand and PATCH with expectedVersion and encoded id for existing demand', () => {
    const createAttempt = prepareSave(sampleInput, null);
    expect(createAttempt.method).toBe('POST');
    expect(createAttempt.path).toBe('/enterprise/demands');
    expect(createAttempt.key).toMatch(/^[0-9a-f-]{36}$/i);
    expect(JSON.parse(createAttempt.body)).toEqual(sampleInput);

    const existing: Demand = {
      demandId: 'dem/with space',
      enterpriseOrgId: 'org-1',
      state: 'DRAFT',
      version: 7,
      criteriaVersion: 2,
      validationState: 'VALID',
      cooperationId: null,
      softDeletedAt: null,
      data: sampleInput,
    };
    const updateAttempt = prepareSave(sampleInput, existing);
    expect(updateAttempt.method).toBe('PATCH');
    expect(updateAttempt.path).toBe('/enterprise/demands/dem%2Fwith%20space');
    expect(updateAttempt.key).not.toBe(createAttempt.key);
    expect(JSON.parse(updateAttempt.body)).toEqual({ expectedVersion: 7, data: sampleInput });
  });

  test('saveDemand sends method, serialized body, X-Organization-Id, and Idempotency-Key headers', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody = '';
    let seenHeaders: Headers | null = null;
    const restore = mockFetch((url, init) => {
      seenUrl = url;
      seenMethod = init?.method || '';
      seenBody = String(init?.body || '');
      seenHeaders = new Headers(init?.headers);
      return jsonResponse({ demandId: 'dem-1', version: 1 });
    });
    try {
      const attempt = prepareSave(sampleInput, null);
      const saved = await saveDemand('org-save-1', attempt);
      expect(saved.demandId).toBe('dem-1');
      expect(seenUrl).toBe('/api/v1/enterprise/demands');
      expect(seenMethod).toBe('POST');
      expect(seenBody).toBe(attempt.body);
      expect(seenHeaders!.get('X-Organization-Id')).toBe('org-save-1');
      expect(seenHeaders!.get('Idempotency-Key')).toBe(attempt.key);
    } finally {
      restore();
    }
  });

  test('listPlacements encodes orgId for both school and enterprise sides with size=25', async () => {
    const seen: { url: string; org: string }[] = [];
    const restore = mockFetch((url, init) => {
      seen.push({ url, org: new Headers(init?.headers).get('X-Organization-Id') || '' });
      return jsonResponse({ content: [], totalPages: 1 });
    });
    try {
      await listPlacements('school', 'sch/01', 1, new AbortController().signal);
      await listPlacements('enterprise', 'ent 02', 0, new AbortController().signal);
      expect(seen).toEqual([
        { url: '/api/v1/school/sch%2F01/placements?page=1&size=25', org: 'sch/01' },
        { url: '/api/v1/enterprise/ent%2002/placements?page=0&size=25', org: 'ent 02' },
      ]);
    } finally {
      restore();
    }
  });

  test('placementSummary encodes both orgId and demandId query parameter and forwards organization header', async () => {
    let seenUrl = '';
    let seenOrg = '';
    const restore = mockFetch((url, init) => {
      seenUrl = url;
      seenOrg = new Headers(init?.headers).get('X-Organization-Id') || '';
      return jsonResponse({ demandId: 'd&1', cooperationId: 'c1', target: 10, placed: 4, pending: 2, remaining: 4 });
    });
    try {
      const summary = await placementSummary('sch/99', 'd&1=x', new AbortController().signal);
      expect(seenUrl).toBe('/api/v1/school/sch%2F99/placements/summary?demandId=d%261%3Dx');
      expect(seenOrg).toBe('sch/99');
      expect(summary).toMatchObject({ target: 10, placed: 4, pending: 2, remaining: 4 });
    } finally {
      restore();
    }
  });
});
