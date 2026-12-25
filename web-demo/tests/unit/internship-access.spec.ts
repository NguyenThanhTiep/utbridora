import { expect, test } from '@playwright/test';
import type { Grant, Me } from '../../src/api';
import {
  canDiscoverWorkspace,
  cohortInScope,
  groupInScope,
  usableAssignments,
  workspacePermission
} from '../../src/modules/internship/access';
import type { Cohort, ContextAssignment, InternshipGroup } from '../../src/modules/internship/types';

const baseMe: Me = {
  userId: 'u-1',
  email: 'hr@corp.vn',
  displayName: 'HR One',
  memberships: [{ role: 'ENTERPRISE', organizationId: 'ent-1' }]
};

const baseGrants: Grant[] = [
  { role: 'ENTERPRISE', organizationId: 'ent-1', permissions: [workspacePermission] }
];

function makeAssignment(overrides: Partial<ContextAssignment> = {}): ContextAssignment {
  return {
    id: 'a-1',
    kind: 'HR',
    userId: 'u-1',
    scope: {
      schoolOrgId: 'school-1',
      enterpriseOrgId: 'ent-1',
      termId: 'term-1',
      groupId: null,
      caseId: null
    },
    active: true,
    validFrom: '2026-12-01T00:00:00Z',
    validUntil: '2026-12-31T00:00:00Z',
    version: 1,
    grantedBy: 'admin-1',
    decisionRef: 'DEC-1',
    ...overrides
  };
}

test('canDiscoverWorkspace requires ENTERPRISE membership with non-empty organizationId', () => {
  expect(canDiscoverWorkspace(baseMe)).toBe(true);
  expect(canDiscoverWorkspace({ ...baseMe, memberships: [{ role: 'ENTERPRISE', organizationId: null }] })).toBe(false);
  expect(canDiscoverWorkspace({ ...baseMe, memberships: [{ role: 'ENTERPRISE', organizationId: '' }] })).toBe(false);
  expect(canDiscoverWorkspace({ ...baseMe, memberships: [{ role: 'SCHOOL_STAFF', organizationId: 'school-1' }] })).toBe(false);
  expect(canDiscoverWorkspace({ ...baseMe, memberships: [] })).toBe(false);
});

test('usableAssignments enforces half-open [validFrom, validUntil) time window', () => {
  const fromMs = Date.parse('2026-12-01T00:00:00Z');
  const untilMs = Date.parse('2026-12-31T00:00:00Z');
  const assignment = makeAssignment();

  expect(usableAssignments([assignment], baseMe, baseGrants, fromMs)).toHaveLength(1);
  expect(usableAssignments([assignment], baseMe, baseGrants, fromMs - 1)).toHaveLength(0);
  expect(usableAssignments([assignment], baseMe, baseGrants, untilMs - 1)).toHaveLength(1);
  expect(usableAssignments([assignment], baseMe, baseGrants, untilMs)).toHaveLength(0);

  const badDate = makeAssignment({ validFrom: 'not-a-date' });
  expect(usableAssignments([badDate], baseMe, baseGrants, fromMs)).toHaveLength(0);
});

test('usableAssignments enforces role, caseId isolation, mentor groupId, and cross-org grants', () => {
  const now = Date.parse('2026-12-15T00:00:00Z');

  // Coordinator excluded; inactive excluded; wrong user excluded
  expect(usableAssignments([makeAssignment({ kind: 'COORDINATOR' })], baseMe, baseGrants, now)).toHaveLength(0);
  expect(usableAssignments([makeAssignment({ active: false })], baseMe, baseGrants, now)).toHaveLength(0);
  expect(usableAssignments([makeAssignment({ userId: 'u-other' })], baseMe, baseGrants, now)).toHaveLength(0);

  // Case-only authority must not unlock group overview
  const caseOnly = makeAssignment({
    scope: { schoolOrgId: 'school-1', enterpriseOrgId: 'ent-1', termId: 'term-1', groupId: 'g-1', caseId: 'case-1' }
  });
  expect(usableAssignments([caseOnly], baseMe, baseGrants, now)).toHaveLength(0);

  // Mentor requires groupId; HR allows null groupId
  const mentorNoGroup = makeAssignment({ kind: 'MENTOR' });
  expect(usableAssignments([mentorNoGroup], baseMe, baseGrants, now)).toHaveLength(0);
  const mentorWithGroup = makeAssignment({
    kind: 'MENTOR',
    scope: { schoolOrgId: 'school-1', enterpriseOrgId: 'ent-1', termId: 'term-1', groupId: 'g-1', caseId: null }
  });
  expect(usableAssignments([mentorWithGroup], baseMe, baseGrants, now)).toHaveLength(1);

  // Cross-org permission isolation: grant for ent-2 must not authorize ent-1
  const otherOrgGrants: Grant[] = [
    { role: 'ENTERPRISE', organizationId: 'ent-2', permissions: [workspacePermission] }
  ];
  expect(usableAssignments([makeAssignment()], baseMe, otherOrgGrants, now)).toHaveLength(0);
});

test('cohortInScope and groupInScope enforce exact org/term/cohort/group and mentor membership', () => {
  const cohort: Cohort = {
    cohortId: 'c-1',
    enterpriseOrgId: 'ent-1',
    schoolOrgId: 'school-1',
    termId: 'term-1',
    code: 'C1',
    name: 'Cohort 1',
    version: 1
  };
  const group: InternshipGroup = {
    groupId: 'g-1',
    cohortId: 'c-1',
    code: 'G1',
    caseIds: ['case-1'],
    mentorUserIds: ['u-1'],
    version: 1
  };

  const hrAll = makeAssignment({ kind: 'HR' }) as ContextAssignment & { kind: 'HR' };
  expect(cohortInScope(cohort, hrAll)).toBe(true);
  expect(cohortInScope({ ...cohort, termId: 'term-2' }, hrAll)).toBe(false);
  expect(groupInScope(group, cohort, hrAll)).toBe(true);

  const mentorAssigned = makeAssignment({
    kind: 'MENTOR',
    scope: { schoolOrgId: 'school-1', enterpriseOrgId: 'ent-1', termId: 'term-1', groupId: 'g-1', caseId: null }
  }) as ContextAssignment & { kind: 'MENTOR' };
  expect(groupInScope(group, cohort, mentorAssigned)).toBe(true);
  expect(groupInScope({ ...group, mentorUserIds: ['u-other'] }, cohort, mentorAssigned)).toBe(false);
  expect(groupInScope({ ...group, groupId: 'g-2' }, cohort, mentorAssigned)).toBe(false);
});
