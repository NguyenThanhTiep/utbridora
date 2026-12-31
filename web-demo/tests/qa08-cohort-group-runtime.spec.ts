import { writeFile } from 'node:fs/promises';
import { expect, test, type Page, type Response } from '@playwright/test';

// The Java harness owns the disposable MySQL data, authenticated HR and assignment.
test.skip(process.env.QA08_CG_E2E !== 'true', 'Run Qa08CohortGroupIT with -Dfrontend.e2e=true');
test.use({ reducedMotion: 'reduce' });

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const responses: { method: string; path: string; status: number }[] = [];
test.beforeEach(({ page }) => {
  responses.length = 0;
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith('/api/')) responses.push({ method: response.request().method(), path, status: response.status() });
  });
});
test.afterEach(async ({ page }, info) => {
  const path = info.outputPath('cohort-group-http.json');
  await writeFile(path, JSON.stringify({ page: new URL(page.url()).pathname, responses }, null, 2));
  await info.attach('cohort-group-http', { path, contentType: 'application/json' });
});

function command(page: Page, path: string, mode?: string) {
  return page.waitForResponse(response => response.request().method() === 'POST'
    && new URL(response.url()).pathname === '/api/v1' + path
    && (!mode || response.request().postDataJSON().mode === mode));
}

async function scoped(response: Response, assignment: string, status = 200) {
  expect(response.status()).toBe(status);
  expect(response.request().headers()['x-context-assignment-id']).toBe(assignment);
  expect(response.request().headers()['idempotency-key']).toBeTruthy();
  return response.json();
}

test('CG07 creates a cohort, intakes the fixture placements and persists a 2+1 grouping through reload', async ({ page, context }, info) => {
  const assignment = process.env.QA08_CG_ASSIGNMENT!;
  const placements = process.env.QA08_CG_PLACEMENTS!.split(',').sort();
  expect(assignment).toMatch(uuid);
  expect(placements).toHaveLength(3);
  expect(new Set(placements).size).toBe(3);
  for (const id of placements) expect(id).toMatch(uuid);

  // Authenticate against the real server, sharing its session cookie with the page.
  // All cohort, intake and grouping mutations below are driven by the production UI.
  const csrfResponse = await context.request.get('/api/v1/auth/csrf');
  expect(csrfResponse.ok()).toBeTruthy();
  const csrf = await csrfResponse.json();
  const login = await context.request.post('/api/v1/auth/login', {
    headers: { [csrf.headerName]: csrf.token },
    data: { email: process.env.QA08_CG_EMAIL, password: process.env.QA08_CG_PASSWORD },
  });
  expect(login.status()).toBe(200);
  expect((await login.json()).email).toBe(process.env.QA08_CG_EMAIL);
  await page.goto('/workspace/internship/cohorts');
  const selected = page.getByLabel('Phân công đang làm việc', { exact: true });
  await selected.selectOption(assignment);
  await expect(selected).toHaveValue(assignment);

  await page.getByRole('button', { name: '+ Tạo đợt thực tập', exact: true }).click();
  await page.getByLabel('Mã đợt', { exact: true }).fill('QA08-CG-UI');
  await page.getByLabel('Tên đợt', { exact: true }).fill('QA08 browser cohort');
  const created = command(page, '/t3/cohorts');
  await page.getByRole('button', { name: 'Tạo đợt', exact: true }).click();
  const cohort = await scoped(await created, assignment, 201);
  expect(cohort.cohortId).toMatch(uuid);
  expect(cohort.code).toBe('QA08-CG-UI');
  expect(cohort.name).toBe('QA08 browser cohort');

  await page.getByRole('button', { name: 'Nhập danh sách mã tiếp nhận', exact: true }).click();
  await page.getByLabel('Mã hồ sơ tiếp nhận', { exact: true }).fill(placements.join('\n'));
  const intaken = command(page, '/t3/cohorts/' + cohort.cohortId + '/members:batch');
  await page.getByRole('button', { name: 'Đối chiếu và nhận hồ sơ', exact: true }).click();
  const intakeResponse = await intaken;
  expect(intakeResponse.request().postDataJSON().placementIds.sort()).toEqual(placements);
  const intake = await scoped(intakeResponse, assignment);
  expect(intake.items).toHaveLength(3);
  expect(intake.items.map((item: { placementId: string }) => item.placementId).sort()).toEqual(placements);
  for (const item of intake.items) expect(item.outcome).toBe('ADDED');
  const cases = intake.items.map((item: { caseId: string }) => item.caseId).sort();
  expect(new Set(cases).size).toBe(3);
  for (const id of cases) expect(id).toMatch(uuid);
  await expect(page.getByRole('list', { name: 'Kết quả nhận hồ sơ' }).getByRole('listitem')).toHaveCount(3);

  await page.getByRole('list', { name: 'Trình tự tổ chức đợt và chia nhóm' })
    .getByRole('button', { name: /Chia nhóm thực tập/ }).click();
  await page.getByLabel('Số sinh viên mỗi nhóm', { exact: true }).fill('2');
  const previewed = command(page, '/t3/cohorts/' + cohort.cohortId + '/groups:auto', 'PREVIEW');
  await page.getByRole('button', { name: 'Xem trước nhóm', exact: true }).click();
  const plan = await scoped(await previewed, assignment);
  expect(plan.groups.map((group: { caseIds: string[] }) => group.caseIds.length).sort()).toEqual([1, 2]);
  expect(plan.groups.flatMap((group: { caseIds: string[] }) => group.caseIds).sort()).toEqual(cases);
  await expect(page.locator('.t3-group-name-option')).toHaveCount(2);
  const confirmed = command(page, '/t3/cohorts/' + cohort.cohortId + '/groups:auto', 'CONFIRM');
  await page.getByRole('button', { name: 'Xác nhận chia nhóm', exact: true }).click();
  const confirmResponse = await confirmed;
  expect(confirmResponse.request().postDataJSON().planId).toBe(plan.planId);
  const groups = await scoped(confirmResponse, assignment);
  expect(groups).toHaveLength(2);
  expect(groups.map((group: { caseIds: string[] }) => group.caseIds.length).sort()).toEqual([1, 2]);
  expect(groups.flatMap((group: { caseIds: string[] }) => group.caseIds).sort()).toEqual(cases);
  await expect(page.locator('.t3-group-row')).toHaveCount(2);

  // Read-only regression: persisted groups and membership must survive a real reload.
  const reloaded = page.waitForResponse(response => response.request().method() === 'GET'
    && new URL(response.url()).pathname === '/api/v1/t3/cohorts/' + cohort.cohortId + '/groups');
  await page.reload();
  const readResponse = await reloaded;
  expect(readResponse.ok()).toBeTruthy();
  expect(readResponse.request().headers()['x-context-assignment-id']).toBe(assignment);
  const persisted = await readResponse.json();
  expect(persisted.content.map((group: { groupId: string }) => group.groupId).sort())
    .toEqual(groups.map((group: { groupId: string }) => group.groupId).sort());
  expect(persisted.content.flatMap((group: { caseIds: string[] }) => group.caseIds).sort()).toEqual(cases);
  await expect(page.locator('.t3-group-row')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Xem nhóm 1', exact: true })).toContainText('2 sinh viên');
  await expect(page.getByRole('button', { name: 'Xem nhóm 2', exact: true })).toContainText('1 sinh viên');

  const proof = info.outputPath('cohort-group-proof.json');
  await writeFile(proof, JSON.stringify({ assignment, cohortId: cohort.cohortId, placements, cases, groups }, null, 2));
  await info.attach('cohort-group-proof', { path: proof, contentType: 'application/json' });
  const screenshot = info.outputPath('cohort-groups.png');
  await page.screenshot({ path: screenshot, fullPage: true });
  await info.attach('cohort-groups', { path: screenshot, contentType: 'image/png' });
});