import { test, expect } from '@playwright/test';
import { httpsArtifact } from '../../src/modules/internship/workflow';
import { validProgress } from '../../src/modules/cooperation/proposals/placementProgress';
import { readAll } from '../../src/modules/cooperation/portal/data';
import { schoolEvaluation } from '../../src/modules/cooperation/proposals/schoolEvaluation';
import { studentEvaluation, wireScores, type StudentResult } from '../../src/modules/internship/evaluation';

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test.describe('FE-BUG-05: workflow, placementProgress, portal/data, schoolEvaluation, and evaluation bugs', () => {
  test('BUG-01: httpsArtifact must reject URL containing empty userinfo delimiter https://@example.com/report.pdf', () => {
    expect(
      httpsArtifact('https://@example.com/report.pdf'),
      'BUG modules/internship/workflow.ts:29: !url.username && !url.password passes for empty userinfo "@" delimiter in https://@example.com/report.pdf',
    ).toBe(false);
  });

  test('BUG-02: validProgress must reject ProgressPage payloads with missing, negative, or non-integer size', () => {
    const validCounters = { target: 5, placed: 2, pending: 1, remaining: 2 };
    const malformedPayload = {
      content: [{
        demandId: 'd-1',
        title: 'Intern',
        schoolOrgId: 'sch-1',
        schoolName: 'School',
        enterpriseOrgId: 'ent-1',
        enterpriseName: 'Corp',
        termId: 't-1',
        termCode: '2026A',
        cooperationId: 'c-1',
        cooperationState: 'APPROVED',
        status: 'SHORT',
        counters: validCounters,
      }],
      page: 0,
      size: -5,
      totalElements: 1,
      totalPages: 1,
      totals: validCounters,
      schools: [{ id: 'sch-1', name: 'School' }],
      terms: [{ id: 't-1', name: '2026A' }],
    };

    expect(
      validProgress(malformedPayload, 'ent-1', false),
      'BUG modules/cooperation/proposals/placementProgress.ts:19: validProgress omits "size" validation and accepts negative/invalid size',
    ).toBe(false);
  });

  test('BUG-03: readAll must fail fast on non-finite or missing totalPages instead of issuing thousands of loop requests', async () => {
    let calls = 0;
    const controller = new AbortController();
    const restore = mockFetch(() => {
      calls += 1;
      if (calls >= 5) controller.abort();
      return new Response(JSON.stringify({ content: [{ id: calls }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      let err: unknown = null;
      try {
        await readAll('org-1', '/enterprise/demands', controller.signal);
      } catch (e) {
        err = e;
      }

      expect(err).not.toBeNull();
      expect(
        calls,
        'BUG modules/cooperation/portal/data.ts:20: page + 1 >= undefined/NaN is always false, causing readAll to keep looping up to 10,001 requests instead of failing on page 0',
      ).toBe(1);
    } finally {
      restore();
    }
  });

  test('BUG-04: schoolEvaluation must accept valid evaluation DTO when optional termId is serialized as null', () => {
    const dto = {
      evaluationId: 'eval-1',
      caseId: 'case-1',
      termId: null,
      state: 'PUBLISHED',
      total100: 88,
      revisionNo: 1,
      publishedAt: '2026-12-30T10:00:00Z',
      visibilityMode: 'DETAILED',
      comments: ['Good performance'],
    };

    const parsed = schoolEvaluation(dto, { caseId: 'case-1', termId: 'term-1' });
    expect(
      parsed,
      'BUG modules/cooperation/proposals/schoolEvaluation.ts:17: checks value.termId !== undefined instead of != null, silently hiding published evaluations when JSON has termId: null',
    ).not.toBeNull();
    expect(parsed?.total100).toBe(88);
  });

  test('BUG-05: wireScores must reject non-numeric scores and studentEvaluation must reject non-finite or out-of-range total100', () => {
    const malformedResult: StudentResult = {
      caseId: 'case-1',
      visibility: 'VISIBLE',
      reasonCode: 'VISIBLE',
      evaluation: {
        evaluationId: 'eval-1',
        caseId: 'case-1',
        template: { templateId: 'tpl-1', templateVersion: 1, criteria: [{ criterionCode: 'C1', label: 'Code', weight: 100 }] },
        scores: wireScores([{ criterionCode: 'C1', score: 'not-a-number', comment: '', evidenceFileIds: [] }]),
        total100: Number.NaN,
        state: 'PUBLISHED',
        revisionNo: 1,
        version: 1,
        publishedAt: '2026-12-30T10:00:00Z',
        decisionRef: 'DEC-01',
      },
    };

    expect(
      () => studentEvaluation(malformedResult, 'case-1'),
      'BUG modules/internship/evaluation.ts:36-43: wireScores emits NaN on invalid draft score and studentEvaluation accepts NaN/out-of-range total100 without throwing',
    ).toThrow();
  });
});
