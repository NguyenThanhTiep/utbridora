import type { Page } from '@playwright/test';
import {isSessionActivity} from '../helpers/session-activity';
import type { Grant, Me } from '../../src/api';
import type { Cohort, ContextAssignment, InternshipGroup } from '../../src/modules/internship/types';
// Shared synthetic wire examples, also round-tripped through DEV06's Java DTOs
// by WorkspaceFrontendContractTest. Never imported by the production entry.
import wire from './internship-wire.json' with { type: 'json' };

export const ids = {
  user: '00000000-0000-4000-8000-000000000001', enterprise: '00000000-0000-4000-8000-000000000002',
  school: '00000000-0000-4000-8000-000000000003', term: '00000000-0000-4000-8000-000000000004',
  hr: '00000000-0000-4000-8000-000000000005', mentor: '00000000-0000-4000-8000-000000000006',
  cohort: '00000000-0000-4000-8000-000000000007', group: '00000000-0000-4000-8000-000000000008',
  case: '00000000-0000-4000-8000-000000000009', other: '00000000-0000-4000-8000-000000000010'
};
export const me: Me = { userId: ids.user, email: 'mentor@example.test', displayName: 'Người kiểm thử T3',
  memberships: [{ role: 'ENTERPRISE', organizationId: ids.enterprise }] };
export const grants: Grant[] = [{ role: 'ENTERPRISE', organizationId: ids.enterprise, permissions: ['t3:workspace:read'] }];
export const hr: ContextAssignment = {
  id: ids.hr, kind: 'HR', userId: ids.user, active: true,
  scope: { schoolOrgId: ids.school, enterpriseOrgId: ids.enterprise, termId: ids.term, groupId: null, caseId: null },
  validFrom: '2026-01-01T00:00:00Z', validUntil: '2027-01-01T00:00:00Z', version: 1,
  grantedBy: ids.other, decisionRef: 'SYNTHETIC-TEST-ONLY'
};
export const mentor: ContextAssignment = { ...hr, id: ids.mentor, kind: 'MENTOR', scope: { ...hr.scope, groupId: ids.group } };
export const cohort: Cohort = wire.cohort;
export const group: InternshipGroup = wire.group;
export const groupWithRepeatedMentors: InternshipGroup = wire.groupWithRepeatedMentors;
export const emptyGroup: InternshipGroup = wire.emptyGroup;

/** Legacy UI fixtures keep optional modules OFF, even with a real backend proxy. */
export async function mockWorkspaceFeatureStatus(page: Page) {
  await mockSessionActivity(page);
  for (const feature of ['screening', 'freelance', 'collaboration', 'notification-center']) {
    await page.route(`**/api/v1/${feature}/status`, route => route.fulfill({ json: { enabled: false, available: false } }));
  }
}

export async function mockContextLabels(page: Page, scope = hr.scope) {
  await mockSessionActivity(page);
  const pageOf = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: 1 });
  await page.route('**/api/v1/partner-media/workspace/*/logo', route =>
    route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: [
    { id: scope.enterpriseOrgId, name: 'Enterprise fixture' }, { id: scope.schoolOrgId, name: 'School fixture' }
  ] }));
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({
    json: pageOf([{ schoolOrgId: scope.schoolOrgId, name: 'School fixture' }])
  }));
  await page.route('**/api/v1/enterprise/demand-references/terms?*', route => route.fulfill({
    json: pageOf([{ termId: scope.termId, termCode: 'TERM-FIXTURE' }])
  }));
}

async function mockSessionActivity(page:Page) {
  await page.route('**/api/v1/auth/activity',route=>{
    isSessionActivity(route.request());
    return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
  });
}
