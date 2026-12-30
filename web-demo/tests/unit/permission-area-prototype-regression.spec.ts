import { expect, test } from '@playwright/test';
import { permissionAreaForKind } from '../../src/modules/permissions/types';

test('permissionAreaForKind falls back to general for Object.prototype keys and unknown kinds', () => {
  expect(permissionAreaForKind('toString')).toBe('general');
  expect(permissionAreaForKind('constructor')).toBe('general');
  expect(permissionAreaForKind('valueOf')).toBe('general');
  expect(permissionAreaForKind('hasOwnProperty')).toBe('general');
  expect(permissionAreaForKind('__proto__')).toBe('general');
  expect(permissionAreaForKind('UNKNOWN_KIND')).toBe('general');
});

test('permissionAreaForKind maps all supported grant kinds accurately', () => {
  expect(permissionAreaForKind('MANDATE')).toBe('organization');
  expect(permissionAreaForKind('SCHOOL_DELEGATION')).toBe('school');
  expect(permissionAreaForKind('CONTEXT_ASSIGNMENT')).toBe('internship');
  expect(permissionAreaForKind('SCREENING_ASSIGNMENT')).toBe('screening');
  expect(permissionAreaForKind('FREELANCE_ASSIGNMENT')).toBe('freelance');
});
