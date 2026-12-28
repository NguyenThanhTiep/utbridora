import { expect, test } from '@playwright/test';
import {
  clearOperationFeedback,
  dismissOperationFeedback,
  mutationFailed,
  mutationFeedback,
  mutationSucceeded,
  operationFeedbackStore,
} from '../../src/ui/operationFeedback';

test.beforeEach(() => {
  clearOperationFeedback();
});

test('mutationFeedback skips read methods and inline-handled auth/chat/meeting/preview routes', () => {
  expect(mutationFeedback('/demands', { method: 'GET' })).toBeNull();
  expect(mutationFeedback('/demands', { method: 'HEAD' })).toBeNull();
  expect(mutationFeedback('/demands', { method: 'OPTIONS' })).toBeNull();
  expect(mutationFeedback('/auth/login', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/auth/logout', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/auth/activity', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/collaboration/conversations/c1/messages', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/collaboration/conversations/c1/messages/m1/pin', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/collaboration/conversations/c1/read-cursor', { method: 'PUT' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/open', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/join', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/leave', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/end', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/admissions', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/admissions/a1/decision', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/participants/p1/remove', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/presentation-pin', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/meetings/m1/presentation-pin/p1', { method: 'DELETE' })).toBeNull();
  expect(mutationFeedback('/demands/123/preview?draft=1', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/demands/123/resolve', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/demands/123/validate', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/demands/123/export', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/demands/123/check', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/demands/123/handoff-check', { method: 'POST' })).toBeNull();
  expect(mutationFeedback('/demands/123/readiness', { method: 'POST' })).toBeNull();
});

test('mutationFeedback classifies titles, Vietnamese resource descriptions, and idempotency keys', () => {
  const created = mutationFeedback('/api/v1/demands?draft=true', {
    method: 'POST',
    headers: { 'Idempotency-Key': 'idem-001' },
  });
  expect(created).toEqual({
    key: 'POST:/api/v1/demands:idem-001',
    title: 'Tạo thành công',
    description: 'Nhu cầu thực tập',
  });

  const submitted = mutationFeedback('/cooperations/12/submit', { method: 'POST' });
  expect(submitted?.title).toBe('Gửi thành công');
  expect(submitted?.description).toBe('Đề nghị hợp tác');

  const revoked = mutationFeedback('/admin/memberships/55', { method: 'DELETE' });
  expect(revoked?.title).toBe('Thu hồi thành công');
  expect(revoked?.description).toBe('Vai trò và quyền truy cập');

  const pwd = mutationFeedback('/auth/password/change', { method: 'POST' });
  expect(pwd?.title).toBe('Đã cập nhật mật khẩu');
  expect(pwd?.description).toBe('Bảo mật tài khoản');
});

test('mutationSucceeded distinguishes HTTP 200 success from HTTP 202 async acceptance', () => {
  const op = mutationFeedback('/placements', { method: 'POST' })!;
  mutationSucceeded(op, 200);
  expect(operationFeedbackStore.getSnapshot()).toHaveLength(1);
  expect(operationFeedbackStore.getSnapshot()[0].tone).toBe('success');
  expect(operationFeedbackStore.getSnapshot()[0].title).toBe('Tạo thành công');

  mutationSucceeded(op, 202);
  expect(operationFeedbackStore.getSnapshot()[0].tone).toBe('info');
  expect(operationFeedbackStore.getSnapshot()[0].title).toBe('Đã tiếp nhận yêu cầu');
});

test('mutationFailed maps uncertain 5xx/in-progress, existing verification, and 403 permission help action', () => {
  const op = mutationFeedback('/school/verifications/submit', { method: 'POST' })!;
  mutationFailed(op, { status: 503 });
  expect(operationFeedbackStore.getSnapshot()[0].tone).toBe('info');
  expect(operationFeedbackStore.getSnapshot()[0].title).toBe('Chưa xác nhận được kết quả');

  mutationFailed(op, { status: 409, errorCode: 'REQUEST_IN_PROGRESS' });
  const inProgressSnap = operationFeedbackStore.getSnapshot()[0];
  expect(inProgressSnap.tone).toBe('info');
  expect(inProgressSnap.title).toBe('Chưa xác nhận được kết quả');
  expect(inProgressSnap.description).toContain('Giữ nội dung đang nhập');
  expect(inProgressSnap.action).toBeUndefined();

  mutationFailed(op, { status: 409, errorCode: 'VERIFICATION_ALREADY_OPEN' });
  expect(operationFeedbackStore.getSnapshot()[0].tone).toBe('error');
  expect(operationFeedbackStore.getSnapshot()[0].description).toContain('hồ sơ xác minh');

  mutationFailed(op, { status: 403, errorCode: 'ACCESS_DENIED' });
  const deniedSnap = operationFeedbackStore.getSnapshot()[0];
  expect(deniedSnap.tone).toBe('error');
  expect(deniedSnap.action?.href).toBe('/workspace/permissions?area=school');

  mutationFailed(op, { status: 403, errorCode: 'CSRF_INVALID' });
  expect(operationFeedbackStore.getSnapshot()[0].action).toBeUndefined();
});

test('operationFeedbackStore notifies subscribers on updates, dismiss, and clear', () => {
  let notifications = 0;
  const unsubscribe = operationFeedbackStore.subscribe(() => { notifications++; });
  const op = mutationFeedback('/terms/1/activate', { method: 'POST' })!;

  mutationSucceeded(op, 200);
  const firstId = operationFeedbackStore.getSnapshot()[0].id;
  expect(notifications).toBe(1);

  dismissOperationFeedback(firstId);
  expect(operationFeedbackStore.getSnapshot()).toHaveLength(0);
  expect(notifications).toBe(2);

  unsubscribe();
  mutationSucceeded(op, 200);
  expect(notifications).toBe(2);
});
