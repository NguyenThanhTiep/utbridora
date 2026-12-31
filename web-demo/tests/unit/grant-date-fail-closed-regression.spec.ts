import { expect, test } from '@playwright/test';
import { grantState, type GrantView } from '../../src/modules/permissions/types';

const now = Date.parse('2026-12-15T12:00:00Z');
const row: GrantView = {
  id: 'grant', kind: 'MANDATE', userId: 'representative', displayName: 'Rep', email: 'rep@example.test',
  organizationId: 'org', organizationName: 'Org', scopeLabel: 'Org', permissionCodes: [], effectivePermissionCodes: [],
  validFrom: '2026-01-01T00:00:00Z', validUntil: '2027-01-01T00:00:00Z', active: true, effective: true, version: 1,
  grantedBy: null, grantorName: '', canAmend: false, canRevoke: false, managePath: '/workspace/permissions', explanation: '',
};
for (const field of ['validFrom', 'validUntil'] as const) {
  for (const value of ['', '   ', 'not-a-date']) {
    test(`${field} rejects an explicit unparseable date ${JSON.stringify(value)}`, () => {
      expect(grantState({ ...row, [field]: value }, now).id).toBe('blocked');
    });
  }
}
test('null windows remain optional while valid timestamps retain half-open time boundaries', () => {
  expect(grantState({ ...row, validFrom: null, validUntil: null }, now).id).toBe('effective');
  expect(grantState({ ...row, validFrom: new Date(now).toISOString() }, now).id).toBe('effective');
  expect(grantState({ ...row, validUntil: new Date(now).toISOString() }, now).id).toBe('inactive');
  expect(grantState({ ...row, validFrom: new Date(now + 1000).toISOString() }, now).id).toBe('scheduled');
  expect(grantState({ ...row, effective: false }, now).id).toBe('blocked');
});
test('revocation continues to win over malformed dates', () => {
  expect(grantState({ ...row, active: false, validFrom: '', validUntil: 'bad' }, now).id).toBe('inactive');
});
