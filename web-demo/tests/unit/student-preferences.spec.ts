import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import { groupPreferences, isStale, preferenceError } from '../../src/modules/student/preferences';
import type { PreferenceView } from '../../src/modules/student/types';

function makePref(overrides: Partial<PreferenceView> = {}): PreferenceView {
  return {
    preferenceId: 'pref-1',
    studentUserId: 'stu-1',
    schoolOrgId: 'school-1',
    termId: 'term-1',
    opportunityId: 'opp-1',
    intentVersion: 1,
    version: 1,
    status: 'SUBMITTED',
    message: 'Interested in backend internship',
    createdAt: '2026-05-01T08:00:00Z',
    withdrawnAt: null,
    reviewedAt: null,
    reviewedByUserId: null,
    ...overrides
  };
}

test('groupPreferences orders fractional-second Instant after whole-second Instant chronologically', () => {
  const older = makePref({
    preferenceId: 'pref-older',
    opportunityId: 'opp-older',
    createdAt: '2026-05-01T08:00:00Z'
  });
  const newer = makePref({
    preferenceId: 'pref-newer',
    opportunityId: 'opp-newer',
    createdAt: '2026-05-01T08:00:00.500Z'
  });

  const grouped = groupPreferences([older, newer]);
  expect(grouped.map(g => g.current.preferenceId)).toEqual(['pref-newer', 'pref-older']);
});

test('groupPreferences orders timestamps accurately across different ISO-8601 timezone offsets', () => {
  // 09:00:00+07:00 equals 02:00:00Z (6 hours earlier than 08:00:00Z)
  const earlierVietnam = makePref({
    preferenceId: 'pref-vn-02z',
    opportunityId: 'opp-1',
    createdAt: '2026-05-01T09:00:00+07:00'
  });
  const laterUtc = makePref({
    preferenceId: 'pref-utc-08z',
    opportunityId: 'opp-2',
    createdAt: '2026-05-01T08:00:00Z'
  });

  const grouped = groupPreferences([earlierVietnam, laterUtc]);
  expect(grouped.map(g => g.current.preferenceId)).toEqual(['pref-utc-08z', 'pref-vn-02z']);
});

test('groupPreferences groups by termId and opportunityId keeping highest intentVersion as current', () => {
  const v1 = makePref({ preferenceId: 'p1', termId: 't1', opportunityId: 'o1', intentVersion: 1, version: 1 });
  const v2a = makePref({ preferenceId: 'p2a', termId: 't1', opportunityId: 'o1', intentVersion: 2, version: 1 });
  const v2b = makePref({ preferenceId: 'p2b', termId: 't1', opportunityId: 'o1', intentVersion: 2, version: 2 });
  const otherTerm = makePref({ preferenceId: 'p3', termId: 't2', opportunityId: 'o1', intentVersion: 1, version: 1 });

  const grouped = groupPreferences([v1, v2a, v2b, otherTerm]);
  expect(grouped).toHaveLength(2);
  const t1Group = grouped.find(g => g.current.termId === 't1')!;
  expect(t1Group.current.preferenceId).toBe('p2b');
  expect(t1Group.history.map(h => h.preferenceId)).toEqual(['p2a', 'p1']);
});

test('preferenceError and isStale map domain error codes and detect stale states safely', () => {
  const closedErr = new ApiError(409, 'raw server text', 'req-1', 'OPPORTUNITY_CLOSED');
  expect(preferenceError(closedErr)).toBe('Cơ hội đã hết hạn nhận nguyện vọng.');
  expect(isStale(closedErr)).toBe(true);

  const notFoundErr = new ApiError(404, 'raw server text', 'req-2', 'RESOURCE_NOT_FOUND');
  expect(isStale(notFoundErr)).toBe(false);

  const unknownErr = new ApiError(500, 'Unexpected error.', 'req-99', 'UNKNOWN_CODE');
  expect(preferenceError(unknownErr)).toBe('Unexpected error. Mã yêu cầu: req-99.');
  expect(preferenceError(new Error('Network down'))).toBe('Network down');
  expect(preferenceError('non-error')).toBe('Thao tác chưa hoàn tất.');
});
