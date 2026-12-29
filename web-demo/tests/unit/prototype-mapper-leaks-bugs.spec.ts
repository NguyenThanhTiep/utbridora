import { test, expect } from '@playwright/test';
import { ApiError } from '../../src/api';
import { permissionAreaForKind } from '../../src/modules/permissions/types';
import { partnerError } from '../../src/modules/partners/api';
import { preferenceError } from '../../src/modules/student/preferences';
import { failureMessage } from '../../src/modules/cooperation/demand/errors';
import { workflowError } from '../../src/modules/cooperation/proposals/api';

test.describe('FE-BUG-07: Object.prototype Key-Lookup Leaks in Error and Permission Mappers', () => {
  test('permissionAreaForKind falls back to "general" for Object.prototype keys like "toString" and "constructor"', () => {
    expect(permissionAreaForKind('toString')).toBe('general');
    expect(permissionAreaForKind('constructor')).toBe('general');
    expect(permissionAreaForKind('valueOf')).toBe('general');
  });

  test('partnerError falls back to error.message instead of returning Object.prototype function for prototype errorCode', () => {
    const err = new ApiError(400, 'Fallback partner message', null, 'constructor');
    const result = partnerError(err);
    expect(typeof result).toBe('string');
    expect(result).toBe('Fallback partner message');
  });

  test('preferenceError falls back to error.message instead of returning Object.prototype.toString function', () => {
    const err = new ApiError(400, 'Bad preference request.', 'req-pref-1', 'toString');
    const result = preferenceError(err);
    expect(typeof result).toBe('string');
    expect(result).toBe('Bad preference request. Mã yêu cầu: req-pref-1.');
  });

  test('demand failureMessage does not emit "[native code]" when errorCode is an Object.prototype property', () => {
    const err = new ApiError(400, 'Custom demand error', null, 'toString');
    const result = failureMessage(err);
    expect(result).not.toContain('[native code]');
    expect(result).toBe('Custom demand error');
  });

  test('proposal workflowError does not emit "[native code]" when errorCode is an Object.prototype property', () => {
    const err = new ApiError(400, 'Proposal request failed', null, 'toString');
    const result = workflowError(err);
    expect(result).not.toContain('[native code]');
    expect(result).toBe('Proposal request failed');
  });
});
