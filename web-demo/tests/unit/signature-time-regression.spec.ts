import { expect, test } from '@playwright/test';
import { signatureTime } from '../../src/modules/cooperation/workflow/signatureApi';

test('signatureTime returns safe em-dash fallback for null, empty, and malformed timestamps', () => {
  expect(signatureTime(null)).toBe('—');
  expect(signatureTime('')).toBe('—');
  const malformed = signatureTime('not-a-valid-timestamp');
  expect(malformed).not.toContain('Invalid');
  expect(malformed).toBe('—');
});

test('signatureTime formats valid ISO-8601 timestamps without returning Invalid Date', () => {
  const valid = signatureTime('2026-05-01T08:30:00Z');
  expect(valid).not.toBe('—');
  expect(valid).not.toContain('Invalid');
});
