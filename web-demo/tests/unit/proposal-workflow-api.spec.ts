import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import { scopedRead, workflowError } from '../../src/modules/cooperation/proposals/api';

test('workflowError returns network fallback without support code for non-ApiError values', () => {
  const expected = 'Chưa nhận được phản hồi từ máy chủ. Kiểm tra kết nối rồi thử lại.';
  expect(workflowError(new Error('timeout'))).toBe(expected);
  expect(workflowError(null)).toBe(expected);
  expect(workflowError(undefined)).toBe(expected);
  expect(workflowError('boom')).toBe(expected);
  expect(workflowError({ status: 409, errorCode: 'VERSION_CONFLICT' })).toBe(expected);
});

test('workflowError maps known workflow error codes to exact Vietnamese copy', () => {
  const pairs: [string, string][] = [
    ['SCREENING_PASS_REQUIRED', 'tất cả các vòng tuyển chọn bắt buộc'],
    ['SCREENING_PREVIOUS_ROUND_REQUIRED', 'các vòng tuyển chọn trước'],
    ['VERIFICATION_ALREADY_OPEN', 'hồ sơ đang xử lý hoặc đã được xác minh'],
    ['VERSION_CONFLICT', 'Dữ liệu vừa thay đổi'],
    ['STATE_CONFLICT', 'không còn ở trạng thái cho phép'],
    ['PROPOSAL_STATE_CONFLICT', 'cấp hoặc cập nhật chia sẻ'],
    ['CONSENT_INVALID', 'Quyền chia sẻ của sinh viên đã thay đổi'],
    ['CONSENT_EXPIRY_INVALID', 'không vượt quá thời hạn sinh viên đã đồng ý'],
    ['CONSENT_FIELDS_NOT_ALLOWED', 'không còn thuộc phạm vi được phép chia sẻ'],
    ['MATCH_RUN_STALE', 'tìm lại sinh viên phù hợp'],
    ['CRITERIA_STALE', 'Tiêu chí tuyển vừa thay đổi'],
    ['CAPACITY_EXCEEDED', 'Không còn đủ chỉ tiêu'],
    ['PROPOSAL_ALREADY_EXISTS', 'đã có trong đề xuất'],
    ['PROPOSAL_BATCH_EXISTS', 'được tạo ở phiên khác'],
    ['CANDIDATE_NOT_MATCH', 'chưa đạt đủ tiêu chí bắt buộc'],
    ['SCHOOL_APPROVAL_REQUIRED', 'chưa được trường xác nhận đủ điều kiện'],
    ['PROFILE_STALE', 'Hồ sơ sinh viên vừa thay đổi'],
    ['ELIGIBILITY_CHANGED', 'Điều kiện sinh viên vừa thay đổi'],
    ['PLACEMENT_NOT_EFFECTIVE', 'Chưa đến thời điểm có hiệu lực'],
    ['PLACEMENT_GATE_FAILED', 'Hồ sơ tiếp nhận chưa đủ điều kiện'],
    ['ACTIVE_PLACEMENT_EXISTS', 'một đợt thực tập được phê duyệt hoặc đang hoạt động'],
    ['PLACEMENT_ALREADY_EXISTS', 'Hồ sơ tiếp nhận đã tồn tại'],
    ['INVITATION_NOT_ACCEPTED', 'chưa chấp nhận lời mời'],
    ['TERM_INVALID', 'Kỳ thực tập chưa ở trạng thái hoạt động'],
    ['PRIVACY_RELEASE_UNAVAILABLE', 'Thống kê bảo mật chưa được bật'],
    ['PRIVACY_RELEASE_LOCKED', 'chỉ công bố một lần trên cùng batch'],
    ['DEMAND_LOCKED', 'không thể dùng để đối chiếu'],
    ['FEATURE_DISABLED', 'chưa được bật trong môi trường này'],
    ['CATALOG_CHANGED', 'Danh mục học vụ hoặc kỹ năng vừa thay đổi'],
    ['REQUEST_IN_PROGRESS', 'Yêu cầu đang được xử lý'],
    ['SCHOOL_VERIFICATION_REQUIRED', 'chưa được nhà trường xác thực hợp lệ'],
    ['INVALID_DATE_RANGE', 'Khoảng thời gian thực tập không hợp lệ'],
    ['RESERVATION_EXPIRED', 'Thời gian giữ chỗ đã hết'],
    ['ACCESS_DENIED', 'không còn quyền truy cập'],
    ['RESOURCE_NOT_FOUND', 'không còn tồn tại hoặc không thuộc phạm vi'],
    ['INVALID_PERIOD', 'Thời điểm đóng phải sau thời điểm công bố'],
    ['SCHEMA_VALIDATION', 'Thông tin chưa hợp lệ'],
  ];
  for (const [code, fragment] of pairs) {
    const msg = workflowError(new ApiError(409, 'RAW_FALLBACK', null, code));
    expect(msg).toContain(fragment);
    expect(msg).not.toContain('RAW_FALLBACK');
    expect(msg).not.toContain('Mã hỗ trợ');
  }
});

test('workflowError falls back to ApiError.message when errorCode is unknown or null', () => {
  expect(workflowError(new ApiError(400, 'Raw msg', null, 'UNMAPPED_CODE'))).toBe('Raw msg');
  expect(workflowError(new ApiError(400, 'Null code msg', null, null))).toBe('Null code msg');
});

test('workflowError appends exact requestId suffix only when requestId is non-empty', () => {
  const mappedWithReq = workflowError(new ApiError(409, 'ignored', 'req-999', 'VERSION_CONFLICT'));
  expect(mappedWithReq).toBe('Dữ liệu vừa thay đổi. Hãy tải lại và kiểm tra trước khi quyết định. Mã hỗ trợ: req-999.');

  const fallbackWithReq = workflowError(new ApiError(400, 'Lỗi tùy chỉnh.', 'req-123', null));
  expect(fallbackWithReq).toBe('Lỗi tùy chỉnh. Mã hỗ trợ: req-123.');

  const emptyReq = workflowError(new ApiError(400, 'Lỗi tùy chỉnh.', '', null));
  expect(emptyReq).toBe('Lỗi tùy chỉnh.');
});

test('scopedRead sends X-Organization-Id, include credentials, no-store cache, and propagates AbortSignal', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let capturedUrl: RequestInfo | URL | undefined;
    let capturedInit: RequestInit | undefined;
    const controller = new AbortController();

    globalThis.fetch = (async (input, init) => {
      capturedUrl = input;
      capturedInit = init;
      return new Response(JSON.stringify({ items: [1, 2] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const payload = await scopedRead<{ items: number[] }>('org-1', '/school/proposals?page=0', controller.signal);
    expect(payload).toEqual({ items: [1, 2] });
    expect(capturedUrl).toBe('/api/v1/school/proposals?page=0');
    expect(capturedInit?.credentials).toBe('include');
    expect(capturedInit?.cache).toBe('no-store');
    expect(capturedInit?.signal).toBeDefined();
    expect(capturedInit?.signal?.aborted).toBe(false);
    expect(new Headers(capturedInit?.headers).get('X-Organization-Id')).toBe('org-1');

    const aborted = new AbortController();
    aborted.abort();
    let abortedSignal: AbortSignal | null | undefined;
    globalThis.fetch = (async (_input, init) => {
      abortedSignal = init?.signal;
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    await expect(scopedRead('org-1', '/school/proposals', aborted.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(abortedSignal?.aborted).toBe(true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
