import { test, expect } from '@playwright/test';
import { directoryQuery } from '../../src/modules/partners/directory-filters';
import {
  declaredPartnerImageMime,
  fitPartnerImageBounds,
} from '../../src/modules/files/normalizePartnerMedia';
import {
  formatCriterionDisplay,
  resolveMajorLabel,
  resolveSkillLabel,
} from '../../src/modules/cooperation/referenceLabels';
import {
  admissionLabel,
  meetingStateLabel,
} from '../../src/modules/collaboration/meeting-labels';
import {
  caseStateLabel,
  formatUserLabel,
  roleKindLabel,
} from '../../src/modules/internship/displayLabels';

test.describe('Directory Filters, Partner Media, and Label Lookup Real Bugs (FE-BUG-06)', () => {
  test('BUG01: directoryQuery should clamp negative/NaN page to 0 and omit whitespace-only string filters', () => {
    const qNeg = directoryQuery({ name: '   ', locationCode: '\t ' }, -3);
    expect(qNeg.get('page')).toBe('0');
    expect(qNeg.has('name')).toBe(false);
    expect(qNeg.has('locationCode')).toBe(false);

    const qNan = directoryQuery({ name: '  FPT  ' }, Number.NaN);
    expect(qNan.get('page')).toBe('0');
    expect(qNan.get('name')).toBe('FPT');
  });

  test('BUG02: directoryQuery should deduplicate repeated organizationTypes so single unique type uses organizationType', () => {
    const q = directoryQuery({ organizationTypes: ['ENTERPRISE', 'ENTERPRISE'] }, 0);
    expect(q.get('organizationType')).toBe('ENTERPRISE');
    expect(q.has('organizationTypes')).toBe(false);
  });

  test('deduplicates mixed organization types in first-selection order', () => {
    const q = directoryQuery({
      organizationTypes: ['UNIVERSITY', 'ENTERPRISE', 'UNIVERSITY', 'ENTERPRISE'],
    }, 0);
    expect(q.has('organizationType')).toBe(false);
    expect(q.getAll('organizationTypes')).toEqual([JSON.stringify(['UNIVERSITY', 'ENTERPRISE'])]);
  });

  test('BUG03: declaredPartnerImageMime should normalize MIME case and fitPartnerImageBounds should reject NaN dimensions', () => {
    expect(declaredPartnerImageMime({ type: 'IMAGE/PNG', name: 'logo.bin' })).toBe('image/png');
    expect(declaredPartnerImageMime({ type: 'Image/Jpeg', name: 'cover.bin' })).toBe('image/jpeg');

    const bounds = fitPartnerImageBounds(Number.NaN, 800);
    expect(Number.isFinite(bounds.width)).toBe(true);
    expect(Number.isFinite(bounds.height)).toBe(true);
    expect(bounds.width).toBeGreaterThanOrEqual(1);
  });

  test('BUG04: referenceLabels and meeting-labels must not leak Object.prototype properties for prototype keys', () => {
    expect(resolveSkillLabel({}, 'constructor')).toBe('constructor');
    expect(resolveMajorLabel({}, 'toString')).toBe('toString');
    expect(formatCriterionDisplay('SKILL:constructor', {})).toBe('constructor');
    expect(meetingStateLabel('constructor')).toBe('Đang cập nhật');
    expect(admissionLabel('toString')).toBe('Đang cập nhật');
  });

  test('BUG05: displayLabels must guard prototype keys and formatUserLabel must trim currentUserId before matching', () => {
    expect(roleKindLabel('constructor')).toBe('constructor');
    expect(caseStateLabel('toString')).toBe('toString');
    expect(formatUserLabel('user-42', ' user-42 ')).toBe('Bạn');
  });
});
