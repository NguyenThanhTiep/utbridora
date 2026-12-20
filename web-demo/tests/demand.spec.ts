import { test, expect, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';
import {expectNoStoredCredentials} from './helpers/browser-storage';

// Browser behavior tests: API responses are isolated fixtures, not real integration evidence.
const org = '11111111-1111-4111-8111-111111111111';
const school = '22222222-2222-4222-8222-222222222222';
const term = '33333333-3333-4333-8333-333333333333';
async function session(page: Page, grants = true) {
  // Keep fixture-only UI requests out of the live backend used by CorePlatformIT.
  await page.route('**/api/v1/**', route => route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: grants
    ? [{ id: org, name: 'Doanh nghiệp kiểm thử', type: 'ENTERPRISE' }] : [] }));
  await page.route('**/api/v1/enterprise/demand-references/schools?**', route => route.fulfill({ json: {
    content: [{ schoolOrgId: school, name: 'Trường kiểm thử' }], page: 0, size: 100, totalElements: 1, totalPages: 1,
  } }));
  await page.route('**/api/v1/enterprise/demand-references/terms?**', route => route.fulfill({ json: {
    content: [{ termId: term, termCode: 'HK1-2027', startDate: '2027-01-01', endDate: '2027-06-30' }], page: 0, size: 100, totalElements: 1, totalPages: 1,
  } }));
  await page.route('**/api/v1/enterprise/demand-references/academic-catalog?**', route => route.fulfill({ json: {
    schoolOrgId: school, termId: term, academicCatalogVersion: 'v1',
  } }));
  await page.route('**/api/v1/taxonomy/skills?**', route => route.fulfill({ json: {
    taxonomyVersion: 'v1', skills: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 },
  } }));
  // New week-2 panels stay isolated in this UX-only harness; real workflows have a separate live test.
  await page.route('**/api/v1/enterprise/verifications?**', route => route.fulfill({ json: { content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 } }));
  await page.route('**/api/v1/enterprise/cooperations?**', route => route.fulfill({ json: { content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 } }));
  await page.route('**/api/v1/auth/**', route => {
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith('/permissions') ? (grants ? [{ role: 'ENTERPRISE', organizationId: org, permissions: ['cooperation:enterprise:create'] }] : [])
      : path.endsWith('/csrf') ? { headerName: 'X-CSRF-TOKEN', token: 'test-csrf' }
      : { userId: 'test-user', email: 'enterprise@example.test', displayName: 'Enterprise tester', memberships: [{ role: 'ENTERPRISE', organizationId: org }] };
    return route.fulfill({ json });
  });
}
async function open(page: Page) {
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, "Nhu cầu thực tập");
}
async function fill(page: Page, selectTaxonomy = true) {
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  await page.getByLabel('Trường nhận nhu cầu', { exact: true }).selectOption(school);
  await page.getByLabel('Kỳ thực tập', { exact: true }).selectOption(term);
  await page.getByLabel('Tên nhu cầu', { exact: true }).fill('Java internship');
  await page.getByLabel('Số lượng vị trí').fill('5');
  await page.getByLabel('Hạn tuyển').fill('2027-01-01T09:00');
  await page.getByLabel('Mô tả công việc').fill('Build APIs');
  await page.getByLabel('Ngày bắt đầu thực tập').fill('2027-02-01');
  await page.getByLabel('Ngày kết thúc thực tập').fill('2027-05-01');
  await page.getByLabel('Danh mục ngành của trường').selectOption({ label: 'Danh mục hiện hành' });
  if (selectTaxonomy) {
    const taxonomy = page.getByLabel('Danh mục kỹ năng');
    await expect(taxonomy).toBeEnabled();
    await taxonomy.selectOption({ index: 1 });
  }
}
const empty = { content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 };

test('AI demand preview requires a click and only fills selected empty fields', async ({ page }) => {
  await session(page);
  let previews = 0;
  let saves = 0;
  const prompt = 'Tuyển 3 thực tập sinh kiểm thử phần mềm tại Cần Thơ.';
  await page.route('**/api/v1/enterprise/demands**', route => {
    if (route.request().method() === 'POST') saves++;
    return route.fulfill({ json: empty });
  });
  await page.route('**/api/v1/enterprise/demands/ai-preview', route => {
    previews++;
    expect(route.request().headers()['x-organization-id']).toBe(org);
    expect(route.request().headers()['x-csrf-token']).toBe('test-csrf');
    expect(route.request().postDataJSON()).toEqual({ description: prompt });
    return previews === 1
      ? route.fulfill({ json: { title: 'Kiểm thử phần mềm', description: 'Hỗ trợ kiểm thử phần mềm.' } })
      : route.fulfill({ status: 204 });
  });
  await open(page);
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  const quantity = page.getByLabel('Số lượng vị trí', { exact: true });
  const description = page.getByLabel('Mô tả công việc', { exact: true });
  const panel = page.getByRole('region', { name: 'Soạn nháp nhu cầu' });
  await quantity.fill('5');
  await panel.getByRole('button', { name: 'Soạn nháp nhanh' }).click();
  await panel.getByLabel('Bạn cần tuyển vị trí nào?').fill(prompt);
  await panel.getByRole('button', { name: 'Xem trước nội bộ' }).click();
  await expect(panel.getByText('Đề xuất nội bộ từ nội dung bạn nhập.')).toBeVisible();
  expect(previews).toBe(0);
  await panel.getByRole('button', { name: 'Xem trước bằng AI' }).click();
  await expect(panel.getByText('Hỗ trợ kiểm thử phần mềm.')).toBeVisible();
  await expect(description).toBeEmpty();
  await panel.getByRole('checkbox', { name: /Địa điểm/ }).uncheck();
  await panel.getByRole('button', { name: 'Điền vào bản nháp' }).click();
  await expect(description).toHaveValue('Hỗ trợ kiểm thử phần mềm.');
  await expect(quantity).toHaveValue('5');
  await expect(page.getByLabel('Địa điểm (không bắt buộc)', { exact: true })).toBeEmpty();
  await expect(page.getByLabel('Hạn tuyển', { exact: true })).toBeEmpty();
  await panel.getByRole('button', { name: 'Xem trước bằng AI' }).click();
  await expect(panel.getByText('AI chưa trả về đề xuất. Đang hiển thị kết quả nội bộ.')).toBeVisible();
  expect(previews).toBe(2);
  expect(saves).toBe(0);
});

test('AI can replace selected internal draft text while preserving manual edits and explicit skill levels', async ({ page }) => {
  await session(page);
  const prompt = 'Tuyển 3 thực tập sinh kiểm thử phần mềm tại Cần Thơ, bắt buộc biết SQL ở cấp độ 2/5 và ưu tiên Postman ở cấp độ 1/5. Công việc gồm viết ca kiểm thử và ghi nhận lỗi. Hạn tuyển là 17:00 ngày 20/01/2027, thời gian thực tập từ 01/02/2027 đến 30/04/2027. Thực tập sinh được hỗ trợ ăn trưa.';
  let aiAvailable = false;
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await page.route('**/api/v1/enterprise/demands/ai-preview', route => aiAvailable
    ? route.fulfill({ json: { title: 'Thực tập kiểm thử', description: 'Viết ca kiểm thử và ghi nhận lỗi phát hiện.' } })
    : route.fulfill({ status: 204 }));
  await page.route('**/api/v1/taxonomy/skills?**', route => {
    const query = new URL(route.request().url()).searchParams.get('q');
    const name = ['SQL', 'Postman'].find(skill => skill === query);
    const content = name ? [{ skillCode: name.toUpperCase(), name, status: 'ACTIVE' }] : [];
    return route.fulfill({ json: { taxonomyVersion: 'v1', skills: { ...empty, content } } });
  });
  await open(page);
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Soạn nháp nhu cầu' });
  const apply = panel.getByRole('button', { name: 'Điền vào bản nháp' });
  const title = page.getByLabel('Tên nhu cầu', { exact: true });
  const description = page.getByLabel('Mô tả công việc', { exact: true });
  await panel.getByRole('button', { name: 'Soạn nháp nhanh' }).click();
  await panel.getByLabel('Bạn cần tuyển vị trí nào?').fill(prompt);
  await panel.getByRole('button', { name: 'Xem trước nội bộ' }).click();
  await expect(panel.getByRole('checkbox', { name: /bắt buộc.*SQL.*2\/5/ })).toBeChecked();
  await expect(panel.getByRole('checkbox', { name: /ưu tiên.*Postman.*1\/5/ })).toBeChecked();
  await apply.click();
  await expect(page.getByLabel('Hạn tuyển', { exact: true })).toHaveValue('2027-01-20T17:00');
  await expect(page.getByLabel('Ngày bắt đầu thực tập', { exact: true })).toHaveValue('2027-02-01');
  await expect(page.getByLabel('Ngày kết thúc thực tập', { exact: true })).toHaveValue('2027-04-30');
  await expect(page.getByLabel(/cấp độ tối thiểu/i).nth(0)).toHaveValue('2');
  await expect(page.getByLabel(/cấp độ tối thiểu/i).nth(1)).toHaveValue('1');
  await expect(page.getByLabel('Quyền lợi (không bắt buộc)', { exact: true })).toHaveValue('Thực tập sinh được hỗ trợ ăn trưa.');
  await title.fill('Tiêu đề do HR chỉnh');
  await panel.getByRole('button', { name: 'Xem trước bằng AI' }).click();
  await expect(panel.getByText('AI chưa trả về đề xuất. Đang hiển thị kết quả nội bộ.')).toBeVisible();
  await expect(apply).toHaveCount(0);
  aiAvailable = true;
  await panel.getByRole('button', { name: 'Xem trước bằng AI' }).click();
  const replacement = panel.getByRole('checkbox', { name: /Thay mô tả công việc/ });
  await expect(replacement).not.toBeChecked();
  await expect(apply).toBeDisabled();
  await expect(panel.getByRole('checkbox', { name: /Thay tên nhu cầu/ })).toHaveCount(0);
  await replacement.check();
  await apply.click();
  await expect(title).toHaveValue('Tiêu đề do HR chỉnh');
  await expect(description).toHaveValue('Viết ca kiểm thử và ghi nhận lỗi phát hiện.');
});

for (const mode of ['Xem trước nội bộ', 'Xem trước bằng AI'] as const) {
  test(`demand preview matches scoped majors and decimal years for each skill with ${mode}`, async ({ page }) => {
    await session(page);
    let cloudCalls = 0;
    const internal = mode === 'Xem trước nội bộ';
    await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
    await page.route('**/api/v1/enterprise/demands/ai-preview', route => {
      cloudCalls++;
      return route.fulfill({ json: { title: 'Thực tập quan trắc', description: 'Hỗ trợ lấy mẫu nước.' } });
    });
    await page.route('**/api/v1/enterprise/demand-references/schools?**', route => route.fulfill({ json: {
      ...empty, content: [{ schoolOrgId: school, name: 'Đại học Cần Thơ' }],
    } }));
    await page.route('**/api/v1/enterprise/demand-references/terms?**', route => route.fulfill({ json: {
      ...empty, content: [
        { termId: term, termCode: 'utb-synth-2026-2027', startDate: '2026-08-20', endDate: '2027-04-07' },
        { termId: '44444444-4444-4444-8444-444444444444', termCode: 'utb-synth-2027-2028', startDate: '2027-08-20', endDate: '2028-04-07' },
      ],
    } }));
    await page.route('**/api/v1/enterprise/demand-references/majors?**', route => route.fulfill({ json: [
      { code: '7520320', name: 'Kỹ thuật môi trường', status: 'ACTIVE' },
    ] }));
    const catalog = [
      { skillCode: 'ENV_1', name: 'Lấy mẫu nước', status: 'ACTIVE' },
      { skillCode: 'ENV_4', name: 'Quan trắc môi trường', status: 'ACTIVE' },
      { skillCode: 'ENV_2', name: 'QGIS', status: 'ACTIVE' },
    ];
    await page.route('**/api/v1/taxonomy/skills?**', route => {
      const query = new URL(route.request().url()).searchParams.get('q');
      return route.fulfill({ json: { taxonomyVersion: 'v1', skills: { ...empty, content: catalog.filter(item => item.name === query) } } });
    });
    const prompt = 'Cần tìm 3 thực tập sinh quan trắc chất lượng nước tại Cần Thơ, dành cho sinh viên ngành Kỹ thuật môi trường (7520320) của Đại học Cần Thơ, kỳ thực tập 2026–2027. Bắt buộc biết Lấy mẫu nước ở cấp độ 2/5, ưu tiên Quan trắc môi trường ở cấp độ 2/5 và QGIS ở cấp độ 1/5. Số năm thực hành tối thiểu: Lấy mẫu nước 0,5 năm, Quan trắc môi trường 0,25 năm và QGIS 0 năm. Nhiệm vụ chính gồm hỗ trợ lấy mẫu nước, ghi nhật ký hiện trường, tổng hợp số liệu và nộp báo cáo tuần. Hạn nộp hồ sơ lúc 9h30 ngày 20/01/2027, thời gian thực tập từ ngày 01/02/2027 đến ngày 31/03/2027. Thực tập sinh được hướng dẫn hằng tuần và hỗ trợ ăn trưa.';
    await open(page);
    await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
    const schoolSelect = page.getByLabel('Trường nhận nhu cầu', { exact: true });
    const termSelect = page.getByLabel('Kỳ thực tập', { exact: true });
    if (!internal) {
      await schoolSelect.selectOption(school);
      await termSelect.selectOption(term);
    }
    const panel = page.getByRole('region', { name: 'Soạn nháp nhu cầu' });
    await panel.getByRole('button', { name: 'Soạn nháp nhanh' }).click();
    await panel.getByLabel('Bạn cần tuyển vị trí nào?').fill(prompt);
    await panel.getByRole('button', { name: mode }).click();
    if (internal) {
      const scope = panel.getByRole('checkbox', { name: /Trường và kỳ thực tập.*Đại học Cần Thơ.*2026–2027/ });
      await expect(scope).toBeChecked();
      await expect(schoolSelect).toHaveValue('');
      await scope.uncheck();
      await expect(panel.getByRole('checkbox', { name: /Ngành học áp dụng/ })).toHaveCount(0);
      await scope.check();
      expect(cloudCalls).toBe(0);
    }
    await expect(panel.getByRole('checkbox', { name: /Ngành học áp dụng.*Kỹ thuật môi trường/ })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: /bắt buộc.*Lấy mẫu nước.*2\/5.*0,5 năm/ })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: /ưu tiên.*Quan trắc môi trường.*2\/5.*0,25 năm/ })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: /ưu tiên.*QGIS.*1\/5.*0 năm/ })).toBeChecked();
    await panel.getByRole('button', { name: 'Điền vào bản nháp' }).click();
    await expect(schoolSelect).toHaveValue(school);
    await expect(termSelect).toHaveValue(term);
    await expect(page.getByLabel('Hạn tuyển', { exact: true })).toHaveValue('2027-01-20T09:30');
    await expect(page.getByLabel('Ngày kết thúc thực tập', { exact: true })).toHaveValue('2027-03-31');
    await expect(page.getByLabel('Danh mục ngành của trường')).toHaveValue('v1');
    await expect(page.getByRole('button', { name: 'Kỹ thuật môi trường', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const years = page.getByLabel(/số năm tối thiểu/i);
    await expect(years.nth(0)).toHaveValue('0.5');
    await expect(years.nth(1)).toHaveValue('0.25');
    await expect(years.nth(2)).toHaveValue('0');
    await years.nth(0).fill('');
    await years.nth(1).fill('1');
    await panel.getByRole('button', { name: mode }).click();
    await expect(panel.getByRole('checkbox', { name: /Lấy mẫu nước.*0,5 năm/ })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: /Quan trắc môi trường/ })).toHaveCount(0);
    await panel.getByRole('button', { name: 'Điền vào bản nháp' }).click();
    await expect(years.nth(0)).toHaveValue('0.5');
    await expect(years.nth(1)).toHaveValue('1');
    await expect(years).toHaveCount(3);
  });
}

test('AI structured preview parses conversational Vietnamese, matches catalog skills and resolves term scope', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await page.route('**/api/v1/enterprise/demand-references/schools?**', route => route.fulfill({ json: {
    ...empty, content: [{ schoolOrgId: school, name: 'Đại học Cần Thơ' }],
  } }));
  await page.route('**/api/v1/enterprise/demand-references/terms?**', route => route.fulfill({ json: {
    ...empty, content: [{ termId: term, termCode: 'utb-synth-2026-2027', startDate: '2026-08-20', endDate: '2027-04-07' }],
  } }));
  await page.route('**/api/v1/enterprise/demand-references/majors?**', route => route.fulfill({ json: [
    { code: '7520320', name: 'Kỹ thuật môi trường', status: 'ACTIVE' },
  ] }));
  const catalog = [
    { skillCode: 'ENV_1', name: 'Lấy mẫu nước', status: 'ACTIVE' },
    { skillCode: 'ENV_4', name: 'Quan trắc môi trường', status: 'ACTIVE' },
    { skillCode: 'ENV_2', name: 'QGIS', status: 'ACTIVE' },
  ];
  await page.route('**/api/v1/taxonomy/skills?**', route => {
    const query = new URL(route.request().url()).searchParams.get('q');
    return route.fulfill({ json: { taxonomyVersion: 'v1', skills: { ...empty, content: catalog.filter(item => item.name === query) } } });
  });
  await page.route('**/api/v1/enterprise/demands/ai-preview', route => route.fulfill({ json: {
    title: 'Thực tập sinh quan trắc môi trường',
    description: 'Tham gia đội kỹ thuật thực hiện công tác quan trắc môi trường.\n- Đi thực địa lấy mẫu nước\n- Nhập dữ liệu bản đồ và tổng hợp báo cáo tuần',
    benefits: 'Hỗ trợ ăn trưa, chi phí đi lại và được kỹ sư hướng dẫn trực tiếp.',
    quantity: 3,
    location: 'Ninh Kiều, Cần Thơ',
    startDate: '2026-10-01',
    endDate: '2027-03-31',
    deadline: '2026-09-30T17:00',
    requiredSkills: [
      { name: 'Lấy mẫu nước', minLevel: 2, minYearsPractice: null },
      { name: 'Quan trắc môi trường', minLevel: 2, minYearsPractice: null },
    ],
    preferredSkills: [
      { name: 'QGIS', minLevel: 1, minYearsPractice: null },
    ],
    majorNames: ['Kỹ thuật môi trường'],
  } }));
  const prompt = 'Bên mình đang cần tìm khoảng 3 bạn sinh viên ngành Kỹ thuật môi trường của Đại học Cần Thơ làm việc ở Ninh Kiều, Cần Thơ từ đầu tháng 10/2026 tới hết tháng 3/2027, cuối tháng 9/2026 chốt hồ sơ nhé.';
  await open(page);
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Soạn nháp nhu cầu' });
  await panel.getByRole('button', { name: 'Soạn nháp nhanh' }).click();
  await panel.getByLabel('Bạn cần tuyển vị trí nào?').fill(prompt);
  await panel.getByRole('button', { name: 'Xem trước bằng AI' }).click();
  await expect(panel.getByRole('checkbox', { name: /Trường và kỳ thực tập.*Đại học Cần Thơ.*2026–2027/ })).toBeChecked();
  await expect(panel.getByRole('checkbox', { name: /Địa điểm.*Ninh Kiều, Cần Thơ/ })).toBeChecked();
  await expect(panel.getByRole('checkbox', { name: /bắt buộc.*Lấy mẫu nước.*2\/5/ })).toBeChecked();
  await expect(panel.getByRole('checkbox', { name: /ưu tiên.*QGIS.*1\/5/ })).toBeChecked();
  await panel.getByRole('button', { name: 'Điền vào bản nháp' }).click();
  await expect(page.getByLabel('Trường nhận nhu cầu', { exact: true })).toHaveValue(school);
  await expect(page.getByLabel('Kỳ thực tập', { exact: true })).toHaveValue(term);
  await expect(page.getByLabel('Số lượng vị trí', { exact: true })).toHaveValue('3');
  await expect(page.getByLabel('Địa điểm (không bắt buộc)', { exact: true })).toHaveValue('Ninh Kiều, Cần Thơ');
  await expect(page.getByLabel('Hạn tuyển', { exact: true })).toHaveValue('2026-09-30T17:00');
  await expect(page.getByLabel('Ngày bắt đầu thực tập', { exact: true })).toHaveValue('2026-10-01');
  await expect(page.getByLabel('Ngày kết thúc thực tập', { exact: true })).toHaveValue('2027-03-31');
  await expect(page.getByLabel('Quyền lợi (không bắt buộc)', { exact: true })).toContainText('ăn trưa');
  await expect(page.getByRole('button', { name: 'Kỹ thuật môi trường', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.demand-skill-card-title').filter({ hasText: 'Lấy mẫu nước' })).toHaveCount(1);
  await expect(page.locator('.demand-skill-card-title').filter({ hasText: 'Quan trắc môi trường' })).toHaveCount(1);
  await expect(page.locator('.demand-skill-card-title').filter({ hasText: 'QGIS' })).toHaveCount(1);
  // Re-running with new assisted values offers opt-in bulk replacement while protecting manual edits.
  await page.getByLabel('Địa điểm (không bắt buộc)', { exact: true }).fill('Địa điểm HR tự sửa');
  await page.route('**/api/v1/enterprise/demands/ai-preview', route => route.fulfill({ json: {
    title: 'Thực tập sinh quan trắc môi trường nâng cao',
    description: 'Phụ trách lấy mẫu định kỳ.',
    quantity: 5,
    location: 'Cái Răng, Cần Thơ',
    deadline: '2026-09-25T16:30',
  } }));
  await panel.getByLabel('Bạn cần tuyển vị trí nào?').fill('Cần 5 bạn ở Cái Răng, Cần Thơ, chốt 25/09/2026 16h30.');
  await panel.getByRole('button', { name: 'Xem trước bằng AI' }).click();
  await expect(panel.getByRole('checkbox', { name: /Thay số lượng vị trí/ })).not.toBeChecked();
  await expect(panel.getByRole('checkbox', { name: /Thay địa điểm/ })).toHaveCount(0);
  await panel.getByRole('button', { name: /Chọn thay tất cả/ }).click();
  await panel.getByRole('button', { name: 'Điền vào bản nháp' }).click();
  await expect(page.getByLabel('Số lượng vị trí', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('Hạn tuyển', { exact: true })).toHaveValue('2026-09-25T16:30');
  await expect(page.getByLabel('Địa điểm (không bắt buộc)', { exact: true })).toHaveValue('Địa điểm HR tự sửa');
});

test('reopen follows the linked cooperation state and unavailable or foreign cooperation data stays locked', async ({ page }) => {
  await session(page); page.on('dialog', dialog => dialog.accept());
  const cases = [
    { id: 'unlinked', state: null, editable: true },
    { id: 'submitted', state: 'SUBMITTED', editable: false },
    { id: 'approved', state: 'APPROVED', editable: false },
    { id: 'rejected', state: 'REJECTED', editable: true },
    { id: 'changes', state: 'NEEDS_CHANGES', editable: false },
    { id: 'unknown', state: 'UNKNOWN', editable: false },
    { id: 'foreign', state: 'REJECTED', editable: false },
  ];
  const records = cases.map(item => ({ demandId: item.id, enterpriseOrgId: org, state: item.state === 'NEEDS_CHANGES' ? 'DRAFT' : 'READY', version: 3,
    criteriaVersion: 1, validationState: 'VALID', cooperationId: item.state ? 'coop-' + item.id : null, softDeletedAt: null,
    data: { schoolOrgId: school, termId: term, title: 'Nhu cầu ' + item.id, quantity: 1, description: 'Nội dung đã lưu',
      location: null, benefits: null, deadline: '2027-01-01T00:00:00Z', required: { majorCodes: [], skills: [],
        dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } }, preferred: [], academicCatalogVersion: 'v1', taxonomyVersion: 'v1' } }));
  const cooperations = cases.filter(item => item.state && item.state !== 'UNKNOWN').map(item => ({
    cooperationId: 'coop-' + item.id, demandId: item.id, enterpriseOrgId: item.id === 'foreign' ? school : org,
    schoolOrgId: school, termId: term, state: item.state, version: 1, submissionNo: 1,
  }));
  const commands: string[] = [];
  await page.route('**/api/v1/enterprise/cooperations?**', route => route.fulfill({ json: { ...empty, content: cooperations, totalElements: cooperations.length, totalPages: 1 } }));
  await page.route('**/api/v1/enterprise/demands**', route => {
    if (route.request().method() === 'PATCH') {
      expect(route.request().postDataJSON()).toEqual({ expectedVersion: 3, reasonCode: 'ENTERPRISE_REOPENED' });
      expect(route.request().headers()['x-organization-id']).toBe(org);
      expect(route.request().headers()['idempotency-key']).toBeTruthy();
      const id = new URL(route.request().url()).pathname.split('/').at(-2)!;
      commands.push(id);
      const record = records.find(item => item.demandId === id)!;
      record.state = 'DRAFT'; record.version++;
      return route.fulfill({ json: record });
    }
    return route.fulfill({ json: { ...empty, content: records, totalElements: records.length, totalPages: 1 } });
  });
  await open(page);
  for (const item of cases) {
    const row = page.getByRole('row').filter({ has: page.getByRole('heading', { name: 'Nhu cầu ' + item.id, exact: true }) });
    await expect(row.getByRole('button', { name: /^Mở lại bản nháp/ })).toHaveCount(item.editable ? 1 : 0);
    await expect(row.getByRole('button', { name: /^Xóa nhu cầu/ })).toHaveCount(item.editable ? 1 : 0);
  }
  await expect(page.getByRole('button', { name: 'Sửa bản nháp Nhu cầu changes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mở lại bản nháp Nhu cầu rejected', exact: true }).click();
  await page.getByRole('dialog', { name: 'Mở lại nhu cầu?', exact: true }).getByRole('button', { name: 'Mở lại để chỉnh sửa', exact: true }).click();
  await expect(page.getByText('Đã mở lại bản nháp.', { exact: true })).toBeVisible();
  expect(commands).toEqual(['rejected']);
  await page.route('**/api/v1/enterprise/cooperations?**', route => route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } }));
  await page.getByRole('button', { name: 'Tải lại', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sửa bản nháp Nhu cầu rejected', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mở lại bản nháp Nhu cầu unlinked', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xóa nhu cầu Nhu cầu unlinked', exact: true })).toBeVisible();
});

for (const width of [1440, 390, 320]) test(`demand row opens details with click and keyboard without swallowing action buttons at ${width}px`, async ({ page }) => {
  await session(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const record = { demandId: 'clickable-demand', enterpriseOrgId: org, state: 'DRAFT', version: 1, criteriaVersion: 1,
    validationState: 'VALID', cooperationId: null, softDeletedAt: null,
    data: { schoolOrgId: school, termId: term, title: 'Nhu cầu xem nhanh', quantity: 3, description: 'Nội dung xem nhanh đã lưu',
      location: null, benefits: null, deadline: '2027-01-01T00:00:00Z', required: { majorCodes: [], skills: [],
        dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } }, preferred: [], academicCatalogVersion: 'v1', taxonomyVersion: 'v1' } };
  const writes: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' && request.url().includes('/enterprise/demands')) writes.push(request.url()); });
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: { ...empty, content: [record], totalElements: 1, totalPages: 1 } }));
  await open(page); await page.setViewportSize({ width, height: 844 });
  const row = page.locator('.demand-clickable-row'), detail = page.getByRole('region', { name: record.data.title, exact: true });
  await row.locator('[data-label="Chỉ tiêu"]').click();
  await expect(detail).toBeVisible();
  await expect(detail.getByRole('heading', { name: record.data.title, exact: true })).toBeFocused();
  await expect(page.getByRole('dialog', { name: 'Chi tiết nhu cầu thực tập', exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Đóng chi tiết nhu cầu', exact: true }).click();
  await expect(row).toBeFocused();
  for (const key of ['Enter', 'Space']) {
    await row.press(key); await expect(detail).toBeVisible();
    await detail.getByRole('button', { name: 'Đóng chi tiết nhu cầu', exact: true }).click();
    await expect(row).toBeFocused();
  }
  await row.getByRole('button', { name: 'Xem chi tiết ' + record.data.title, exact: true }).click();
  await expect(detail).toBeVisible();
  await detail.getByRole('button', { name: 'Đóng chi tiết nhu cầu', exact: true }).click();
  await expect(row.getByRole('button', { name: 'Xem chi tiết ' + record.data.title, exact: true })).toBeFocused();
  await row.getByRole('button', { name: 'Sửa bản nháp ' + record.data.title, exact: true }).click();
  await expect(page.getByRole('region', { name: 'Sửa bản nháp nhu cầu', exact: true })).toBeVisible();
  await expect(detail).toHaveCount(0);
  expect(writes).toEqual([]);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('ready and deleted demands use versioned lifecycle commands and reload the current list', async ({ page }) => {
  await session(page); page.on('dialog', dialog => dialog.accept());
  const record = { demandId: '44444444-4444-4444-8444-444444444444', enterpriseOrgId: org, state: 'READY',
    version: 3, criteriaVersion: 1, validationState: 'VALID', cooperationId: null, softDeletedAt: null as string | null,
    data: { schoolOrgId: school, termId: term, title: 'Lifecycle demand', quantity: 1, description: 'Build APIs',
      location: null, benefits: null, deadline: '2027-01-01T00:00:00Z', required: { majorCodes: [], skills: [],
        dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } }, preferred: [], academicCatalogVersion: 'v1', taxonomyVersion: 'v1' } };
  const commands: string[] = [];
  await page.route('**/api/v1/enterprise/demands**', async route => {
    const request = route.request();
    if (request.method() === 'PATCH') {
      expect(request.headers()['idempotency-key']).toBeTruthy();
      expect(request.postDataJSON().expectedVersion).toBe(record.version);
      const op = new URL(request.url()).pathname.split('/').pop()!;
      commands.push(op);
      record.version++;
      if (op === 'soft-delete') {
        expect(request.postDataJSON().reasonCode).toBe('ENTERPRISE_DELETED');
        record.softDeletedAt = '2026-11-19T00:00:00Z';
      } else {
        record.state = 'DRAFT';
        record.softDeletedAt = null;
      }
      return route.fulfill({ json: record });
    }
    const includeDeleted = new URL(request.url()).searchParams.get('includeDeleted') === 'true';
    const items = !record.softDeletedAt || includeDeleted ? [{ ...record }] : [];
    return route.fulfill({ json: { ...empty, content: items, totalElements: items.length, totalPages: items.length ? 1 : 0 } });
  });
  await open(page);
  await expect(page.getByRole('checkbox', { name: 'Xem cả nhu cầu đã xóa' })).toHaveCount(0);
  await page.getByRole('button', { name: /Mở lại bản nháp/ }).click();
  // Hộp xác nhận của giao diện (confirm.tsx); hộp chặn rời bản nhập chưa lưu vẫn là window.confirm nên giữ page.on('dialog').
  await page.getByRole('dialog', { name: 'Mở lại nhu cầu?', exact: true }).getByRole('button', { name: 'Mở lại để chỉnh sửa', exact: true }).click();
  await expect(page.getByText('Đã mở lại bản nháp.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Xóa nhu cầu/ }).click();
  await page.getByRole('dialog', { name: 'Xóa nhu cầu?', exact: true }).getByRole('button', { name: 'Xóa nhu cầu', exact: true }).click();
  await expect(page.getByText('Đã xóa nhu cầu.', { exact: true })).toBeVisible();
  await expect(page.locator('.operation-toast strong').last()).toHaveText('Xóa thành công');
  await expect(page.getByText('Chưa có nhu cầu', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Xem cả nhu cầu đã xóa' }).check();
  await expect(page.locator('.demand-status')).toHaveText('Đã xóa');
  await page.getByRole('button', { name: /Khôi phục nhu cầu/ }).click();
  await page.getByRole('dialog', { name: 'Khôi phục nhu cầu?', exact: true }).getByRole('button', { name: 'Khôi phục nhu cầu', exact: true }).click();
  await expect(page.getByText('Đã khôi phục nhu cầu.', { exact: true })).toBeVisible();
  await expect(page.locator('.demand-status')).toHaveText('Bản nháp');
  await expect(page.getByRole('checkbox', { name: 'Xem cả nhu cầu đã xóa' })).toHaveCount(0);
  expect(commands).toEqual(['reopen', 'soft-delete', 'restore']);
});

test('demand references are choices and changing school clears the previous term and academic version', async ({ page }) => {
  await session(page);
  const otherSchool = '55555555-5555-4555-8555-555555555555';
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await page.route('**/api/v1/enterprise/demand-references/schools?**', route => route.fulfill({ json: {
    ...empty, content: [{ schoolOrgId: school, name: 'Trường A' }, { schoolOrgId: otherSchool, name: 'Trường B' }], totalElements: 2, totalPages: 1,
  } }));
  await page.route('**/api/v1/enterprise/demand-references/terms?**', route => route.fulfill({ json: {
    ...empty, ...(new URL(route.request().url()).searchParams.get('schoolOrgId') === school ? {
      content: [
        { termId: term, termCode: 'utb-synth-20261128-v1-2026-2027', startDate: '2026-08-20', endDate: '2027-06-30' },
        { termId: 'semester-term', termCode: '2026-2027-HK1', startDate: '2026-09-01', endDate: '2027-01-31' },
      ], totalElements: 2, totalPages: 1,
    } : {}),
  } }));
  const academicRequest = page.waitForRequest(request => request.url().includes('/demand-references/academic-catalog?'));
  await open(page);await fill(page);
  for (const label of ['Trường nhận nhu cầu', 'Kỳ thực tập', 'Danh mục ngành của trường', 'Danh mục kỹ năng']) {
    await expect(page.getByLabel(label, { exact: true })).toHaveJSProperty('tagName', 'SELECT');
  }
  await expect(page.getByLabel('Trường nhận nhu cầu')).toHaveValue(school);
  const termSelect = page.getByLabel('Kỳ thực tập', { exact: true });
  await expect(termSelect.locator('option:checked')).toHaveText('Kỳ thực tập 2026–2027 · 20/08/2026 – 30/06/2027');
  await expect(termSelect.locator('option[value="semester-term"]')).toHaveText('Học kỳ 1 · Năm học 2026–2027 · 01/09/2026 – 31/01/2027');
  await expect(termSelect).toHaveValue(term);
  expect(new URL((await academicRequest).url()).searchParams.get('termId')).toBe(term);
  await page.getByLabel('Trường nhận nhu cầu').selectOption({ label: 'Trường B' });
  await expect(page.getByLabel('Kỳ thực tập', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Danh mục ngành của trường')).toHaveValue('');
  await expect(page.getByLabel('Danh mục ngành của trường')).toBeDisabled();
  await expect(page.getByText('Trường này chưa có kỳ thực tập đang hoạt động.')).toBeVisible();
  await expect(page.getByLabel('Tên nhu cầu', { exact: true })).toHaveValue('Java internship');
});

test('T4 lookup selects canonical skills and version without duplicates across groups', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await page.route('**/api/v1/taxonomy/skills?**', route => route.fulfill({ json: {
    taxonomyVersion: 'skills-v7', skills: { ...empty, totalElements: 1, totalPages: 1,
      content: [{ skillCode: 'JAVA', name: 'Java', status: 'ACTIVE', categoryCode: 'IT', parentSkillCode: null, version: 1 }] }
  } }));
  await open(page); await fill(page);
  const reqSearch = page.getByLabel('Tìm và thêm kỹ năng bắt buộc', { exact: true });
  await reqSearch.fill('JAVA');
  await page.getByRole('option', { name: /Java.*JAVA/ }).click();
  await expect(page.locator('.demand-skill-card-title').filter({ hasText: 'Java' })).toHaveCount(1);
  await expect(page.getByLabel('Danh mục kỹ năng', { exact: true })).toHaveValue('skills-v7');
  const prefSearch = page.getByLabel('Tìm và thêm kỹ năng ưu tiên', { exact: true });
  await prefSearch.click();
  await expect(page.getByRole('option', { name: /Java.*JAVA/ })).toBeDisabled();
  await prefSearch.press('Escape');
  await page.getByRole('button', { name: 'Xóa kỹ năng bắt buộc 1', exact: true }).click();
  await prefSearch.click();
  await page.getByRole('option', { name: /Java.*JAVA/ }).click();
  await expect(page.locator('.demand-skill-col.is-preferred .demand-skill-card-title').filter({ hasText: 'Java' })).toHaveCount(1);
  await expect(page.getByLabel('Tên nhu cầu', { exact: true })).toHaveValue('Java internship');
});

test('T4 lookup failure preserves draft and can be retried', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  let fail = true;
  await page.route('**/api/v1/taxonomy/skills?**', route => fail
    ? route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } })
    : route.fulfill({ json: { taxonomyVersion: 'skills-v2', skills: empty } }));
  await open(page); await fill(page, false);
  await expect(page.getByRole('button', { name: 'Thử tải kỹ năng lại' })).toBeVisible();
  await expect(page.getByLabel('Tên nhu cầu', { exact: true })).toHaveValue('Java internship');
  await expect(page.getByLabel('Danh mục kỹ năng', { exact: true })).toHaveValue('');
  fail = false;
  await page.getByRole('button', { name: 'Thử tải kỹ năng lại' }).click();
  await expect(page.getByText('Danh mục kỹ năng chưa có dữ liệu. Cần bổ sung kỹ năng trước khi chọn.')).toBeVisible();
  await page.getByRole('button', { name: 'Áp dụng danh mục kỹ năng' }).click();
  await expect(page.getByLabel('Danh mục kỹ năng', { exact: true })).toHaveValue('skills-v2');
});

test('skill suggestions use a light accessible popup, support mouse and keyboard and keep canonical codes', async ({ page }) => {
  await session(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const skills = [
    { skillCode: 'ACC_3', name: 'Nguyên lý kế toán' },
    { skillCode: 'IND_2', name: 'Lập kế hoạch sản xuất' },
    { skillCode: 'SEC_2', name: 'Phân tích log' },
    { skillCode: 'LONG_SKILL_CODE_FOR_RESPONSIVE_LAYOUT', name: 'Kỹ năng có tên dài để kiểm tra xuống dòng trên điện thoại' },
  ].map(skill => ({ ...skill, categoryCode: 'GENERAL', parentSkillCode: null, status: 'ACTIVE', version: 1 }));
  await page.route('**/api/v1/taxonomy/skills?**', route => route.fulfill({ json: {
    taxonomyVersion: 'v1', skills: { ...empty, content: skills, totalElements: skills.length, totalPages: 1 },
  } }));
  let posted: any = null;
  await page.route('**/api/v1/enterprise/demands**', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: empty });
    posted = route.request().postDataJSON();
    return route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } });
  });
  await open(page); await fill(page);
  const input = page.getByLabel('Tìm và thêm kỹ năng bắt buộc', { exact: true });
  const popup = page.locator('.demand-skill-suggestions');
  await expect(input).toHaveAttribute('role', 'combobox');
  await expect(input).toHaveAttribute('autocomplete', 'off');
  await expect(input).not.toHaveAttribute('list');
  await input.fill('nguyen ly');
  await expect(popup.getByRole('option')).toHaveCount(1);
  await input.press('ArrowDown');
  await expect(popup.getByRole('option')).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(page.locator('.demand-skill-card-title').filter({ hasText: 'Nguyên lý kế toán' })).toHaveCount(1);
  await expect(popup).toHaveCount(0);
  await expect(input).toBeFocused();
  await input.click(); await input.press('Escape');
  await expect(popup).toHaveCount(0);
  await input.fill('MA_CHUA_CO');
  await expect(popup).toContainText('Không tìm thấy kỹ năng khớp');
  await input.press('Tab');
  await expect(popup).toHaveCount(0);
  await input.fill(''); await input.press('Escape');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('button', { name: 'Mở danh sách kỹ năng bắt buộc', exact: true }).click();
    await expect(popup.getByRole('option')).toHaveCount(skills.length);
    await expect(popup).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    const box = (await popup.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(901);
    await popup.screenshot({ path: `test-results/skill-suggestions-${width}.png`, animations: 'disabled' });
    await input.press('Escape');
  }
  await page.getByRole('button', { name: 'Xóa kỹ năng bắt buộc 1', exact: true }).click();
  await input.fill('Phân tích');
  await popup.getByRole('option', { name: /Phân tích log/ }).click();
  await expect(popup).toHaveCount(0);
  await page.getByLabel('Bắt buộc: cấp độ tối thiểu 1', { exact: true }).fill('3');
  await page.getByLabel('Bắt buộc: số năm tối thiểu 1', { exact: true }).fill('1.5');
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect.poll(() => posted?.required.skills).toEqual([{ skillCode: 'SEC_2', minLevel: 3, minYearsPractice: 1.5 }]);
});

test('expired session closes the demand editor and opens the standard login without storing credentials', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: empty }) : route.fulfill({ status: 401, json: { errorCode: 'SESSION_EXPIRED' } }));
  await open(page); await fill(page);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page).toHaveURL('/dang-nhap');
  await expect(page.getByRole('heading',{name:'Đăng nhập',exact:true})).toBeVisible();
  await expect(page.getByLabel('Tên nhu cầu')).toHaveCount(0);
  await expectNoStoredCredentials(page,['test-csrf']);
});

test('confirmed discard closes editor and a new form starts empty', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await open(page); await fill(page);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Đóng bản nhập', exact: true }).click();
  await expect(page.getByLabel('Tên nhu cầu')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('');
});

for (const code of ['CSRF_INVALID', 'ACCESS_DENIED']) {
  test(`structured ${code} preserves form and displays request ID from body`, async ({ page }) => {
    await session(page);
    await page.route('**/api/v1/enterprise/demands**', route => route.request().method() === 'GET'
      ? route.fulfill({ json: empty }) : route.fulfill({ status: 403, json: { errorCode: code, requestId: 'support-test-123' } }));
    await open(page); await fill(page);
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByText(code === 'CSRF_INVALID' ? /Mã bảo vệ đã hết hạn/ : /Bạn không có quyền thực hiện thao tác này/)).toBeVisible();
    await expect(page.getByText(/Mã hỗ trợ: support-test-123/)).toBeVisible();
    await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
    await expect(page.getByLabel('Tên nhu cầu')).toBeEnabled();
  });
}

test('organization cannot switch during save and successful switch clears previous scope', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [org, school].map(organizationId =>
    ({ role: 'ENTERPRISE', organizationId, permissions: ['cooperation:enterprise:create'] })) }));
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let saving = false;
  let saved: any = null;
  await page.route('**/api/v1/enterprise/demands**', async route => {
    const scope = route.request().headers()['x-organization-id'];
    if (route.request().method() === 'GET') return route.fulfill({ json: scope === org && saved
      ? { ...empty, content: [saved], totalElements: 1, totalPages: 1 } : empty });
    saving = true;
    const data = route.request().postDataJSON();
    await pending;
    saved = { demandId: term, enterpriseOrgId: org, state: 'DRAFT', version: 1, criteriaVersion: 1,
      validationState: 'VALID', data, cooperationId: null, softDeletedAt: null };
    await route.fulfill({ status: 201, json: saved });
  });
  await open(page); await fill(page);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect.poll(() => saving).toBe(true);
  try {
    await page.getByLabel('Doanh nghiệp đang làm việc').selectOption(school);
    await expect(page.getByLabel('Doanh nghiệp đang làm việc')).toHaveValue(org);
  } finally { release(); }
  await expect(page.getByRole('heading', { name: 'Java internship', exact: true })).toBeVisible();
  await page.getByLabel('Doanh nghiệp đang làm việc').selectOption(school);
  await expect(page.getByText('Chưa có nhu cầu', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Java internship', exact: true })).toHaveCount(0);
});

test('verified enterprise sees workspace; missing effective grant hides it', async ({ page }) => {
  let demandRequests=0;
  page.on('request',request=>{if(new URL(request.url()).pathname==='/api/v1/enterprise/demands')demandRequests++;});
  await session(page, false); await page.goto('/dang-nhap');
  await openWorkspacePage(page, 'Tài khoản của tôi');
  await expect(page.getByRole('heading', { name: 'Tài khoản của tôi', exact: true })).toBeVisible();
  const navigation=page.getByRole('navigation',{name:'Điều hướng chính',exact:true});
  const group=navigation.getByRole('button',{name:'Nhu cầu thực tập',exact:true});
  if(await group.count()&&await group.getAttribute('aria-expanded')==='false')await group.click();
  // The parent group also contains Screening/Freelance. Only the demand entry requires this grant.
  await expect(navigation.locator('button.workspace-nav-item').filter({hasText:/^Nhu cầu thực tập$/})).toHaveCount(0);
  await page.goto('/enterprise/demands');
  await expect(page.getByRole('heading',{name:'Không có quyền truy cập',exact:true})).toBeVisible();
  expect(demandRequests).toBe(0);
});

test('contract rejection displays explanation and allows preparing form', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ status: 503, json: { errorCode: 'CONTRACT_PENDING_SIGNOFF' } }));
  await open(page);
  await expect(page.getByText(/Chức năng nhu cầu chưa được bật trong môi trường này/)).toBeVisible();
  await fill(page); await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
});

test('deployment disabled is a known rejection, so form stays editable', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ status: 503, json: { errorCode: 'FEATURE_DISABLED' } }));
  await open(page); await fill(page);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByLabel('Tên nhu cầu')).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Thử lưu lại', exact: true })).toHaveCount(0);
  await expect(page.getByText(/Chức năng nhu cầu chưa được bật trong môi trường này/).first()).toBeVisible();
});

test('create then edit preserves scope and sends expected version', async ({ page }) => {
  await session(page);
  const academicCode = 'utb-synth-20261128-v1-catalog-v1', taxonomyCode = 'skills-v2';
  let currentAcademic = academicCode, currentTaxonomy = taxonomyCode;
  await page.route('**/api/v1/enterprise/demand-references/academic-catalog?**', route => route.fulfill({ json: {
    schoolOrgId: school, termId: term, academicCatalogVersion: currentAcademic,
  } }));
  await page.route('**/api/v1/taxonomy/skills?**', route => route.fulfill({ json: { taxonomyVersion: currentTaxonomy, skills: empty } }));
  let saved: any = null;
  await page.route('**/api/v1/enterprise/demands**', async route => {
    const request = route.request();
    expect(request.headers()['x-organization-id']).toBe(org);
    if (request.method() === 'GET') return route.fulfill({ json: saved ? { ...empty, content: [saved], totalElements: 1, totalPages: 1 } : empty });
    expect(request.headers()['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(request.headers()['x-csrf-token']).toBe('test-csrf');
    const body = request.postDataJSON();
    if (request.method() === 'PATCH') expect(body.expectedVersion).toBe(1);
    const data = request.method() === 'PATCH' ? body.data : body;
    expect(data.schoolOrgId).toBe(school); expect(data.termId).toBe(term);
    expect(data.academicCatalogVersion).toBe(academicCode); expect(data.taxonomyVersion).toBe(taxonomyCode);
    expect(data).not.toHaveProperty('enterpriseOrgId');
    saved = { demandId: '44444444-4444-4444-8444-444444444444', enterpriseOrgId: org, state: 'DRAFT', version: saved ? 2 : 1,
      criteriaVersion: 1, validationState: 'VALID', data, cooperationId: null, softDeletedAt: null };
    return route.fulfill({ status: request.method() === 'POST' ? 201 : 200, json: saved });
  });
  await open(page); await fill(page);
  const editor = page.getByRole('region', { name: 'Tạo bản nháp nhu cầu', exact: true });
  for (const label of ['Danh mục ngành của trường', 'Danh mục kỹ năng']) {
    await expect(page.getByLabel(label, { exact: true }).locator('option:checked')).toHaveText('Danh mục hiện hành');
    await expect(page.getByLabel(label, { exact: true })).toHaveAttribute('title', 'Danh mục hiện hành');
  }
  await expect(editor).not.toContainText(academicCode);
  await expect(editor).not.toContainText(taxonomyCode);
  await page.locator('.cooperation-reference-fields').screenshot({ path: 'test-results/demand-friendly-catalogs.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Java internship', exact: true })).toBeVisible();
  await expect(page.locator('.operation-toast strong')).toHaveText('Tạo thành công');
  await page.locator('.operation-toast-close').click();
  currentAcademic = 'utb-synth-20261128-v1-catalog-v2'; currentTaxonomy = 'skills-v3';
  await page.getByRole('button', { name: /Sửa/ }).click();
  await expect(page.getByLabel('Trường nhận nhu cầu', { exact: true })).toBeDisabled();
  for (const [label, code] of [['Danh mục ngành của trường', academicCode], ['Danh mục kỹ năng', taxonomyCode]]) {
    const select = page.getByLabel(label, { exact: true });
    await expect(select.locator('option').filter({ hasText: 'Danh mục hiện hành' })).toHaveCount(1);
    await expect(select.locator('option:checked')).toHaveText('Danh mục đã lưu cùng nhu cầu');
    await expect(select).toHaveValue(code);
    await expect(select).toHaveAttribute('title', 'Danh mục đã lưu cùng nhu cầu');
  }
  await page.getByLabel('Tên nhu cầu').fill('Updated internship');
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Updated internship', exact: true })).toBeVisible();
  await expect(page.locator('.operation-toast strong')).toHaveText('Lưu thành công');
});

test('uncertain save retries the same key and payload', async ({ page }) => {
  await session(page); const attempts: { key: string; body: string | null }[] = [];
  await page.route('**/api/v1/enterprise/demands**', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: empty });
    attempts.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData() });
    return route.fulfill({ status: 500, json: { errorCode: 'AUDIT_WRITE_FAILED' } });
  });
  await open(page); await fill(page);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByLabel('Tên nhu cầu')).toBeDisabled();
  await page.getByRole('button', { name: 'Thử lưu lại', exact: true }).click();
  await expect.poll(() => attempts.length).toBe(2);
  await expect(page.locator('.operation-toast')).toHaveCount(1);
  await expect(page.locator('.operation-toast strong')).toHaveText('Chưa xác nhận được kết quả');
  expect(attempts[1]).toEqual(attempts[0]);
  await openWorkspacePage(page, "Tài khoản của tôi");
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
  await expect(page.getByText('Đang lưu hoặc chưa xác nhận được kết quả. Hãy hoàn tất lần lưu trước khi rời bản nhập.')).toBeVisible();
});

test('validation failure preserves entered data and shows field errors', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: empty })
    : route.fulfill({ status: 422, json: { errorCode: 'INVALID_CRITERIA', fieldErrors: [{ field: 'quantity', code: 'INVALID_VALUE', message: 'Test field validation' }] } }));
  await open(page); await fill(page);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByText('quantity: Test field validation', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
  await expect(page.getByLabel('Tên nhu cầu')).toBeEnabled();
  await expect(page.getByLabel('Số lượng vị trí')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Số lượng vị trí')).toBeFocused();
});

test('unsaved editor can cancel close, navigation and organization switch', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [org, school].map(organizationId =>
    ({ role: 'ENTERPRISE', organizationId, permissions: ['cooperation:enterprise:create'] })) }));
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await open(page); await fill(page);
  page.on('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Đóng bản nhập', exact: true }).click();
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
  await openWorkspacePage(page, "Tài khoản của tôi");
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
  await page.getByLabel('Doanh nghiệp đang làm việc').selectOption(school);
  await expect(page.getByLabel('Doanh nghiệp đang làm việc')).toHaveValue(org);
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
});

test('school workspace loads API-backed panels and has no approval action for an empty queue', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/school/verifications?**', route => route.fulfill({ json: empty }));
  await page.route('**/api/v1/school/cooperations?**', route => route.fulfill({ json: empty }));
  await page.route('**/api/v1/terms?**', route => route.fulfill({ json: empty }));
  const permissions = ['enterprise_verification:school:review', 'cooperation:school:review'];
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    userId: 'test-user', email: 'school@example.test', displayName: 'School tester', memberships: [{ role: 'SCHOOL_STAFF', organizationId: school }],
  } }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ role: 'SCHOOL_STAFF', organizationId: school, permissions }] }));
  await page.route('**/api/v1/auth/me/navigation-school-scopes', route => route.fulfill({ json: permissions.map(permissionCode => ({
    schoolOrgId: school, termId: term, permissionCode, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
  })) }));
  await page.goto('/dang-nhap');
  await expect(page.getByRole('heading', { name: 'Tổng quan Nhà trường', exact: true })).toBeVisible();
  await openWorkspacePage(page, "Xác minh doanh nghiệp");
  await expect(page.getByRole('heading', { name: 'Xác minh doanh nghiệp', level: 2, exact: true })).toBeVisible();
  await expect(page.getByText('Chưa có hồ sơ xác minh trong phạm vi này.', { exact: true })).toBeVisible();
  await openWorkspacePage(page, "Duyệt hợp tác");
  await expect(page.getByRole('heading', { name: 'Duyệt hợp tác', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu kết quả xét duyệt', exact: true })).toHaveCount(0);
});

test('version conflict explains reload without discarding input', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: empty })
    : route.fulfill({ status: 409, json: { errorCode: 'VERSION_CONFLICT' } }));
  await open(page); await fill(page);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByText(/Nhu cầu đã thay đổi/)).toBeVisible();
  await expect(page.getByLabel('Tên nhu cầu')).toHaveValue('Java internship');
});

test('mobile demand form fits viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await session(page);
  await page.route('**/api/v1/enterprise/demands**', route => route.fulfill({ json: empty }));
  await page.goto('/dang-nhap');
  // Navigate with a desktop-width sidebar, then verify the actual mobile editor layout.
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWorkspacePage(page, "Nhu cầu thực tập");
  await page.setViewportSize({ width: 390, height: 844 }); await fill(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('enterprise demand editor presents major names instead of raw major codes when catalog returns majors', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands**', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: empty });
    const body = route.request().postDataJSON();
    expect(body.required.majorCodes).toEqual(['7420201']);
    return route.fulfill({
      status: 201,
      json: {
        demandId: 'demand-major-1',
        enterpriseOrgId: org,
        state: 'DRAFT',
        version: 1,
        criteriaVersion: 1,
        validationState: 'VALID',
        cooperationId: null,
        softDeletedAt: null,
        data: body,
      },
    });
  });
  await page.route('**/api/v1/enterprise/demand-references/majors?**', route => route.fulfill({ json: [
    { code: '7420201', name: 'Công nghệ sinh học', status: 'ACTIVE' },
    { code: '7480201', name: 'Công nghệ thông tin', status: 'ACTIVE' },
  ] }));
  await open(page);
  await fill(page);
  const majorGroup = page.getByRole('group', { name: 'Ngành học áp dụng', exact: true });
  await expect(majorGroup).toBeVisible();
  await expect(majorGroup.getByRole('button', { name: 'Công nghệ sinh học', exact: true })).toBeVisible();
  await expect(majorGroup).not.toContainText('7420201');
  await majorGroup.getByRole('button', { name: 'Công nghệ sinh học', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.locator('.operation-toast strong')).toHaveText('Tạo thành công');
});

test('desktop demand description remains compact beside a long skill column',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await session(page);
 await page.route('**/api/v1/enterprise/demands?**',r=>r.fulfill({json:empty}));await open(page);await fill(page,false);
 const description=page.getByLabel('Mô tả công việc',{exact:true});
 const before=(await description.boundingBox())!.height;
 await page.locator('.bm01-col-right').evaluate(node=>{const extra=document.createElement('div');extra.style.height='1000px';node.appendChild(extra);});
 expect((await description.boundingBox())!.height).toBe(before);expect(before).toBeGreaterThanOrEqual(190);expect(before).toBeLessThan(250);
 await expect(page.locator('.demand-skill-picker')).toHaveCSS('border-top-width','0px');
 const icon=page.locator('.demand-editor .vn-date-icon').first();expect((await icon.boundingBox())!.width).toBe(38);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.screenshot({path:'test-results/audit-demand-desktop.png',fullPage:false,animations:'disabled'});
});
