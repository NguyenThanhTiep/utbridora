import { test, expect } from '@playwright/test';
import { localDate } from '../../src/modules/partners/network-api';
import { signatureTime } from '../../src/modules/cooperation/workflow/signatureApi';
import { formatDateDMY, formatDateInputDMY } from '../../src/ui/dateFormat';
import { academicTermDisplay } from '../../src/ui/academicTerms';
import { localTime, localTimeSecond } from '../../src/modules/screening/types';

test.describe('FE-BUG-03: Date, Time, and Academic Term Parsing & Validation Bugs', () => {
  test('localDate handles empty or invalid timestamp gracefully without throwing RangeError', () => {
    expect(() => localDate('')).not.toThrow();
    expect(() => localDate('not-a-date')).not.toThrow();
    expect(localDate('')).not.toContain('Invalid');
  });

  test('signatureTime returns safe fallback instead of "Invalid Date" for malformed timestamp', () => {
    const formatted = signatureTime('not-a-valid-timestamp');
    expect(formatted).not.toContain('Invalid');
    expect(formatted).toBe('—');
  });

  test('formatDateDMY and formatDateInputDMY reject impossible calendar dates and garbage datetime suffixes', () => {
    // Feb 30 does not exist; should not format as a valid DD/MM/YYYY date
    expect(formatDateDMY('2026-02-30')).not.toBe('30/02/2026');
    expect(formatDateInputDMY('2026-02-30', 'date')).toBe('');
    // Impossible hour/minute/second + trailing garbage must be rejected
    expect(formatDateInputDMY('2026-05-01T99:99:99garbage', 'datetime-local')).toBe('');
  });

  test('academicTermDisplay rejects impossible calendar dates and inverted startDate > endDate ranges', () => {
    const impossible = academicTermDisplay({
      termCode: '2026-2027-HK1',
      startDate: '2026-02-30',
      endDate: '2026-06-31',
    });
    expect(impossible.period).toBe('');

    const inverted = academicTermDisplay({
      termCode: '2026-2027-HK1',
      startDate: '2026-12-31',
      endDate: '2026-01-01',
    });
    expect(inverted.period).toBe('');
  });

  test('screening localTime and localTimeSecond handle empty or invalid ISO strings without throwing RangeError', () => {
    expect(() => localTime('')).not.toThrow();
    expect(() => localTime('invalid-iso')).not.toThrow();
    expect(() => localTimeSecond('')).not.toThrow();
    expect(localTime('')).toBe('');
  });
});
