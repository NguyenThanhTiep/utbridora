import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import { workflowError } from '../../src/modules/cooperation/proposals/api';

for (const code of Object.getOwnPropertyNames(Object.prototype)) {
  test('proposal error ignores inherited Object.prototype key ' + code, () => {
    expect(workflowError(new ApiError(400, 'Backend fallback.', 'request-safe', code)))
      .toBe('Backend fallback. Mã hỗ trợ: request-safe.');
  });
}
test('proposal error ignores inherited custom text while preserving known codes', () => {
  const key = 'unexpectedPrototypeError';
  Object.defineProperty(Object.prototype, key, { configurable: true, value: 'Inherited text' });
  try {
    expect(workflowError(new ApiError(400, 'Actual backend message', null, key))).toBe('Actual backend message');
    const known = workflowError(new ApiError(409, 'ignored', 'known-request', 'VERSION_CONFLICT'));
    expect(known).toContain('Dữ liệu vừa thay đổi.');
    expect(known).toContain('Mã hỗ trợ: known-request.');
    expect(known).not.toContain('ignored');
  } finally {
    Reflect.deleteProperty(Object.prototype, key);
  }
});
