import { expect, test } from '@playwright/test';
import {
  normalizeCustomTermCode,
  schoolTermCode,
  schoolTermDraft,
} from '../../src/modules/onboarding/SchoolTermFields';

test('normalizeCustomTermCode strips Vietnamese diacritics, maps đ/Đ to D, and preserves allowed punctuation', () => {
  expect(normalizeCustomTermCode('  Kỳ thực tập đặc biệt 2026  ')).toBe('KY-THUC-TAP-DAC-BIET-2026');
  expect(normalizeCustomTermCode('Đợt 1 / 2026:A.B_C')).toBe('DOT-1-/-2026:A.B_C');
  expect(normalizeCustomTermCode('đăng ký học kỳ hè')).toBe('DANG-KY-HOC-KY-HE');
});

test('normalizeCustomTermCode strips disallowed symbols, collapses hyphens, and trims leading/trailing edges', () => {
  expect(normalizeCustomTermCode('---...///@!#hoc---ky---1---')).toBe('HOC-KY-1');
  expect(normalizeCustomTermCode('$%^@#!')).toBe('');
  expect(normalizeCustomTermCode('___2026__')).toBe('2026__');
});

test('normalizeCustomTermCode enforces exact 64-character maximum length boundary', () => {
  const exact64 = 'A'.repeat(64);
  const over70 = 'B'.repeat(70);
  expect(normalizeCustomTermCode(exact64)).toBe(exact64);
  expect(normalizeCustomTermCode(exact64)).toHaveLength(64);
  expect(normalizeCustomTermCode(over70)).toBe('B'.repeat(64));
  expect(normalizeCustomTermCode(over70)).toHaveLength(64);
});

test('schoolTermDraft parses canonical academic term codes into structured semester drafts', () => {
  expect(schoolTermDraft('2026-2027-HK1')).toEqual({ kind: 'HK1', startYear: '2026', customCode: '' });
  expect(schoolTermDraft('2026-2027-HK2')).toEqual({ kind: 'HK2', startYear: '2026', customCode: '' });
  expect(schoolTermDraft('2026-2027-HE')).toEqual({ kind: 'HE', startYear: '2026', customCode: '' });
});

test('schoolTermDraft distinguishes empty codes from non-canonical or non-consecutive custom codes', () => {
  const currentYear = String(new Date().getFullYear());
  expect(schoolTermDraft()).toEqual({ kind: '', startYear: currentYear, customCode: '' });
  expect(schoolTermDraft('')).toEqual({ kind: '', startYear: currentYear, customCode: '' });
  expect(schoolTermDraft('2026-2028-HK1')).toEqual({ kind: 'CUSTOM', startYear: currentYear, customCode: '2026-2028-HK1' });
  expect(schoolTermDraft('SUMMER-2026')).toEqual({ kind: 'CUSTOM', startYear: currentYear, customCode: 'SUMMER-2026' });
});

test('schoolTermCode generates canonical codes, normalizes custom drafts, and rejects invalid start years', () => {
  expect(schoolTermCode({ kind: 'HK2', startYear: '2026', customCode: 'IGNORED' })).toBe('2026-2027-HK2');
  expect(schoolTermCode({ kind: 'HK1', startYear: '9998', customCode: '' })).toBe('9998-9999-HK1');
  expect(schoolTermCode({ kind: 'HK1', startYear: '9999', customCode: '' })).toBe('');
  expect(schoolTermCode({ kind: 'HK1', startYear: '0999', customCode: '' })).toBe('');
  expect(schoolTermCode({ kind: 'HK1', startYear: '26', customCode: '' })).toBe('');
  expect(schoolTermCode({ kind: '', startYear: '2026', customCode: 'ABC' })).toBe('');
  expect(schoolTermCode({ kind: 'CUSTOM', startYear: '2026', customCode: '  đợt hè 2026  ' })).toBe('DOT-HE-2026');
});
