import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import type { Grant, Me } from '../../src/api';
import { readCase } from '../../src/modules/internship/cases';

const me: Me = {
  userId: 'hr-user', email: 'hr@example.test', displayName: 'HR fixture',
  memberships: [{ organizationId: 'enterprise-1', role: 'ENTERPRISE' }],
};
const grants: Grant[] = [{ organizationId: 'enterprise-1', role: 'ENTERPRISE', permissions: ['t3:workspace:read'] }];
const caseId = 'case/1?draft#member';
const casePath = '/api/v1/t3/cases/case%2F1%3Fdraft%23member';
const assignmentPath = '/api/v1/t3/context-assignments/me';
const caseRef = {
  caseId, placementId: 'placement-1', schoolOrgId: 'school-1',
  enterpriseOrgId: 'enterprise-1', termId: 'term-1', state: 'IN_PROGRESS', version: 1,
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function fixture(expired: boolean) {
  const original = globalThis.fetch;
  const requests: { url: string; context: string | null }[] = [];
  const now = Date.now();
  const assignment = {
    id: 'hr-assignment', userId: me.userId, kind: 'HR', active: true,
    validFrom: new Date(now - 86_400_000).toISOString(),
    validUntil: new Date(now + (expired ? -60_000 : 86_400_000)).toISOString(),
    scope: { schoolOrgId: 'school-1', enterpriseOrgId: 'enterprise-1', termId: 'term-1', groupId: null, caseId: null },
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const context = new Headers(init?.headers).get('X-Context-Assignment-Id');
    requests.push({ url, context });
    if (url === assignmentPath) return json([assignment]);
    if (url === casePath && context === 'hr-assignment') return json(caseRef);
    if (url === casePath && context === null) return json({ errorCode: 'FORBIDDEN', message: 'Assignment required' }, 403);
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;
  return { requests, restore: () => { globalThis.fetch = original; } };
}

test('readCase accepts an encoded matching ID through a currently valid scoped assignment', async () => {
  const f = fixture(false);
  try {
    const result = await readCase(caseId, me, grants, new AbortController().signal);
    expect(result).toEqual({ ...caseRef, contextAssignmentId: 'hr-assignment' });
    expect(f.requests).toEqual([
      { url: casePath, context: null },
      { url: assignmentPath, context: null },
      { url: casePath, context: 'hr-assignment' },
    ]);
  } finally { f.restore(); }
});

test('readCase preserves the original denial and never retries an expired scoped assignment', async () => {
  const f = fixture(true);
  try {
    const error = await readCase(caseId, me, grants, new AbortController().signal).catch(value => value);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, errorCode: 'FORBIDDEN' });
    expect(f.requests).toEqual([
      { url: casePath, context: null },
      { url: assignmentPath, context: null },
    ]);
  } finally { f.restore(); }
});
