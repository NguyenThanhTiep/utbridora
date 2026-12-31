import { test, expect } from '@playwright/test';
import { listMajors, listMyInvitations, listTerms } from '../../src/modules/student/api';
import { liveWorkspaceGateway } from '../../src/modules/internship/api';
import { workflowPages } from '../../src/modules/internship/workflow-api';
import { fileProblem } from '../../src/modules/student/files';
import type { WorkspaceAssignment } from '../../src/modules/internship/types';

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test.describe('FE-BUG-09: unbounded pagination loops and file size validation bypass', () => {
  test('BUG-01: readAllPages (listMyInvitations) must cap or reject absurd totalPages instead of looping unboundedly', async () => {
    let calls = 0;
    const controller = new AbortController();
    const restore = mockFetch(() => {
      calls += 1;
      if (calls >= 5) controller.abort();
      return new Response(JSON.stringify({ content: [{ invitationId: `inv-${calls}` }], page: calls - 1, size: 100, totalElements: 50000000, totalPages: 500000 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      let err: unknown = null;
      try {
        await listMyInvitations(controller.signal);
      } catch (e) {
        err = e;
      }

      expect(err).not.toBeNull();
      expect(
        calls,
        'BUG modules/student/api.ts:40-47 (readAllPages): lacks upper page bound/validation on totalPages and keeps issuing requests indefinitely instead of failing fast on page 0',
      ).toBe(1);
    } finally {
      restore();
    }
  });

  test('BUG-02: listMajors and listTerms must reject runaway totalPages instead of issuing unbounded sequential fetches', async () => {
    let majorCalls = 0;
    let termCalls = 0;
    const restore = mockFetch((url) => {
      if (url.includes('/students/me/catalogs')) {
        majorCalls += 1;
        if (majorCalls >= 5) return new Response(JSON.stringify({ errorCode: 'STOP' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        return new Response(JSON.stringify({
          catalogVersion: 'v1',
          entries: { content: [{ code: `M${majorCalls}`, name: 'Major', majorCodes: [], status: 'ACTIVE' }], page: majorCalls - 1, size: 100, totalElements: 50000000, totalPages: 500000 },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      termCalls += 1;
      if (termCalls >= 5) return new Response(JSON.stringify({ errorCode: 'STOP' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ content: [{ termId: `t-${termCalls}` }], page: termCalls - 1, size: 100, totalElements: 50000000, totalPages: 500000 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      await expect(listMajors('term-1')).rejects.toThrow();
      await expect(listTerms('sch-1')).rejects.toThrow();
      expect(
        majorCalls,
        'BUG modules/student/api.ts:19-27 (listMajors): trusts unbounded first.entries.totalPages without cap or validation',
      ).toBe(1);
      expect(
        termCalls,
        'BUG modules/student/api.ts:30-37 (listTerms): trusts unbounded first.totalPages without cap or validation',
      ).toBe(1);
    } finally {
      restore();
    }
  });

  test('BUG-03: liveWorkspaceGateway.readCohorts (allPages) must fail fast on unbounded totalPages', async () => {
    let calls = 0;
    const controller = new AbortController();
    const restore = mockFetch(() => {
      calls += 1;
      if (calls >= 5) controller.abort();
      return new Response(JSON.stringify({ content: [{ cohortId: `c-${calls}` }], page: calls - 1, size: 100, totalElements: 50000000, totalPages: 500000 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const assignment = {
      id: 'asg-1',
      scope: { schoolOrgId: 'sch-1', enterpriseOrgId: 'ent-1', termId: 'term-1', groupId: null, caseId: null },
    } as WorkspaceAssignment;

    try {
      let err: unknown = null;
      try {
        await liveWorkspaceGateway.readCohorts(assignment, controller.signal);
      } catch (e) {
        err = e;
      }
      expect(err).not.toBeNull();
      expect(
        calls,
        'BUG modules/internship/api.ts:20-24 (allPages): blindly loops up to first.totalPages without page limit or validation',
      ).toBe(1);
    } finally {
      restore();
    }
  });

  test('BUG-04: workflowPages must reject contradictory page payload (totalPages=0 with non-empty content) and null JSON body cleanly', async () => {
    const restore = mockFetch(() => new Response(JSON.stringify({
      content: [{ id: 'item-1' }],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    try {
      await expect(
        workflowPages('/t3/tasks', undefined, new AbortController().signal),
        'BUG modules/internship/workflow-api.ts:20-29 (workflowPages): accepts contradictory totalPages=0 with non-empty content instead of throwing Invalid page',
      ).rejects.toThrow('Invalid page');
    } finally {
      restore();
    }
  });

  test('BUG-05: fileProblem must reject negative or NaN file.size instead of treating the file as valid', () => {
    const negativeFile = { type: 'application/pdf', size: -1 } as File;
    const nanFile = { type: 'image/png', size: Number.NaN } as File;

    expect(
      fileProblem(negativeFile),
      'BUG modules/student/files.ts:13-14 (fileProblem): checks file.size === 0 instead of !Number.isFinite(file.size) || file.size <= 0, accepting negative size -1 as valid',
    ).not.toBe('');
    expect(
      fileProblem(nanFile),
      'BUG modules/student/files.ts:13-14 (fileProblem): accepts NaN file.size as valid empty error string',
    ).not.toBe('');
  });
});
