import { expect, test } from '@playwright/test';
import { directoryQuery } from '../../src/modules/partners/directory-filters';

for (const page of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
  test(`directoryQuery clamps non-finite page ${page} without losing a valid name`, () => {
    const query = directoryQuery({ name: '  A & B  ' }, page);
    expect(query.get('page')).toBe('0');
    expect(query.get('size')).toBe('25');
    expect(new URLSearchParams(query.toString()).get('name')).toBe('A & B');
  });
}

test('directoryQuery omits every blank scalar filter including Unicode whitespace', () => {
  const query = directoryQuery({
    name: '\u00a0\u2028', locationCode: '\t ', fromDate: '\u2003',
    toDate: '\n\r', acceptingConnections: '  ',
  }, 3);
  expect([...query.entries()]).toEqual([['page', '3'], ['size', '25']]);
});

test('directoryQuery trims populated scalar filters while preserving false and the requested page', () => {
  const query = directoryQuery({
    name: ' A & B ', locationCode: ' VN-SG ', fromDate: ' 2027-01-01 ',
    toDate: ' 2027-01-31 ', acceptingConnections: ' false ',
  }, 4);
  expect(Object.fromEntries(new URLSearchParams(query.toString()))).toEqual({
    page: '4', size: '25', name: 'A & B', locationCode: 'VN-SG',
    fromDate: '2027-01-01', toDate: '2027-01-31', acceptingConnections: 'false',
  });
});
