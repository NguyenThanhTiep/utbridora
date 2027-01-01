import { expect, test } from '@playwright/test';
import { screeningDecisionText } from '../../src/modules/cooperation/proposals/ScreeningDecisionStatus';

test.describe('UCCT-406: screeningDecisionText own-property lookup and fallback safety', () => {
  test('returns fallback string for Object.prototype keys, unknown statuses, and nullish summaries', () => {
    for (const status of ['toString', 'constructor', '__proto__', 'valueOf', 'UNKNOWN_STATUS']) {
      const text = screeningDecisionText({ status } as never);
      expect(typeof text).toBe('string');
      expect(text).toBe('Chưa kiểm tra được tuyển chọn');
    }
    expect(screeningDecisionText(null)).toBe('Chưa kiểm tra được tuyển chọn');
    expect(screeningDecisionText(undefined)).toBe('Chưa kiểm tra được tuyển chọn');
  });

  test('preserves exact labels for valid screening decision statuses', () => {
    expect(screeningDecisionText({ status: 'PASSED' } as never)).toBe('Đạt đủ các vòng tuyển chọn');
    expect(screeningDecisionText({ status: 'FAILED' } as never)).toBe('Chưa đạt tuyển chọn');
    expect(screeningDecisionText({ status: 'NOT_REQUIRED' } as never)).toBe('Không yêu cầu tuyển chọn');
    expect(screeningDecisionText({ status: 'RESTRICTED' } as never)).toBe('Chưa có quyền xem kết quả tuyển chọn');
  });
});
