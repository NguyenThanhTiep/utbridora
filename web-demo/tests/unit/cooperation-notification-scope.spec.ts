import { expect, test } from '@playwright/test';
import { projectNotifications, type NotificationScope, type ProposalNotificationSource } from '../../src/modules/cooperation/notifications/notificationService';
import type { Demand } from '../../src/modules/cooperation/types';
import type { CooperationRecord } from '../../src/modules/cooperation/WorkflowViews';

const schoolScope: NotificationScope = { org: 'school-A', side: 'school', viewerId: 'viewer', schoolOrgId: '', termId: '' };
const demand = (id: string, schoolOrgId: string): Demand => ({
  demandId: id, data: { schoolOrgId, termId: 'term-1', title: id },
} as unknown as Demand);
const cooperation = (id: string, overrides: Partial<CooperationRecord> = {}): CooperationRecord => ({
  cooperationId: id, demandId: `d-${id}`, enterpriseOrgId: 'enterprise-A', termId: 'term-1',
  state: 'SUBMITTED', version: 1, submissionNo: 1, submittedAt: '2026-10-01T00:00:00Z', ...overrides,
} as CooperationRecord);
function group(row: CooperationRecord, state: 'SHARED' | 'ENTERPRISE_ACCEPTED'): ProposalNotificationSource {
  return { cooperation: row, items: [{ cooperationId: row.cooperationId, proposalItemId: `p-${row.cooperationId}`,
    version: 1, state, shareId: `share-${row.cooperationId}`, placementId: null }] } as unknown as ProposalNotificationSource;
}

test('school inbox resolves the school through Demand and rejects other or unknown schools', () => {
  const own = cooperation('own'), other = cooperation('other'), unknown = cooperation('unknown');
  const rows = projectNotifications(schoolScope, [], [own, other, unknown],
    [demand(own.demandId, 'school-A'), demand(other.demandId, 'school-B')], []);
  expect(rows.map(row => row.target.cooperationId)).toEqual(['own']);
  expect(rows[0].category).toBe('cooperation');
});

test('explicit school and term selections must agree with the school inbox owner', () => {
  const row = cooperation('own');
  const demands = [demand(row.demandId, 'school-A')];
  expect(projectNotifications({ ...schoolScope, schoolOrgId: 'school-A', termId: 'term-1' }, [], [row], demands, [])).toHaveLength(1);
  expect(projectNotifications({ ...schoolScope, schoolOrgId: 'school-B' }, [], [row], demands, [])).toEqual([]);
  expect(projectNotifications({ ...schoolScope, termId: 'term-2' }, [], [row], demands, [])).toEqual([]);
});

test('a cooperation with an explicit authorized school remains visible without a Demand row', () => {
  const row = cooperation('own', { schoolOrgId: 'school-A' });
  expect(projectNotifications(schoolScope, [], [row], [], []).map(n => n.target.cooperationId)).toEqual(['own']);
});

test('placement notifications apply the same resolved school and term boundaries', () => {
  const own = cooperation('own', { state: 'APPROVED' });
  const other = cooperation('other', { state: 'APPROVED' });
  const wrongTerm = cooperation('old', { state: 'APPROVED', termId: 'term-2' });
  const demands = [demand(own.demandId, 'school-A'), demand(other.demandId, 'school-B'), demand(wrongTerm.demandId, 'school-A')];
  const rows = projectNotifications({ ...schoolScope, termId: 'term-1' }, [], [own, other, wrongTerm], demands,
    [group(own, 'ENTERPRISE_ACCEPTED'), group(other, 'ENTERPRISE_ACCEPTED'), group(wrongTerm, 'ENTERPRISE_ACCEPTED')]);
  expect(rows.map(n => [n.category, n.target.cooperationId])).toEqual([['placement', 'own']]);
});

test('enterprise proposal notifications preserve enterprise, resolved school and term filtering', () => {
  const own = cooperation('own', { state: 'APPROVED' });
  const otherSchool = cooperation('other-school', { state: 'APPROVED' });
  const otherEnterprise = cooperation('other-enterprise', { state: 'APPROVED', enterpriseOrgId: 'enterprise-B' });
  const otherTerm = cooperation('other-term', { state: 'APPROVED', termId: 'term-2' });
  const rows = [own, otherSchool, otherEnterprise, otherTerm];
  const demands = rows.map(row => demand(row.demandId, row === otherSchool ? 'school-B' : 'school-A'));
  const scope: NotificationScope = { org: 'enterprise-A', side: 'enterprise', viewerId: 'viewer', schoolOrgId: 'school-A', termId: 'term-1' };
  expect(projectNotifications(scope, [], rows, demands, rows.map(row => group(row, 'SHARED')))
    .map(n => [n.category, n.target.cooperationId])).toEqual([['cooperation', 'own'], ['proposal', 'own']]);
});

test('proposal metadata cannot override the current cooperation resolved school', () => {
  const current = cooperation('scoped', { state: 'APPROVED', version: 2 });
  const stale = { ...current, version: 1, schoolOrgId: 'school-A' };
  const proposals = [group(stale, 'ENTERPRISE_ACCEPTED')];
  expect(projectNotifications(schoolScope, [], [current],
    [demand(current.demandId, 'school-B')], proposals)).toEqual([]);
  expect(projectNotifications(schoolScope, [], [current], [], proposals)).toEqual([]);
  expect(projectNotifications(schoolScope, [], [current],
    [demand(current.demandId, 'school-A')], proposals)
    .map(row => [row.category, row.target.cooperationId])).toEqual([['placement', 'scoped']]);
});
