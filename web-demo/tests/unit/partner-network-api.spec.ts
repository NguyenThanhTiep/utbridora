import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import {
  blankDraft,
  fullSelection,
  lost,
  partnerError,
  workspaceHeaders,
} from '../../src/modules/partners/api';

test('workspaceHeaders includes X-Organization-Id only for non-empty workspace IDs', () => {
  expect(workspaceHeaders('org-42')).toEqual({ 'X-Organization-Id': 'org-42' });
  expect(workspaceHeaders(undefined)).toEqual({});
  expect(workspaceHeaders('')).toEqual({});
});

test('blankDraft and fullSelection return clean isolated defaults on every call', () => {
  const d1 = blankDraft();
  expect(d1).toEqual({
    summary: '',
    description: '',
    conditions: '',
    locationCodes: [],
    sectorRefs: [],
    periods: [],
    workItems: [],
    mentorSupport: null,
    expectedPlaces: null,
    website: null,
    contacts: [],
    acceptingConnections: false,
    logoFileId: null,
    coverFileId: null,
  });
  d1.locationCodes.push('VN-SG');
  d1.sectorRefs.push({ namespace: 'VSIC', code: '6201' });
  d1.acceptingConnections = true;
  expect(blankDraft().locationCodes).toEqual([]);
  expect(blankDraft().sectorRefs).toEqual([]);
  expect(blankDraft().acceptingConnections).toBe(false);

  const s1 = fullSelection();
  expect(s1).toEqual({ audience: 'VERIFIED_PARTNER', groups: ['CORE'], metricKeys: [] });
  s1.groups.push('WEBSITE');
  s1.metricKeys.push('m1');
  expect(fullSelection()).toEqual({ audience: 'VERIFIED_PARTNER', groups: ['CORE'], metricKeys: [] });
});

test('lost flags 401, non-CSRF 403, and 404 ApiErrors while excluding CSRF_INVALID and other statuses', () => {
  expect(lost(new ApiError(401, 'unauth', null, null))).toBe(true);
  expect(lost(new ApiError(403, 'denied', null, null))).toBe(true);
  expect(lost(new ApiError(403, 'denied', null, 'ACCESS_DENIED'))).toBe(true);
  expect(lost(new ApiError(404, 'missing', null, 'RESOURCE_NOT_FOUND'))).toBe(true);

  expect(lost(new ApiError(403, 'csrf', null, 'CSRF_INVALID'))).toBe(false);
  expect(lost(new ApiError(400, 'bad', null, null))).toBe(false);
  expect(lost(new ApiError(409, 'conflict', null, 'VERSION_CONFLICT'))).toBe(false);
  expect(lost(new ApiError(422, 'invalid', null, null))).toBe(false);
  expect(lost(new ApiError(500, 'err', null, null))).toBe(false);
  expect(lost(new Error('403'))).toBe(false);
  expect(lost({ status: 403 })).toBe(false);
  expect(lost(null)).toBe(false);
});

test('partnerError translates all seven mapped partner error codes', () => {
  const mapped: [string, string][] = [
    ['EMAIL_PROOF_REQUIRED', 'Hãy xác thực email hiện hành để khám phá đối tác.'],
    ['PREVIEW_STALE', 'Nội dung, quyền hoặc nguồn đã thay đổi. Hãy tải lại và xem trước lần nữa.'],
    ['PREVIEW_EXPIRED', 'Bản xem trước đã hết hạn 15 phút. Hãy xem trước lại.'],
    ['FILE_NOT_CLEAN', 'Ảnh hoặc tệp chưa đủ điều kiện an toàn.'],
    ['PROFILE_INCOMPLETE', 'Hãy hoàn thiện giới thiệu và chờ ảnh được xác nhận an toàn.'],
    ['DEPENDENCY_UNAVAILABLE', 'Chức năng hoặc nguồn dữ liệu tạm thời chưa sẵn sàng. Vui lòng thử lại.'],
    ['VERSION_CONFLICT', 'Phiên bản đã thay đổi. Hãy tải lại trước khi thực hiện tiếp.'],
  ];
  for (const [code, expected] of mapped) {
    expect(partnerError(new ApiError(409, 'RAW_MSG', null, code))).toBe(expected);
  }
});

test('partnerError falls back to ApiError.message for unmapped codes and generic copy for non-ApiError', () => {
  expect(partnerError(new ApiError(400, 'Custom API message', null, 'OTHER'))).toBe('Custom API message');
  expect(partnerError(new ApiError(400, 'Null code message', null, null))).toBe('Null code message');
  const generic = 'Chưa nhận được kết quả từ máy chủ. Có thể thử lại cùng thao tác.';
  expect(partnerError(new Error('network'))).toBe(generic);
  expect(partnerError(null)).toBe(generic);
  expect(partnerError({ errorCode: 'PREVIEW_STALE' })).toBe(generic);
});
