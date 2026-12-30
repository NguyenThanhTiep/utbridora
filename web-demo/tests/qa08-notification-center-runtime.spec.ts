import { expect, test } from '@playwright/test';
import { expectSignedIn, signOutFromAccountMenu } from './helpers/workspace';

test('QA08 NC07 - Real browser notification read state persists in MySQL and isolates outsiders', async ({ page }) => {
  test.skip(
    process.env.QA08_NC_E2E !== 'true',
    'Run through Qa08NotificationCenterIT with -Dfrontend.e2e=true'
  );

  test.setTimeout(90000);

  const email = process.env.QA08_NC_EMAIL!;
  const outsiderEmail = process.env.QA08_NC_OUTSIDER_EMAIL!;
  const password = process.env.QA08_NC_PASSWORD!;
  const noticeId = process.env.QA08_NC_NOTICE!;
  const assignmentId = process.env.QA08_NC_ASSIGNMENT!;

  await page.setViewportSize({ width: 1440, height: 900 });

  // Sign in as the assigned student.
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  const bell = page.getByRole('button', { name: 'Mở trung tâm thông báo', exact: true });
  await expect(bell).toBeVisible();
  await bell.click();

  const hub = page.getByRole('dialog', { name: 'Trung tâm thông báo', exact: true });
  await expect(hub).toBeVisible();

  // Filter to task notifications so we inspect the exact seeded task notice.
  await hub.getByRole('combobox', { name: 'Loại thông báo', exact: true }).selectOption('tasks');
  const list = hub.getByRole('region', { name: 'Danh sách thông báo', exact: true });
  const item = list.locator('li').filter({ hasText: 'Bạn có nhiệm vụ thực tập được giao' });
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Chưa đọc');

  // Opening the target must navigate without silently marking the notice as read.
  const openResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith(`/api/v1/notification-center/${noticeId}/open`) &&
      response.request().method() === 'POST'
  );
  await item.getByRole('button', { name: 'Mở nội dung', exact: true }).click();
  const openResponse = await openResponsePromise;
  expect(openResponse.ok()).toBeTruthy();
  await expect(page).toHaveURL(new RegExp(`/thuc-tap/nhiem-vu#assignment=${assignmentId}$`));

  // Dismiss the auto-opened task detail modal so the top-level notification bell is clickable.
  const taskDrawer = page.locator('dialog.student-task-drawer');
  await expect(taskDrawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(taskDrawer).not.toBeVisible();

  // Re-open the hub and verify the notice is still unread, then mark it read explicitly.
  await bell.click();
  await expect(hub).toBeVisible();
  await hub.getByRole('combobox', { name: 'Loại thông báo', exact: true }).selectOption('tasks');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Chưa đọc');

  const readResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith(`/api/v1/notification-center/${noticeId}/read`) &&
      response.request().method() === 'POST'
  );
  await item.getByRole('button', { name: 'Đánh dấu đã đọc', exact: true }).click();
  const readResponse = await readResponsePromise;
  expect(readResponse.ok()).toBeTruthy();
  await expect(item).toContainText('Đã đọc');
  await expect(item.getByRole('button', { name: 'Đánh dấu đã đọc', exact: true })).toHaveCount(0);

  // Reload to confirm the read state persisted in MySQL.
  await page.goto('/tai-khoan');
  await expectSignedIn(page);
  await page.reload();
  await expectSignedIn(page);
  await bell.click();
  await expect(hub).toBeVisible();
  await hub.getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('read');
  await hub.getByRole('combobox', { name: 'Loại thông báo', exact: true }).selectOption('tasks');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Đã đọc');

  await hub.getByRole('button', { name: 'Đóng trung tâm thông báo', exact: true }).click();
  await expect(hub).not.toBeVisible();

  // Sign out and verify the outsider student cannot see the notification.
  await signOutFromAccountMenu(page);
  await page.getByLabel('Email', { exact: true }).fill(outsiderEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  await bell.click();
  await expect(hub).toBeVisible();
  await hub.getByRole('combobox', { name: 'Loại thông báo', exact: true }).selectOption('tasks');
  await expect(hub.getByText('Chưa có thông báo phù hợp với bộ lọc.', { exact: true })).toBeVisible();
  await expect(list.locator('li').filter({ hasText: 'Bạn có nhiệm vụ thực tập được giao' })).toHaveCount(0);
});
