import { test, expect } from '@playwright/test';
import { cooperationInScope, demandInScope, scopeQuery } from '../../src/modules/cooperation/portal/scope';
import { pagesFor, portalPageTitle } from '../../src/modules/cooperation/portal/navigation';
import type { Demand } from '../../src/modules/cooperation/types';
import type { CooperationRecord } from '../../src/modules/cooperation/workflow/types';

test.describe('cooperation portal scope and navigation helpers', () => {
  test('scopeQuery serializes only defined schoolOrgId and termId parameters', () => {
    expect(scopeQuery({}).toString()).toBe('');
    expect(scopeQuery({ schoolOrgId: 'sch-1' }).toString()).toBe('schoolOrgId=sch-1');
    expect(scopeQuery({ termId: 'term-2' }).toString()).toBe('termId=term-2');
    expect(scopeQuery({ schoolOrgId: 'sch-1', termId: 'term-2' }).toString()).toBe('schoolOrgId=sch-1&termId=term-2');
    expect(scopeQuery({ schoolOrgId: '', termId: '' }).toString()).toBe('');
  });

  test('demandInScope enforces optional schoolOrgId and termId filters strictly', () => {
    const row = { data: { schoolOrgId: 'sch-1', termId: 'term-1' } } as unknown as Demand;
    expect(demandInScope(row, {})).toBe(true);
    expect(demandInScope(row, { schoolOrgId: 'sch-1' })).toBe(true);
    expect(demandInScope(row, { termId: 'term-1' })).toBe(true);
    expect(demandInScope(row, { schoolOrgId: 'sch-1', termId: 'term-1' })).toBe(true);
    expect(demandInScope(row, { schoolOrgId: 'sch-2', termId: 'term-1' })).toBe(false);
    expect(demandInScope(row, { schoolOrgId: 'sch-1', termId: 'term-2' })).toBe(false);
  });

  test('cooperationInScope enforces optional schoolOrgId and termId filters strictly', () => {
    const record = { schoolOrgId: 'sch-9', termId: 'term-9' } as unknown as CooperationRecord;
    expect(cooperationInScope(record, {})).toBe(true);
    expect(cooperationInScope(record, { schoolOrgId: 'sch-9', termId: 'term-9' })).toBe(true);
    expect(cooperationInScope(record, { schoolOrgId: 'sch-other' })).toBe(false);
    expect(cooperationInScope(record, { termId: 'term-other' })).toBe(false);
  });

  test('pagesFor school excludes enterpriseOnly pages and applies school-specific titles', () => {
    const schoolPages = pagesFor('school');
    const ids = schoolPages.map((p) => p.id);
    expect(ids).toContain('students');
    expect(ids).toContain('matching');
    expect(ids).toContain('reports');
    expect(ids).not.toContain('demands');
    expect(ids).not.toContain('statistics');

    expect(schoolPages.find((p) => p.id === 'verifications')?.title).toBe('Xác minh doanh nghiệp');
    expect(schoolPages.find((p) => p.id === 'cooperations')?.title).toBe('Duyệt hợp tác');
    expect(schoolPages.find((p) => p.id === 'proposals')?.title).toBe('Đề xuất sinh viên');
  });

  test('pagesFor enterprise excludes schoolOnly pages and preserves enterprise titles', () => {
    const entPages = pagesFor('enterprise');
    const ids = entPages.map((p) => p.id);
    expect(ids).toContain('demands');
    expect(ids).toContain('statistics');
    expect(ids).not.toContain('students');
    expect(ids).not.toContain('matching');
    expect(ids).not.toContain('reports');

    expect(entPages.find((p) => p.id === 'verifications')?.title).toBe('Xác minh theo trường');
    expect(entPages.find((p) => p.id === 'cooperations')?.title).toBe('Hợp tác');
    expect(entPages.find((p) => p.id === 'proposals')?.title).toBe('Ứng viên đề xuất');
  });

  test('portalPageTitle resolves side-aware titles and falls back to overview for excluded pages', () => {
    expect(portalPageTitle('school', 'cooperations')).toBe('Duyệt hợp tác');
    expect(portalPageTitle('enterprise', 'cooperations')).toBe('Hợp tác');
    expect(portalPageTitle('school', 'demands')).toBe('Tổng quan');
    expect(portalPageTitle('enterprise', 'students')).toBe('Tổng quan');
  });
});
