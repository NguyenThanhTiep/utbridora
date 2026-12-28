import { expect, test } from '@playwright/test';
import { api, ApiError } from '../../src/api';
import type { Grant, Me } from '../../src/api';
import { projectNotifications } from '../../src/modules/cooperation/notifications/notificationService';
import type { Demand } from '../../src/modules/cooperation/types';
import type { CooperationRecord } from '../../src/modules/cooperation/workflow/types';
import { entryScreens } from '../../src/navigation/entryPoints';
import { view } from '../../src/routing/routes';
import { clearOperationFeedback, mutationFailed, mutationFeedback, operationFeedbackStore } from '../../src/ui/operationFeedback';
import { permissionHelpArea } from '../../src/ui/permissionHelp';

test('api errorOf preserves dedicated PASSWORD_EMAIL_RATE_LIMIT message on HTTP 429', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ errorCode: 'PASSWORD_EMAIL_RATE_LIMIT' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await expect(api('/auth/password/email-verification')).rejects.toMatchObject({
      status: 429,
      errorCode: 'PASSWORD_EMAIL_RATE_LIMIT',
      message: 'Vừa gửi email xác nhận. Hãy chờ một phút trước khi gửi lại.',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('api errorOf honors Contract C.0 code=ACCESS_DENIED on HTTP 403 and ignores blank Retry-After', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ code: 'ACCESS_DENIED', traceId: 'req-403-c0' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await expect(api('/demands')).rejects.toMatchObject({
      status: 403,
      errorCode: 'ACCESS_DENIED',
      message: 'Bạn không có quyền thực hiện thao tác này trong tổ chức đang chọn.',
    });

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ errorCode: 'RATE_LIMITED' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '   ' },
      })) as typeof fetch;

    try {
      await api('/demands');
      throw new Error('Expected ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).retryAfterSeconds).toBeNull();
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('mutationFailed treats undefined, null, or non-numeric error.status as uncertain info outcome', () => {
  clearOperationFeedback();
  const op = mutationFeedback('/demands', { method: 'POST' })!;

  for (const err of [{ status: undefined }, { status: null }, { status: 'ECONNRESET' }]) {
    mutationFailed(op, err);
    const snap = operationFeedbackStore.getSnapshot()[0];
    expect(snap.tone).toBe('info');
    expect(snap.title).toBe('Chưa xác nhận được kết quả');
  }
});

test('permissionHelpArea routes real organization, mandate, and partner paths to organization help area', () => {
  expect(permissionHelpArea('/organization-applications/123/submit')).toBe('organization');
  expect(permissionHelpArea('/organization-mandates')).toBe('organization');
  expect(permissionHelpArea('/organization-member-invitations/123/accept')).toBe('organization');
  expect(permissionHelpArea('/partners/connections')).toBe('organization');
  expect(permissionHelpArea('/partner-media/workspace/org-1/logo')).toBe('organization');
  expect(permissionHelpArea('/network-notifications')).toBe('organization');
});

test('projectNotifications isolates school inbox when CooperationRecord omits schoolOrgId and resolves via demand', () => {
  const otherSchoolDemand = {
    demandId: 'd-school-B',
    data: {
      schoolOrgId: 'school-B',
      termId: 'term-1',
      title: 'Thực tập trường B',
    },
  } as unknown as Demand;

  const otherSchoolCoop = {
    cooperationId: 'c-school-B',
    demandId: 'd-school-B',
    state: 'SUBMITTED',
    version: 1,
    submissionNo: 1,
    termId: 'term-1',
    submittedAt: '2026-10-01T00:00:00Z',
  } as CooperationRecord;

  const notifications = projectNotifications(
    { org: 'school-A', side: 'school', viewerId: 'u-school-A', schoolOrgId: '', termId: '' },
    [],
    [otherSchoolCoop],
    [otherSchoolDemand],
    [],
  );

  expect(notifications).toEqual([]);
});

test('entryScreens denies delegations screen to unscoped SCHOOL_STAFF grant with null organizationId', () => {
  const me = { userId: 'staff-1', email: 'staff@school.edu.vn', status: 'ACTIVE' } as unknown as Me;
  const unscopedGrant: Grant[] = [
    { role: 'SCHOOL_STAFF', organizationId: null, permissions: ['school:delegation:manage'] },
  ];

  const screens = entryScreens(me, unscopedGrant, view('account'));
  expect(screens.some(item => item.id === 'delegations')).toBe(false);
});
