import { test, expect } from '@playwright/test';
import { hasScopedPermission, studentGrants } from '../../src/modules/student/access';
import { canAuthorDemands } from '../../src/modules/cooperation/access';
import { candidateReference } from '../../src/modules/screening/candidateReference';
import type { Grant } from '../../src/api';

function makeGrant(overrides: Partial<Grant> = {}): Grant {
  return {
    role: 'STUDENT',
    organizationId: 'org-1',
    organizationName: 'Org 1',
    organizationType: 'UNIVERSITY',
    permissions: ['student_profile:self:read'],
    ...overrides,
  } as Grant;
}

test.describe('student access, cooperation demand authoring, and candidate reference helpers', () => {
  test('hasScopedPermission requires exact match across organizationId, role, and permission', () => {
    const grants: Grant[] = [
      makeGrant({ organizationId: 'sch-1', role: 'STUDENT', permissions: ['student_profile:self:read'] }),
      makeGrant({ organizationId: 'ent-1', role: 'ENTERPRISE', permissions: ['cooperation:enterprise:create'] }),
    ];

    expect(hasScopedPermission(grants, 'sch-1', 'STUDENT', 'student_profile:self:read')).toBe(true);
    expect(hasScopedPermission(grants, 'sch-2', 'STUDENT', 'student_profile:self:read')).toBe(false);
    expect(hasScopedPermission(grants, 'sch-1', 'SCHOOL', 'student_profile:self:read')).toBe(false);
    expect(hasScopedPermission(grants, 'sch-1', 'STUDENT', 'student_profile:self:write')).toBe(false);
    expect(hasScopedPermission([], 'sch-1', 'STUDENT', 'student_profile:self:read')).toBe(false);
  });

  test('studentGrants keeps only STUDENT grants with non-null organizationId and self:read permission', () => {
    const valid = makeGrant({ organizationId: 'sch-1', role: 'STUDENT', permissions: ['student_profile:self:read'] });
    const nullOrg = makeGrant({ organizationId: null, role: 'STUDENT', permissions: ['student_profile:self:read'] });
    const wrongRole = makeGrant({ organizationId: 'sch-1', role: 'SCHOOL', permissions: ['student_profile:self:read'] });
    const missingPerm = makeGrant({ organizationId: 'sch-1', role: 'STUDENT', permissions: ['other:perm'] });

    const result = studentGrants([valid, nullOrg, wrongRole, missingPerm]);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(valid);
  });

  test('canAuthorDemands requires ENTERPRISE role, truthy organizationId, and create permission', () => {
    expect(
      canAuthorDemands(makeGrant({ role: 'ENTERPRISE', organizationId: 'ent-1', permissions: ['cooperation:enterprise:create'] })),
    ).toBe(true);
    expect(
      canAuthorDemands(makeGrant({ role: 'SCHOOL', organizationId: 'ent-1', permissions: ['cooperation:enterprise:create'] })),
    ).toBe(false);
    expect(
      canAuthorDemands(makeGrant({ role: 'ENTERPRISE', organizationId: null, permissions: ['cooperation:enterprise:create'] })),
    ).toBe(false);
    expect(
      canAuthorDemands(makeGrant({ role: 'ENTERPRISE', organizationId: '', permissions: ['cooperation:enterprise:create'] })),
    ).toBe(false);
    expect(
      canAuthorDemands(makeGrant({ role: 'ENTERPRISE', organizationId: 'ent-1', permissions: ['cooperation:enterprise:read'] })),
    ).toBe(false);
  });

  test('candidateReference extracts uppercase last eight characters without leaking full ID', () => {
    expect(candidateReference('11111111-2222-3333-4444-55556666abcd')).toBe('Hồ sơ #6666ABCD');
    expect(candidateReference('abc12')).toBe('Hồ sơ #ABC12');
    expect(candidateReference('')).toBe('Hồ sơ #');
  });
});
