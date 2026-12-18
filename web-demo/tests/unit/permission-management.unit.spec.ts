import { test, expect } from '@playwright/test';
import { readRoute, routeHref, view } from '../../src/routing/routes';
import { grantState, groupPermissions, safeManagePath, type GrantView } from '../../src/modules/permissions/types';
import { permissionHelpArea, permissionHelpHref } from '../../src/ui/permissionHelp';
import { clearOperationFeedback, mutationFailed, mutationFeedback, operationFeedbackStore } from '../../src/ui/operationFeedback';

test('permission guidance routes preserve only the supported context', () => {
  for (const permissionArea of ['general', 'organization', 'school', 'internship', 'screening', 'freelance', 'admin'] as const) {
    const route = view('permission-management', { permissionArea }), url = new URL(routeHref(route), 'https://unit.test');
    expect(readRoute(url.pathname, url.search)).toEqual(route);
  }
  expect(readRoute('/workspace/permissions')).toEqual(view('permission-management'));
  for (const search of ['?area=other', '?area=school&area=admin', '?returnTo=https://other.test', '?area=school&organizationId=hidden'])
    expect(readRoute('/workspace/permissions', search)).toEqual({ kind: 'not-found' });
});

test('navigation links reject external destinations and backslash aliases', () => {
  for (const path of ['https://outside.test/path', '//outside.test', '/\\outside.test', '/test\ncontent', 'javascript:alert(1)']) expect(safeManagePath(path)).toBeNull();
  expect(safeManagePath('/school/setup?term=one')).toBe('/school/setup?term=one');
});

test('permission groups deduplicate codes while preserving source labels and descriptions', () => {
  const catalog = [{ code: 'one', label: 'Xem hồ sơ', group: 'Hồ sơ', description: 'Trong trường và kỳ được giao.' }];
  const groups = groupPermissions(['one', 'one', 'unknown'], catalog);
  expect(groups).toHaveLength(2); expect(groups[0].options).toEqual(catalog);
  expect(groups[1].options[0].label).toBe('unknown');
});

test('status separates future, expired, withdrawn and blocked current grants', () => {
  const now = Date.parse('2026-12-11T12:00:00Z'), base = { active: true, effective: true, validFrom: '2026-12-01T00:00:00Z', validUntil: '2026-12-31T00:00:00Z' } as GrantView;
  expect(grantState(base, now).id).toBe('effective');
  expect(grantState({ ...base, effective: false }, now).id).toBe('blocked');
  expect(grantState({ ...base, active: false }, now).id).toBe('inactive');
  expect(grantState({ ...base, validFrom: '2026-12-15T00:00:00Z' }, now).id).toBe('scheduled');
  expect(grantState({ ...base, validUntil: '2026-12-10T00:00:00Z' }, now).id).toBe('inactive');
  expect(grantState({ ...base, validFrom: null, validUntil: null }, now).id).toBe('effective');
});

test('help uses business route context without echoing target IDs or search', () => {
  expect(permissionHelpArea('/t3/context-assignments/private-id')).toBe('internship');
  expect(permissionHelpHref('/screening/plans/private-id/assignments?student=secret')).toBe('/workspace/permissions?area=screening');
  expect(permissionHelpArea('/admin/organizations/private-id')).toBe('admin');
});

test('explicit forbidden mutations link to help, CSRF failures and hidden resources do not', () => {
  const operation = mutationFeedback('/screening/plans/example/assignments', { method: 'POST' })!;
  clearOperationFeedback(); mutationFailed(operation, { status: 403, errorCode: 'ACCESS_DENIED' });
  expect(operationFeedbackStore.getSnapshot()[0].action?.href).toBe('/workspace/permissions?area=screening');
  clearOperationFeedback(); mutationFailed(operation, { status: 403, errorCode: 'CSRF_INVALID' });
  expect(operationFeedbackStore.getSnapshot()[0].action).toBeUndefined();
  clearOperationFeedback(); mutationFailed(operation, { status: 404, errorCode: 'RESOURCE_NOT_FOUND' });
  expect(operationFeedbackStore.getSnapshot()[0].action).toBeUndefined();
  clearOperationFeedback(); mutationFailed(operation, { status: 403, errorCode: null });
  expect(operationFeedbackStore.getSnapshot()[0].action).toBeUndefined();
  clearOperationFeedback();
});
