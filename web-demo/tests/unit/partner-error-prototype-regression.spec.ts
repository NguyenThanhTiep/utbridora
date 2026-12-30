import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import { partnerError } from '../../src/modules/partners/api';

test('partnerError falls back to error.message for Object.prototype error codes', () => {
  for (const code of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const err = new ApiError(400, 'Fallback partner message', null, code);
    const result = partnerError(err);
    expect(typeof result).toBe('string');
    expect(result).toBe('Fallback partner message');
  }
});

test('partnerError maps known partner error codes to localized messages', () => {
  const err = new ApiError(409, 'Raw conflict', null, 'VERSION_CONFLICT');
  expect(partnerError(err)).toContain('Phiên bản đã thay đổi');
});
