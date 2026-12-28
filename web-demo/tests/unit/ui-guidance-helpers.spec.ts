import { expect, test } from '@playwright/test';
import { assignmentDecisionLabel } from '../../src/ui/decisionReference';
import { localCalendarDate, numberedLabels, shiftedLocalDate } from '../../src/ui/localDate';
import { permissionHelpArea, permissionHelpHref } from '../../src/ui/permissionHelp';

test('permissionHelpArea maps all seven domain route groups and strips query strings', () => {
  expect(permissionHelpArea('/screening/cases?page=2')).toBe('screening');
  expect(permissionHelpArea('/tuyen-chon')).toBe('screening');
  expect(permissionHelpArea('/freelance/projects/1')).toBe('freelance');
  expect(permissionHelpArea('/t3/workspace')).toBe('internship');
  expect(permissionHelpArea('/meetings/room-1')).toBe('internship');
  expect(permissionHelpArea('/collaboration/inbox')).toBe('internship');
  expect(permissionHelpArea('/school-delegations/list')).toBe('school');
  expect(permissionHelpArea('/matching/candidates')).toBe('school');
  expect(permissionHelpArea('/partner-directory?size=25')).toBe('organization');
  expect(permissionHelpArea('/admin/users')).toBe('admin');
  expect(permissionHelpArea('/unknown/path')).toBe('general');
});

test('permissionHelpHref builds exact workspace permission URLs without partial-prefix collisions', () => {
  expect(permissionHelpHref('/freelance/123?tab=deliveries')).toBe('/workspace/permissions?area=freelance');
  expect(permissionHelpHref('/freelancer-profile')).toBe('/workspace/permissions?area=general');
  expect(permissionHelpHref('/admin')).toBe('/workspace/permissions?area=general');
  expect(permissionHelpHref('/admin/roles')).toBe('/workspace/permissions?area=admin');
});

test('localCalendarDate formats single-digit month and day with leading zeros', () => {
  expect(localCalendarDate(new Date(2026, 0, 5, 23, 59, 0))).toBe('2026-01-05');
  expect(localCalendarDate(new Date(2026, 11, 31, 0, 1, 0))).toBe('2026-12-31');
});

test('shiftedLocalDate handles positive, negative, month-end, leap-year, and cross-year transitions', () => {
  expect(shiftedLocalDate(1, new Date(2026, 0, 31, 12, 0, 0))).toBe('2026-02-01');
  expect(shiftedLocalDate(-1, new Date(2026, 2, 1, 12, 0, 0))).toBe('2026-02-28');
  expect(shiftedLocalDate(1, new Date(2024, 1, 28, 12, 0, 0))).toBe('2024-02-29');
  expect(shiftedLocalDate(-1, new Date(2024, 2, 1, 12, 0, 0))).toBe('2024-02-29');
  expect(shiftedLocalDate(0, new Date(2026, 6, 9, 12, 0, 0))).toBe('2026-07-09');
  expect(shiftedLocalDate(1, new Date(2026, 11, 31, 12, 0, 0))).toBe('2027-01-01');
  expect(shiftedLocalDate(-1, new Date(2027, 0, 1, 12, 0, 0))).toBe('2026-12-31');
});

test('numberedLabels and assignmentDecisionLabel preserve stable numbering and synthetic reference labels', () => {
  const labelFor = numberedLabels('Người tham gia');
  expect(labelFor('user-a')).toBe('Người tham gia 1');
  expect(labelFor('user-b')).toBe('Người tham gia 2');
  expect(labelFor('user-a')).toBe('Người tham gia 1');
  expect(labelFor('user-c')).toBe('Người tham gia 3');

  expect(assignmentDecisionLabel('utb-synth-20261228-v1/SYNTHETIC')).toBe('Phân công mẫu');
  expect(assignmentDecisionLabel('utb-synth-20261228-v12/SYNTHETIC')).toBe('Phân công mẫu');
  expect(assignmentDecisionLabel('QD-2026-0042')).toBe('QD-2026-0042');
  expect(assignmentDecisionLabel('utb-synth-2026-v1/SYNTHETIC')).toBe('utb-synth-2026-v1/SYNTHETIC');
});
