import { expect, test } from '@playwright/test';
import { localTime, localTimeSecond } from '../../src/modules/screening/types';

test('invalid screening timestamps consistently produce empty form values', () => {
  for (const input of ['', ' ', 'invalid-iso', '2026-99-01T12:00:00Z']) {
    expect(localTime(input)).toBe('');
    expect(localTimeSecond(input)).toBe('');
  }
});
for (const [zone, input, expected] of [
  ['UTC', '2024-12-30T23:09:10.987Z', '2024-12-30T23:09:10'],
  ['Asia/Bangkok', '2024-12-30T23:09:10.987Z', '2024-12-31T06:09:10'],
  ['America/New_York', '2024-12-30T23:09:10.987Z', '2024-12-30T18:09:10'],
  ['America/New_York', '2024-07-01T23:09:10.987Z', '2024-07-01T19:09:10'],
]) {
  test('screening timestamp preserves local wall time in ' + zone + ' for ' + input, () => {
    const prior = process.env.TZ;
    try {
      process.env.TZ = zone;
      expect(localTime(input)).toBe(expected.slice(0, 16));
      expect(localTimeSecond(input)).toBe(expected);
    } finally {
      if (prior === undefined) delete process.env.TZ;
      else process.env.TZ = prior;
    }
  });
}
