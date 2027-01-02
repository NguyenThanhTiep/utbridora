import { expect, test } from '@playwright/test';
import { readCase } from '../../src/modules/internship/cases';
import { WorkspaceScopeError } from '../../src/modules/internship/api';
import type { Grant, Me } from '../../src/api';

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test('UCCT-380 readCase percent-encodes caseId and rejects mismatched caseId on direct and scoped reads', async () => {
  const seenUrls: string[] = [];
  const restore = mockFetch((url) => {
    seenUrls.push(url);
    if (url.includes('/t3/context-assignments/me')) {
      return new Response(JSON.stringify([{
        id: 'asg-1',
        userId: 'u-hr-1',
        kind: 'HR',
        active: true,
        validFrom: new Date(Date.now() - 86_400_000).toISOString(),
        validUntil: new Date(Date.now() + 86_400_000).toISOString(),
        scope: { schoolOrgId: 'sch-1', enterpriseOrgId: 'ent-1', termId: 'term-1', groupId: null, caseId: null },
      }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (seenUrls.length === 1) {
      return new Response(JSON.stringify({ errorCode: 'FORBIDDEN' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({
      caseId: 'OTHER-CASE',
      placementId: 'pl-1',
      schoolOrgId: 'sch-1',
      enterpriseOrgId: 'ent-1',
      termId: 'term-1',
      state: 'IN_PROGRESS',
      version: 1,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });

  try {
    const me: Me = {
      userId: 'u-hr-1',
      email: 'hr@corp.vn',
      displayName: 'HR',
      memberships: [{ organizationId: 'ent-1', role: 'ENTERPRISE' }],
    };
    const grants: Grant[] = [{ organizationId: 'ent-1', role: 'ENTERPRISE', permissions: ['t3:workspace:read'] } as Grant];

    await expect(readCase('case/1?inject=1', me, grants, new AbortController().signal))
      .rejects.toBeInstanceOf(WorkspaceScopeError);
    expect(seenUrls[0]).toBe('/api/v1/t3/cases/case%2F1%3Finject%3D1');
    expect(seenUrls[2]).toBe('/api/v1/t3/cases/case%2F1%3Finject%3D1');
  } finally {
    restore();
  }
});

test('UCCT-380 readCase rejects mismatched caseId on direct read and returns matching case', async () => {
  let responseCaseId = 'WRONG-CASE';
  const restore = mockFetch(() => new Response(JSON.stringify({
    caseId: responseCaseId,
    placementId: 'pl-1',
    schoolOrgId: 'sch-1',
    enterpriseOrgId: 'ent-1',
    termId: 'term-1',
    state: 'IN_PROGRESS',
    version: 1,
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

  try {
    const me: Me = { userId: 'u-stu-1', email: 's@ut.edu.vn', displayName: 'Student', memberships: [] };
    await expect(readCase('case-1', me, [], new AbortController().signal))
      .rejects.toBeInstanceOf(WorkspaceScopeError);

    responseCaseId = 'case-1';
    const ok = await readCase('case-1', me, [], new AbortController().signal);
    expect(ok.caseId).toBe('case-1');
  } finally {
    restore();
  }
});
