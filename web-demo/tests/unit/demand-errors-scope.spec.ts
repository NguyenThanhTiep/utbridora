import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import { failureMessage } from '../../src/modules/cooperation/demand/errors';
import { cooperationInScope, demandInScope, scopeQuery } from '../../src/modules/cooperation/portal/scope';
import type { Demand } from '../../src/modules/cooperation/types';
import type { CooperationRecord } from '../../src/modules/cooperation/workflow/types';

test('failureMessage maps known domain error codes and appends request support ID', () => {
  expect(failureMessage(new ApiError(409, 'locked', 'req-101', 'DEMAND_LOCKED')))
    .toBe('Nhu cầu đã khóa và không còn được sửa bản nháp. Tải lại danh sách để xem trạng thái mới. Mã hỗ trợ: req-101.');
  expect(failureMessage(new ApiError(409, 'conflict', null, 'VERSION_CONFLICT')))
    .toBe('Nhu cầu đã thay đổi. Tải lại danh sách rồi mở lại bản nháp trước khi sửa.');
  expect(failureMessage(new ApiError(422, 'verif', 'req-202', 'SCHOOL_VERIFICATION_REQUIRED')))
    .toContain('Trường tiếp nhận chưa duyệt xác minh doanh nghiệp.');
  expect(failureMessage(new ApiError(503, 'dep', null, 'DEPENDENCY_UNAVAILABLE')))
    .toContain('Chưa thể xác minh danh mục hoặc kỳ thực tập.');
});

test('failureMessage falls back cleanly by HTTP status and non-ApiError values', () => {
  expect(failureMessage(new ApiError(503, 'raw 503', null, null)))
    .toContain('Chức năng hoặc dịch vụ danh mục chưa sẵn sàng.');
  expect(failureMessage(new ApiError(422, 'raw 422', 'req-422', 'UNKNOWN_CODE')))
    .toBe('Thông tin hoặc tiêu chí chưa hợp lệ. Kiểm tra mã danh mục, kỳ, ngày và các ngưỡng kỹ năng. Mã hỗ trợ: req-422.');
  expect(failureMessage(new ApiError(409, 'raw 409', null, null)))
    .toContain('Dữ liệu đã thay đổi hoặc nhu cầu đang khóa.');
  expect(failureMessage(new ApiError(400, 'Thông báo gốc', null, null))).toBe('Thông báo gốc');
  expect(failureMessage(new Error('Network down'))).toBe('Network down');
  expect(failureMessage('unexpected')).toBe('Không thể xử lý yêu cầu.');
});

test('scopeQuery serializes only populated schoolOrgId and termId parameters', () => {
  expect(scopeQuery({}).toString()).toBe('');
  expect(scopeQuery({ schoolOrgId: 'sch-1' }).toString()).toBe('schoolOrgId=sch-1');
  expect(scopeQuery({ termId: 'term-1' }).toString()).toBe('termId=term-1');
  expect(scopeQuery({ schoolOrgId: 'sch-1', termId: 'term-1' }).toString()).toBe('schoolOrgId=sch-1&termId=term-1');
});

test('demandInScope filters Demand records by schoolOrgId and termId independently and together', () => {
  const row = { data: { schoolOrgId: 'sch-1', termId: 'term-1' } } as Demand;
  expect(demandInScope(row, {})).toBe(true);
  expect(demandInScope(row, { schoolOrgId: 'sch-1' })).toBe(true);
  expect(demandInScope(row, { termId: 'term-1' })).toBe(true);
  expect(demandInScope(row, { schoolOrgId: 'sch-1', termId: 'term-1' })).toBe(true);
  expect(demandInScope(row, { schoolOrgId: 'sch-2', termId: 'term-1' })).toBe(false);
  expect(demandInScope(row, { schoolOrgId: 'sch-1', termId: 'term-2' })).toBe(false);
});

test('cooperationInScope filters CooperationRecord rows by organization and term scope', () => {
  const row = { schoolOrgId: 'sch-9', termId: 'term-9' } as CooperationRecord;
  expect(cooperationInScope(row, {})).toBe(true);
  expect(cooperationInScope(row, { schoolOrgId: 'sch-9', termId: 'term-9' })).toBe(true);
  expect(cooperationInScope(row, { schoolOrgId: 'sch-8' })).toBe(false);
  expect(cooperationInScope(row, { termId: 'term-8' })).toBe(false);
});
