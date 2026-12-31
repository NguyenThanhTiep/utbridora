import { expect, test } from '@playwright/test';
import { fileProblem } from '../../src/modules/student/files';

test('UCCT-402 fileProblem rejects zero, negative, NaN, and non-finite file sizes', () => {
  expect(fileProblem({ type: 'application/pdf', size: 0 } as File)).toBe('Tệp đang rỗng.');
  expect(fileProblem({ type: 'application/pdf', size: -1 } as File)).not.toBe('');
  expect(fileProblem({ type: 'image/png', size: Number.NaN } as File)).not.toBe('');
  expect(fileProblem({ type: 'image/jpeg', size: Number.POSITIVE_INFINITY } as File)).not.toBe('');
  expect(fileProblem({ type: 'application/pdf', size: Number.NEGATIVE_INFINITY } as File)).not.toBe('');
  expect(fileProblem({ type: 'application/pdf', size: 1024 } as File)).toBe('');
  expect(fileProblem({ type: 'application/pdf', size: 10 * 1024 * 1024 + 1 } as File)).toBe('Tệp vượt quá 10 MiB.');
});
