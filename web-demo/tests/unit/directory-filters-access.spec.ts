import { expect, test } from '@playwright/test';
import type { Grant } from '../../src/api';
import { canAuthorDemands } from '../../src/modules/cooperation/access';
import { directoryQuery } from '../../src/modules/partners/directory-filters';
import { hasScopedPermission, studentGrants } from '../../src/modules/student/access';

test('directoryQuery sets default page size 25 and includes only non-empty scalar filters', () => {
  const empty = directoryQuery({}, 0);
  expect(empty.get('page')).toBe('0');
  expect(empty.get('size')).toBe('25');
  expect(Array.from(empty.keys())).toEqual(['page', 'size']);

  const filled = directoryQuery({
    name: 'UTBridora',
    locationCode: 'VN-SG',
    fromDate: '2026-01-01',
    toDate: '2026-12-31',
    acceptingConnections: 'true',
  }, 2);
  expect(filled.get('page')).toBe('2');
  expect(filled.get('name')).toBe('UTBridora');
  expect(filled.get('locationCode')).toBe('VN-SG');
  expect(filled.get('fromDate')).toBe('2026-01-01');
  expect(filled.get('toDate')).toBe('2026-12-31');
  expect(filled.get('acceptingConnections')).toBe('true');
});

test('directoryQuery uses singular organizationType for one selection and JSON array for multiple', () => {
  const single = directoryQuery({ organizationTypes: ['ENTERPRISE'] }, 0);
  expect(single.get('organizationType')).toBe('ENTERPRISE');
  expect(single.get('organizationTypes')).toBeNull();

  const plural = directoryQuery({ organizationTypes: ['UNIVERSITY', 'ENTERPRISE'] }, 0);
  expect(plural.get('organizationType')).toBeNull();
  expect(JSON.parse(plural.get('organizationTypes')!)).toEqual(['UNIVERSITY', 'ENTERPRISE']);
});

test('directoryQuery uses singular sectorNamespace/sectorCode for one sector and JSON array for multiple', () => {
  const single = directoryQuery({ sectorRefs: [{ namespace: 'VSIC', code: '6201' }] }, 1);
  expect(single.get('sectorNamespace')).toBe('VSIC');
  expect(single.get('sectorCode')).toBe('6201');
  expect(single.get('sectorRefs')).toBeNull();

  const plural = directoryQuery({
    sectorRefs: [
      { namespace: 'VSIC', code: '6201' },
      { namespace: 'VSIC', code: '6202' },
    ],
  }, 1);
  expect(plural.get('sectorNamespace')).toBeNull();
  expect(plural.get('sectorCode')).toBeNull();
  expect(JSON.parse(plural.get('sectorRefs')!)).toEqual([
    { namespace: 'VSIC', code: '6201' },
    { namespace: 'VSIC', code: '6202' },
  ]);

  const multiNamespace = directoryQuery({
    sectorRefs: [
      { namespace: 'VSIC', code: '6201' },
      { namespace: 'ISIC', code: '6201' },
    ],
  }, 1);
  expect(multiNamespace.get('sectorNamespace')).toBeNull();
  expect(multiNamespace.get('sectorCode')).toBeNull();
  expect(JSON.parse(multiNamespace.get('sectorRefs')!)).toEqual([
    { namespace: 'VSIC', code: '6201' },
    { namespace: 'ISIC', code: '6201' },
  ]);
});

test('canAuthorDemands requires ENTERPRISE role, non-empty organizationId, and create permission', () => {
  const valid: Grant = {
    role: 'ENTERPRISE',
    organizationId: 'org-1',
    permissions: ['cooperation:enterprise:read', 'cooperation:enterprise:create'],
  };
  expect(canAuthorDemands(valid)).toBe(true);
  expect(canAuthorDemands({ ...valid, role: 'UNIVERSITY' })).toBe(false);
  expect(canAuthorDemands({ ...valid, organizationId: null })).toBe(false);
  expect(canAuthorDemands({ ...valid, permissions: ['cooperation:enterprise:read'] })).toBe(false);
});

test('hasScopedPermission and studentGrants enforce organization-scoped RBAC boundaries', () => {
  const grants: Grant[] = [
    { role: 'STUDENT', organizationId: 'uni-1', permissions: ['student_profile:self:read', 'student_profile:self:write'] },
    { role: 'STUDENT', organizationId: null, permissions: ['student_profile:self:read'] },
    { role: 'STUDENT', organizationId: 'uni-2', permissions: ['other:perm'] },
    { role: 'UNIVERSITY', organizationId: 'uni-1', permissions: ['student_profile:self:read'] },
  ];

  expect(hasScopedPermission(grants, 'uni-1', 'STUDENT', 'student_profile:self:write')).toBe(true);
  expect(hasScopedPermission(grants, 'uni-2', 'STUDENT', 'student_profile:self:write')).toBe(false);
  expect(hasScopedPermission(grants, 'uni-1', 'ENTERPRISE', 'student_profile:self:read')).toBe(false);

  const validStudents = studentGrants(grants);
  expect(validStudents).toHaveLength(1);
  expect(validStudents[0].organizationId).toBe('uni-1');
});
