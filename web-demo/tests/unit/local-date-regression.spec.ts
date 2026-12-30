import { expect, test } from '@playwright/test';
import { localDate } from '../../src/modules/partners/network-api';

test('localDate handles empty or invalid timestamps without throwing RangeError', () => {
  expect(() => localDate('')).not.toThrow();
  expect(localDate('')).toBe('');
  expect(() => localDate('not-a-valid-timestamp')).not.toThrow();
  expect(localDate('not-a-valid-timestamp')).toBe('');
});

test('localDate formats valid ISO-8601 timestamps in vi-VN timezone', () => {
  const formatted = localDate('2026-05-01T08:30:00Z');
  expect(formatted.length).toBeGreaterThan(0);
  expect(formatted).not.toContain('Invalid');
});
