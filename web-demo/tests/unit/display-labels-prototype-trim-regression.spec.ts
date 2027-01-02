import { expect, test } from '@playwright/test';
import { caseStateLabel, formatUserLabel, roleKindLabel } from '../../src/modules/internship/displayLabels';

test('UCCT-442 displayLabels guards prototype keys and trims currentUserId before matching', () => {
  expect(roleKindLabel('constructor')).toBe('constructor');
  expect(roleKindLabel('toString')).toBe('toString');
  expect(roleKindLabel('__proto__')).toBe('__proto__');

  expect(caseStateLabel('constructor')).toBe('constructor');
  expect(caseStateLabel('toString')).toBe('toString');
  expect(caseStateLabel('valueOf')).toBe('valueOf');

  expect(formatUserLabel('user-42', ' user-42 ')).toBe('Bạn');
  expect(formatUserLabel(' user-42 ', 'user-42')).toBe('Bạn');
  expect(formatUserLabel('user-42', '   ')).not.toBe('Bạn');
});
