import { expect, test } from '@playwright/test';
import { readRoute, routeHref, view } from '../../src/routing/routes';

test.describe('UCCT-379: organization route dynamic ID percent-encoding', () => {
  test('percent-encodes special characters across organization routes', () => {
    const memberHref = routeHref({ kind: 'organization-member', id: 'inv/1?evil=1' });
    expect(memberHref).toBe('/onboarding/member-invitations/inv%2F1%3Fevil%3D1');
    expect(readRoute(memberHref)).toEqual({ kind: 'organization-member', id: 'inv/1?evil=1' });

    expect(routeHref(view('organization-review', { recordId: '../users' }))).toBe(
      '/admin/organization-applications/..%2Fusers',
    );
    expect(routeHref(view('organization-governance', { recordId: 'dec/2?x=1' }))).toBe(
      '/admin/sensitive-decisions/dec%2F2%3Fx%3D1',
    );
    expect(routeHref(view('organization-operations', { orgId: 'org/1?a=1', detailId: 'members' }))).toBe(
      '/organizations/org%2F1%3Fa%3D1/members',
    );
    expect(routeHref(view('organization-operations', { recordId: 'term/1#h', detailId: 'delegations' }))).toBe(
      '/school/setup/terms/term%2F1%23h/delegations',
    );
    expect(routeHref(view('organization-lifecycle', { orgId: 'org/1#frag' }))).toBe(
      '/admin/organizations/org%2F1%23frag/lifecycle',
    );
  });

  test('preserves canonical UUID round-trips and rejects malformed percent escapes', () => {
    const uuid = '77777777-7777-4777-8777-777777777777';
    const href = routeHref({ kind: 'organization-member', id: uuid });
    expect(href).toBe(`/onboarding/member-invitations/${uuid}`);
    expect(readRoute(href)).toEqual({ kind: 'organization-member', id: uuid });
    expect(readRoute('/onboarding/member-invitations/%E0%A4%A')).toEqual({ kind: 'not-found' });
  });
});
