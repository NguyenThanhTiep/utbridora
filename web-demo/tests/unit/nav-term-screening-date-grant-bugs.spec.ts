import { test, expect } from '@playwright/test';
import { screenDestination } from '../../src/navigation/transitions';
import { buildNavigation } from '../../src/navigation/model';
import { view } from '../../src/routing/routes';
import { normalizeCustomTermCode } from '../../src/modules/onboarding/SchoolTermFields';
import { screeningDecisionText } from '../../src/modules/cooperation/proposals/ScreeningDecisionStatus';
import { localCalendarDate, shiftedLocalDate } from '../../src/ui/localDate';
import { grantState, type GrantView } from '../../src/modules/permissions/types';

test.describe('FE-BUG-10: navigation hash/scope loss, term code, screening status, localDate, and grantState fail-open bugs', () => {
  test('BUG-01: screenDestination must preserve notificationFocus hash when reselecting the current screen', () => {
    const focusId = '11111111-1111-4111-8111-111111111111';
    const current = view('internship', {
      section: 'overview',
      notificationFocus: 'assignment',
      notificationFocusId: focusId,
    });

    const next = screenDestination(current, 'internship');
    expect(next).not.toBeNull();
    expect(
      next?.notificationFocus,
      'BUG navigation/transitions.ts:6-9 (canonical): calls readRoute(url.pathname, url.search) without url.hash, stripping notificationFocus on same-screen navigation',
    ).toBe('assignment');
    expect(next?.notificationFocusId).toBe(focusId);
  });

  test('BUG-02: buildNavigation must preserve context orgId/schoolId/termId on portal sidebar links when currentRoute is a non-portal screen', () => {
    const orgId = '11111111-1111-4111-8111-111111111111';
    const termId = '22222222-2222-4222-8222-222222222222';
    const nav = buildNavigation({
      viewerId: 'u-school-1',
      context: { audience: 'school', orgId, schoolId: orgId, termId },
      entryIds: ['school', 'account'],
      currentRoute: view('account'),
    });

    const portalNodes = nav.groups.flatMap(g => g.items).filter(item => item.screen === 'school' && item.route);
    expect(portalNodes.length).toBeGreaterThan(0);
    expect(
      portalNodes[0].route?.orgId,
      'BUG navigation/model.ts:65-66 (buildNavigation): passing non-portal currentRoute into portalDestination discards context.orgId/schoolId/termId from all portal sidebar links',
    ).toBe(orgId);
    expect(portalNodes[0].route?.termId).toBe(termId);
  });

  test('BUG-03: normalizeCustomTermCode must not leave a trailing hyphen after truncating to 64 characters', () => {
    const input = 'A'.repeat(63) + '-EXTRA-SUFFIX';
    const normalized = normalizeCustomTermCode(input);

    expect(normalized.length).toBeLessThanOrEqual(64);
    expect(
      normalized.endsWith('-'),
      `BUG modules/onboarding/SchoolTermFields.tsx:19-20 (normalizeCustomTermCode): strips trailing hyphens BEFORE .slice(0, 64), producing "${normalized}" with trailing "-"`,
    ).toBe(false);
  });

  test('BUG-04: screeningDecisionText must safely handle prototype keys and unknown status values without returning Function or undefined', () => {
    const protoText = screeningDecisionText({ status: 'toString' } as never);
    const unknownText = screeningDecisionText({ status: 'UNKNOWN_STATUS' } as never);

    expect(
      typeof protoText,
      'BUG modules/cooperation/proposals/ScreeningDecisionStatus.tsx:4-6 (screeningDecisionText): unguarded object lookup leaks Object.prototype.toString Function',
    ).toBe('string');
    expect(
      typeof unknownText,
      'BUG modules/cooperation/proposals/ScreeningDecisionStatus.tsx:4-6 (screeningDecisionText): unknown status returns undefined instead of a fallback string',
    ).toBe('string');
  });

  test('BUG-05: localCalendarDate and shiftedLocalDate must never emit "NaN-NaN-NaN" or unpadded 2-digit years', () => {
    const invalidRes = localCalendarDate(new Date('not-a-date'));
    const shiftedNaN = shiftedLocalDate(Number.NaN, new Date('2026-12-31T00:00:00Z'));

    expect(
      invalidRes,
      'BUG ui/localDate.ts:2-4 (localCalendarDate): invalid Date emits "NaN-NaN-NaN" instead of rejecting or returning empty string',
    ).not.toContain('NaN');
    expect(
      shiftedNaN,
      'BUG ui/localDate.ts:5-7 (shiftedLocalDate): NaN day offset emits "NaN-NaN-NaN"',
    ).not.toContain('NaN');
  });

  test('BUG-06: grantState must fail closed instead of returning "effective" when validUntil or validFrom is an unparseable date string', () => {
    const corruptedGrant: GrantView = {
      id: 'g-1',
      kind: 'MANDATE',
      userId: 'u-1',
      displayName: 'Rep',
      email: 'rep@corp.vn',
      organizationId: 'org-1',
      organizationName: 'Corp',
      scopeLabel: 'Org',
      permissionCodes: ['partner:profile:manage'],
      effectivePermissionCodes: ['partner:profile:manage'],
      validFrom: '2026-01-01T00:00:00Z',
      validUntil: 'corrupted-expiry-date',
      active: true,
      effective: true,
      version: 1,
      grantedBy: 'admin-1',
      grantorName: 'Admin',
      canAmend: false,
      canRevoke: false,
      managePath: '/workspace/permissions',
      explanation: 'Active mandate',
    };

    const state = grantState(corruptedGrant, Date.parse('2026-12-31T00:00:00Z'));
    expect(
      state.id,
      'BUG modules/permissions/types.ts:39-46 (grantState): Date.parse("corrupted-expiry-date") <= now evaluates to false, failing OPEN as "effective"',
    ).not.toBe('effective');
  });
});
