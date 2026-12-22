import { expect, test, type Page } from '@playwright/test';

type State = 'PASS' | 'FAIL' | 'UNKNOWN';
const labels: [string, string][] = [
  ['TAX_CODE', 'MST trong chữ ký số trùng với MST công ty đã khai'], ['TRUSTED_ISSUER', 'Chữ ký số do đơn vị được Nhà nước cấp phép phát hành'],
  ['INTEGRITY', 'Nội dung phiếu còn nguyên vẹn từ lúc ký'], ['CERTIFICATE_VALIDITY', 'Chữ ký số còn hiệu lực khi công ty nộp phiếu'],
  ['REVOCATION', 'Chữ ký số chưa bị đơn vị cấp thu hồi'], ['ATTESTATION_CODE', 'Mã xác nhận trên phiếu khớp với hồ sơ này'],
];
const checks = (states: Record<string, State> = {}, label: Record<string, string> = {}) =>
  labels.map(([key, text]) => { const state = states[key] ?? 'PASS'; return { key, state, passed: state === 'PASS', label: label[key] ?? text }; });
const result = (overrides: Record<string, unknown> = {}) => ({
  verificationId: '0ea719b5-09c4-4d08-8db0-7953c7e464be', submissionNo: 1, mode: 'LIVE', status: 'VALID', attestationCode: null,
  fileId: 'f-1', fileName: 'phieu-da-ky.pdf', signerName: 'CÔNG TY TNHH MẪU ĐỨC HƯNG', certificateTaxCode: '0300000025',
  issuerName: 'VNPT Certification Authority', serialNumber: '5401A2B3C4', certificateValidFrom: '2026-01-01T00:00:00Z',
  certificateValidUntil: '2027-01-01T00:00:00Z', signedAt: '2026-12-20T02:00:00Z', submittedAt: '2026-12-20T02:05:00Z',
  revocationChecked: true, checks: checks(), reasons: [], checkedAt: '2026-12-22T03:00:00Z', ...overrides,
});
async function open(page: Page, side: 'school' | 'enterprise' | 'admin', answers: object[]) {
  const pattern = side === 'admin' ? '**/api/v1/admin/organization-applications/*/signature-check' : `**/api/v1/${side}/verifications/*/signature-check`;
  let calls = 0;
  await page.route(pattern, route => route.fulfill({ json: answers[Math.min(calls++, answers.length - 1)] }));
  await page.goto('/tests/fixtures/signature-result.html?side=' + side);
  return () => calls;
}
const panel = (page: Page, name: string) => page.getByRole('region', { name });

for (const width of [1440, 390, 320]) test(`school reads who signed, the signer details first and six plain checks at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await open(page, 'school', [result()]);
  const box = panel(page, 'Chữ ký số của doanh nghiệp');
  await expect(box.getByText('Đã xác thực bằng chữ ký số', { exact: true })).toBeVisible();
  await expect(box.getByText(/^Phiếu do CÔNG TY TNHH MẪU ĐỨC HƯNG \(MST 0300000025\) ký số lúc .+\. Chữ ký do VNPT Certification Authority phát hành, là đơn vị được Nhà nước cấp phép\.$/)).toBeVisible();
  await expect(box.getByText('Hệ thống đã kiểm 6 điều:')).toBeVisible();
  const list = box.getByRole('list', { name: 'Các điều hệ thống đã kiểm' }), items = list.getByRole('listitem');
  await expect(items).toHaveCount(6);
  // The state word stays readable for screen readers while the visible line is the plain statement.
  for (const [, text] of labels) await expect(items.filter({ hasText: 'Đạt: ' + text })).toHaveCount(1);
  await expect(items.first().getByText('Đạt:', { exact: false })).toHaveClass('signature-sr-only');
  await expect(list.locator('small')).toHaveCount(0);
  await expect(box.getByText('Xem chi tiết kỹ thuật')).toHaveCount(0);
  const facts = box.locator('dl.signature-facts');
  await expect(facts.getByText('Số sê-ri')).toBeVisible();
  await expect(facts.getByText('Lúc hệ thống nhận tệp')).toBeVisible();
  expect((await facts.boundingBox())!.y).toBeLessThan((await list.boundingBox())!.y);
  await box.getByText('Chữ ký số là gì?').click();
  await expect(box.getByText(/Chữ ký số giống con dấu điện tử của công ty/)).toBeVisible();
  await expect(box).not.toContainText('OCSP');
  await expect(box).not.toContainText('chứng thư');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('school gets the reason and the next step when another company signed', async ({ page }) => {
  await open(page, 'school', [result({ status: 'INVALID', certificateTaxCode: '0101248141',
    checks: checks({ TAX_CODE: 'FAIL' }, { TAX_CODE: 'MST trong chữ ký số khác với MST công ty đã khai' }),
    reasons: ['MST trong chữ ký số là 0101248141, khác MST công ty đã khai.'] })]);
  const box = panel(page, 'Chữ ký số của doanh nghiệp');
  await expect(box.getByText('Phiếu ký số không hợp lệ — cần kiểm tra thủ công')).toBeVisible();
  await expect(box.getByText('Lý do: MST trong chữ ký số là 0101248141, khác MST công ty đã khai.')).toBeVisible();
  await expect(box.getByText('Nên làm: Yêu cầu công ty ký lại bằng chữ ký số của chính công ty, đúng MST đã khai.')).toBeVisible();
  await expect(box.getByRole('listitem').filter({ hasText: 'Chưa đạt: MST trong chữ ký số khác với MST công ty đã khai' })).toHaveClass('is-fail');
  await expect(box.getByText(/^Phiếu do /)).toHaveCount(0);
});

test('an unanswered revocation question stays valid, says so and clears after checking again', async ({ page }) => {
  const calls = await open(page, 'school', [
    result({ revocationChecked: false, checks: checks({ REVOCATION: 'UNKNOWN' }, { REVOCATION: 'Chưa hỏi được đơn vị cấp về việc thu hồi chữ ký số' }),
      reasons: ['Chưa hỏi được đơn vị cấp chữ ký số này đã bị thu hồi hay chưa, vì máy chủ của đơn vị cấp không trả lời. Bấm Kiểm tra lại chữ ký sau ít phút.'] }),
    result(),
  ]);
  const box = panel(page, 'Chữ ký số của doanh nghiệp');
  await expect(box.getByText('Đã xác thực bằng chữ ký số', { exact: true })).toBeVisible();
  await expect(box.getByRole('listitem').filter({ hasText: 'Chưa kiểm được: Chưa hỏi được đơn vị cấp về việc thu hồi chữ ký số' })).toHaveClass('is-unknown');
  await expect(box.getByText(/^Chưa hỏi được đơn vị cấp chữ ký số đã bị thu hồi hay chưa\./)).toBeVisible();
  await box.getByRole('button', { name: 'Kiểm tra lại chữ ký' }).click();
  await expect(box.getByRole('listitem').filter({ hasText: 'Đạt: Chữ ký số chưa bị đơn vị cấp thu hồi' })).toBeVisible();
  await expect(box.getByText(/^Chưa hỏi được đơn vị cấp chữ ký số đã bị thu hồi hay chưa\./)).toHaveCount(0);
  expect(calls()).toBe(2);
});

test('the company that signed reads its own next step for a revoked signature', async ({ page }) => {
  await open(page, 'enterprise', [result({ status: 'INVALID', attestationCode: 'UTB-AB12-CD34', checks: checks({ REVOCATION: 'FAIL' }),
    reasons: ['Đơn vị cấp cho biết chữ ký số này đã bị thu hồi từ ngày 10/12/2026, trước lúc công ty nộp tệp.'] })]);
  const box = panel(page, 'Xác thực bằng chữ ký số');
  await expect(box.getByText('Phiếu ký số chưa hợp lệ — xem các mục chưa đạt bên dưới')).toBeVisible();
  await expect(box.getByText('Lý do: Đơn vị cấp cho biết chữ ký số này đã bị thu hồi từ ngày 10/12/2026, trước lúc công ty nộp tệp.')).toBeVisible();
  await expect(box.getByText('Nên làm: Chữ ký số này đã bị thu hồi. Ký lại bằng chữ ký số còn hiệu lực.')).toBeVisible();
});

test('DEMO mode says the demo issuer has no legal value', async ({ page }) => {
  await open(page, 'admin', [result({ mode: 'MOCK', signerName: 'Công ty TNHH Mẫu Đức Hưng (DEMO)', issuerName: 'UTBridora Demo CA (KHÔNG PHẢI ĐƠN VỊ CẤP THẬT)',
    checks: checks({}, { TRUSTED_ISSUER: 'Chữ ký số do đơn vị cấp DEMO phát hành (chế độ thử nghiệm)' }),
    reasons: ['Chế độ thử nghiệm: chỉ chữ ký của đơn vị cấp DEMO được chấp nhận, không có giá trị pháp lý.'] })]);
  const box = panel(page, 'Chữ ký số xác nhận quyền đại diện');
  await expect(box.getByText('Chế độ DEMO', { exact: true })).toBeVisible();
  await expect(box.getByText('Quyền đại diện đã xác thực bằng chữ ký số')).toBeVisible();
  await expect(box.getByText(/là đơn vị cấp DEMO, không có giá trị pháp lý\.$/)).toBeVisible();
  await expect(box.getByRole('listitem').filter({ hasText: 'Chữ ký số do đơn vị cấp DEMO phát hành (chế độ thử nghiệm)' })).toBeVisible();
});
