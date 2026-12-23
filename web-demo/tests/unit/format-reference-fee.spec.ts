import { expect, test } from '@playwright/test';
import { formatReferenceFee } from '../../src/modules/freelance/format-reference-fee';

test('preserves exact decimal reference fee beyond JS safe integer precision (UCCT-37)', () => {
  expect(formatReferenceFee('9999999999999999.99')).toBe('9.999.999.999.999.999,99');
  expect(formatReferenceFee('9999999999999999.00')).toBe('9.999.999.999.999.999');
  expect(formatReferenceFee('9999999999999999.50')).toBe('9.999.999.999.999.999,5');
});

test('formats standard and zero reference fees cleanly', () => {
  expect(formatReferenceFee('0')).toBe('0');
  expect(formatReferenceFee('0.00')).toBe('0');
  expect(formatReferenceFee('1250000')).toBe('1.250.000');
  expect(formatReferenceFee('1250000.75')).toBe('1.250.000,75');
});
