import { expect, test } from '@playwright/test';
import type { Me } from '../../src/api';
import { navigationFacts, type Mandate, type NavigationSources } from '../../src/navigation/authority';
import type { NavigationContext } from '../../src/navigation/model';

const now = Date.parse('2026-12-15T12:00:00Z');
const org = '22222222-2222-4222-8222-222222222222';
const me: Me = { userId: 'representative', email: 'rep@example.test', displayName: 'Representative', memberships: [] };
const entries = ['partner-full', 'partner-manage', 'organization-operations', 'network-connections'];
function facts(context: NavigationContext, kind: string, changes: Partial<Mandate> = {}) {
  const sources: NavigationSources = {
    mandates: { state: 'ready', data: [{ id: 'mandate', organizationId: org, subjectUserId: me.userId,
      kind, state: 'ACTIVE', effective: true,
      permissionCeiling: ['partner:directory:read', 'partner:profile:manage', 'partner:connection:manage'],
      validFrom: '2026-01-01T00:00:00Z', validUntil: '2027-01-01T00:00:00Z', ...changes }] },
    assignments: { state: 'ready', data: [] }, management: { state: 'ready', data: [] },
    preferences: { state: 'ready', data: [] }, delegations: { state: 'ready', data: [] },
    eligibility: { state: 'ready', data: { eligible: true } }, schoolCapabilities: { state: 'ready', data: [] },
  };
  return navigationFacts(me, [], context, sources, now);
}
for (const audience of ['personal', 'student', 'admin'] as const) {
  for (const kind of ['SCHOOL_PRIMARY', 'ENTERPRISE_PRIMARY']) {
    test(`${audience} never inherits ${kind} entries even with an explicit matching organization`, () => {
      for (const orgId of [undefined, org]) {
        const result = facts({ audience, orgId }, kind);
        for (const id of entries) expect(result[id].status, id).toBe('unavailable');
      }
    });
  }
}
for (const [audience, kind, otherKind] of [
  ['school', 'SCHOOL_PRIMARY', 'ENTERPRISE_PRIMARY'],
  ['enterprise', 'ENTERPRISE_PRIMARY', 'SCHOOL_PRIMARY'],
] as const) {
  test(`${audience} retains its own mandate entries and rejects the other mandate kind`, () => {
    const allowed = facts({ audience, orgId: org }, kind);
    const denied = facts({ audience, orgId: org }, otherKind);
    for (const id of entries) {
      expect(allowed[id].status, id).toBe('entry');
      expect(denied[id].status, id).toBe('unavailable');
    }
  });
}
test('expired enterprise mandate permits history only inside enterprise audience', () => {
  const expired = { effective: false, validUntil: '2026-01-01T00:00:00Z' };
  const business = facts({ audience: 'enterprise', orgId: org }, 'ENTERPRISE_PRIMARY', expired);
  expect(business['network-connections'].status).toBe('entry');
  for (const id of entries.slice(0, 3)) expect(business[id].status, id).toBe('unavailable');
  const personal = facts({ audience: 'personal', orgId: org }, 'ENTERPRISE_PRIMARY', expired);
  for (const id of entries) expect(personal[id].status, id).toBe('unavailable');
});
