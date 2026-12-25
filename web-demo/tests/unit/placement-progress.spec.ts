import { expect, test } from '@playwright/test';
import { progressLabels, validProgress } from '../../src/modules/cooperation/proposals/placementProgress';

function makeRow(school: boolean, overrides: Record<string, unknown> = {}) {
  const baseCounters = { target: 5, placed: 2, pending: 1, remaining: 2 };
  const schoolCounters = {
    reservations: 1,
    declined: 0,
    enterpriseAccepted: 1,
    pendingCreation: 0,
    pendingApproval: 1,
    openForNomination: 2
  };
  return {
    demandId: 'dem-1',
    title: 'Backend Java Intern',
    schoolOrgId: 'school-1',
    schoolName: 'UT School',
    enterpriseOrgId: 'ent-1',
    enterpriseName: 'Bridora Corp',
    termId: 'term-1',
    termCode: 'HK1-2026',
    cooperationId: 'coop-1',
    cooperationState: 'APPROVED',
    status: 'SHORT',
    counters: school ? { ...baseCounters, ...schoolCounters } : { ...baseCounters },
    ...overrides
  };
}

function makePage(school: boolean, rowOverrides: Record<string, unknown> = {}, pageOverrides: Record<string, unknown> = {}) {
  const row = makeRow(school, rowOverrides);
  return {
    content: [row],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    totals: { ...(row.counters as Record<string, unknown>) },
    schools: [{ id: 'school-1', name: 'UT School' }],
    terms: [{ id: 'term-1', name: 'HK1-2026' }],
    ...pageOverrides
  };
}

test('validProgress accepts valid school and enterprise payloads', () => {
  expect(Object.keys(progressLabels)).toContain('FULL');
  expect(validProgress(makePage(true), 'school-1', true)).toBe(true);
  expect(validProgress(makePage(false), 'ent-1', false)).toBe(true);
});

test('validProgress blocks school-only counter leaks in enterprise payloads', () => {
  const leakedTotal = makePage(false, {}, {
    totals: { target: 5, placed: 2, pending: 1, remaining: 2, reservations: 0 }
  });
  expect(validProgress(leakedTotal, 'ent-1', false)).toBe(false);

  const leakedRow = makePage(false, {
    counters: { target: 5, placed: 2, pending: 1, remaining: 2, openForNomination: 0 }
  });
  expect(validProgress(leakedRow, 'ent-1', false)).toBe(false);
});

test('validProgress enforces missing school counters and strict multi-tenant org isolation', () => {
  const missingSchoolKey = makePage(true, {
    counters: { target: 5, placed: 2, pending: 1, remaining: 2, reservations: 1 }
  });
  expect(validProgress(missingSchoolKey, 'school-1', true)).toBe(false);

  expect(validProgress(makePage(true, { schoolOrgId: 'other-school' }), 'school-1', true)).toBe(false);
  expect(validProgress(makePage(false, { enterpriseOrgId: 'other-ent' }), 'ent-1', false)).toBe(false);
});

test('validProgress blocks prototype-pollution statuses and invalid numeric counters', () => {
  for (const badStatus of ['toString', 'constructor', '__proto__', 'UNKNOWN_STATE']) {
    expect(validProgress(makePage(false, { status: badStatus }), 'ent-1', false)).toBe(false);
  }
  expect(validProgress(makePage(false, { counters: { target: -1, placed: 0, pending: 0, remaining: 0 } }), 'ent-1', false)).toBe(false);
  expect(validProgress(makePage(false, { counters: { target: 1.5, placed: 0, pending: 0, remaining: 0 } }), 'ent-1', false)).toBe(false);
  expect(validProgress(makePage(false, { counters: { target: Number.NaN, placed: 0, pending: 0, remaining: 0 } }), 'ent-1', false)).toBe(false);
  expect(validProgress(makePage(false, {}, { totalPages: -1 }), 'ent-1', false)).toBe(false);
  expect(validProgress(null, 'ent-1', false)).toBe(false);
});
