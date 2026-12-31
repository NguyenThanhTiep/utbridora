import { expect, test } from '@playwright/test';
import { localCalendarDate, shiftedLocalDate } from '../../src/ui/localDate';

test('UCCT-407 localCalendarDate and shiftedLocalDate return empty string for invalid inputs and pad short years', () => {
  expect(localCalendarDate(new Date('not-a-date'))).toBe('');
  expect(shiftedLocalDate(Number.NaN, new Date(2026, 11, 31))).toBe('');
  expect(shiftedLocalDate(Number.POSITIVE_INFINITY, new Date(2026, 11, 31))).toBe('');
  expect(shiftedLocalDate(3, new Date('not-a-date'))).toBe('');

  const shortYear = new Date(2026, 0, 5);
  shortYear.setFullYear(45);
  expect(localCalendarDate(shortYear)).toBe('0045-01-05');

  expect(localCalendarDate(new Date(2026, 11, 31))).toBe('2026-12-31');
  expect(shiftedLocalDate(1, new Date(2026, 11, 31))).toBe('2027-01-01');
});
