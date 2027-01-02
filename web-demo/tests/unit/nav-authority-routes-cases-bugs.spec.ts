import { test, expect } from '@playwright/test';
import { navigationFacts, type NavigationSources } from '../../src/navigation/authority';
import { readRoute, routeHref, view } from '../../src/routing/routes';
import { readCase } from '../../src/modules/internship/cases';
import { WorkspaceScopeError } from '../../src/modules/internship/api';
import type { Grant, Me } from '../../src/api';
import type { ContextAssignment } from '../../src/modules/internship/types';

const NOW = Date.parse('2026-12-31T09:00:00Z');

const emptySources = (overrides: Partial<NavigationSources> = {}): NavigationSources => ({
  mandates: { state: 'ready', data: [] },
  assignments: { state: 'ready', data: [] },
  management: { state: 'ready', data: [] },
  preferences: { state: 'ready', data: [] },
  delegations: { state: 'ready', data: [] },
  eligibility: { state: 'ready', data: { eligible: true } },
  schoolCapabilities: { state: 'ready', data: [] },
  ...overrides,
});

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test.describe('FE-BUG-04: navigation/authority, routing/routes, and internship/cases bugs', () => {
  test('BUG-01: mandateStatus must not leak organization-scoped partner-manage/operations entry into personal audience', () => {
    const me: Me = {
      userId: 'u-rep-1',
      email: 'rep@corp.vn',
      displayName: 'Rep',
      memberships: [{ organizationId: 'org-ent-1', role: 'ENTERPRISE' }],
    };
    const grants: Grant[] = [{ organizationId: 'org-ent-1', role: 'ENTERPRISE', permissions: ['partner:profile:manage'] } as Grant];
    const sources = emptySources({
      mandates: {
        state: 'ready',
        data: [{
          id: 'm-1',
          organizationId: 'org-ent-1',
          subjectUserId: 'u-rep-1',
          kind: 'ENTERPRISE_PRIMARY',
          state: 'ACTIVE',
          effective: true,
          permissionCeiling: ['partner:profile:manage', 'partner:directory:read', 'partner:connection:manage'],
          validFrom: '2026-01-01T00:00:00Z',
          validUntil: '2027-01-01T00:00:00Z',
        }],
      },
    });

    const facts = navigationFacts(me, grants, { audience: 'personal', orgId: undefined, schoolId: undefined, termId: undefined, assignmentId: undefined }, sources, NOW);
    expect(
      facts['partner-manage'].status,
      'BUG navigation/authority.ts:104: mandateStatus fallback ternary (: true) leaks partner-manage entry into personal audience',
    ).toBe('unavailable');
    expect(
      facts['organization-operations'].status,
      'BUG navigation/authority.ts:104: mandateStatus fallback ternary (: true) leaks organization-operations entry into personal audience',
    ).toBe('unavailable');
  });

  test('BUG-02: navigationFacts must not grant student evaluations entry when all student grants are revoked', () => {
    const me: Me = { userId: 'u-stu-1', email: 's@ut.edu.vn', displayName: 'Student', memberships: [] } as Me;
    const revokedGrants: Grant[] = [];
    const facts = navigationFacts(me, revokedGrants, { audience: 'student', orgId: undefined, schoolId: undefined, termId: undefined, assignmentId: undefined }, emptySources(), NOW);

    expect(facts['student-overview'].status).toBe('unavailable');
    expect(
      facts['evaluations'].status,
      'BUG navigation/authority.ts:129: student evaluations entry returns "entry" unconditionally without checking studentGrants(grants)',
    ).toBe('unavailable');
  });

  test('BUG-03: navigationFacts must not leak school-internship-cases entry into enterprise audience for Mentor assignment', () => {
    const me: Me = {
      userId: 'u-mentor-1',
      email: 'mentor@corp.vn',
      displayName: 'Mentor',
      memberships: [{ organizationId: 'org-ent-1', role: 'ENTERPRISE' }],
    };
    const grants: Grant[] = [{ organizationId: 'org-ent-1', role: 'ENTERPRISE', permissions: ['t3:workspace:read'] } as Grant];
    const mentorAssignment: ContextAssignment = {
      id: 'asg-mentor-1',
      userId: 'u-mentor-1',
      kind: 'MENTOR',
      active: true,
      validFrom: '2026-01-01T00:00:00Z',
      validUntil: '2027-01-01T00:00:00Z',
      scope: { schoolOrgId: 'sch-1', enterpriseOrgId: 'org-ent-1', termId: 'term-1', groupId: 'grp-1', caseId: null },
    } as ContextAssignment;

    const facts = navigationFacts(
      me,
      grants,
      { audience: 'enterprise', orgId: 'org-ent-1', schoolId: undefined, termId: undefined, assignmentId: 'asg-mentor-1' },
      emptySources({ assignments: { state: 'ready', data: [mentorAssignment] } }),
      NOW,
    );

    expect(
      facts['school-internship-cases'].status,
      'BUG navigation/authority.ts:128: school-only screen school-internship-cases leaks as "entry" for enterprise audience',
    ).toBe('unavailable');
  });

  test('BUG-04: routeHref must percent-encode dynamic path IDs to prevent path/query injection across organization routes', () => {
    const memberHref = routeHref({ kind: 'organization-member', id: 'inv/1?evil=1' });
    expect(
      memberHref,
      'BUG routing/routes.ts:46: organization-member interpolates route.id without encodeURIComponent',
    ).toBe('/onboarding/member-invitations/inv%2F1%3Fevil%3D1');

    const reviewHref = routeHref(view('organization-review', { recordId: '../users' }));
    expect(
      reviewHref,
      'BUG routing/routes.ts:47: organization-review interpolates route.recordId without encodeURIComponent',
    ).toBe('/admin/organization-applications/..%2Fusers');

    const lifecycleHref = routeHref(view('organization-lifecycle', { orgId: 'org/1#frag' }));
    expect(
      lifecycleHref,
      'BUG routing/routes.ts:52: organization-lifecycle interpolates route.orgId without encodeURIComponent',
    ).toBe('/admin/organizations/org%2F1%23frag/lifecycle');

    expect(readRoute(memberHref)).toEqual({ kind: 'organization-member', id: 'inv/1?evil=1' });
  });

  test('BUG-05: readCase must encode caseId in request URL and reject response with mismatched caseId', async () => {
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
        return new Response(JSON.stringify({ errorCode: 'FORBIDDEN', message: 'need context' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({
        caseId: 'DIFFERENT-CASE-ID',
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

      let thrown: unknown = null;
      try {
        await readCase('case/1?inject=1', me, grants, new AbortController().signal);
      } catch (err) {
        thrown = err;
      }

      expect(
        seenUrls[0],
        'BUG modules/internship/cases.ts:13: readCase interpolates caseId without encodeURIComponent, enabling path/query injection',
      ).toBe('/api/v1/t3/cases/case%2F1%3Finject%3D1');
      expect(
        thrown,
        'BUG modules/internship/cases.ts:22-24: readCase does not verify value.caseId === caseId and silently accepts a mismatched case response',
      ).toBeInstanceOf(WorkspaceScopeError);
    } finally {
      restore();
    }
  });
});
