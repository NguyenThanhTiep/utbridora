import { test, expect } from '@playwright/test';
import { expectSignedIn } from './helpers/workspace';

test('QA08 EO06 - Enterprise overview matches real MySQL data',
  async ({ page }, testInfo) => {

    test.skip(
      process.env.QA08_EO_LIVE !== 'true',
      'Run through Qa08EnterpriseOverviewIT'
    );

    test.setTimeout(90000);

    const email = process.env.QA08_EO_EMAIL!;
    const password = process.env.QA08_EO_PASSWORD!;
    const organization = process.env.QA08_EO_ORG!;

    await page.setViewportSize({
      width: 1440,
      height: 1000
    });

    // Login using the isolated backend.
    await page.goto('/dang-nhap');

    await page.getByLabel(
      'Email',
      { exact: true }
    ).fill(email);

    await page.getByLabel(
      'Mật khẩu',
      { exact: true }
    ).fill(password);

    await page.getByRole('button', {
      name: 'Đăng nhập',
      exact: true
    }).click();

    await expectSignedIn(page);

    // Open the real enterprise overview.
    await page.goto(
      '/enterprise/overview?orgId='
        + encodeURIComponent(organization)
    );

    await expect(
      page.getByRole('heading', {
        name: 'Tổng quan doanh nghiệp',
        exact: true
      })
    ).toBeVisible();

    // Compare rendered KPI values with MySQL results.
    const expectedKpis = [
      {
        title: 'Xác minh cần bổ sung',
        value: process.env.QA08_EO_VERIFICATION!
      },
      {
        title: 'Bản nháp nhu cầu',
        value: process.env.QA08_EO_DRAFTS!
      },
      {
        title: 'Hợp tác đang chờ / phản hồi',
        value: process.env.QA08_EO_PENDING!
      },
      {
        title: 'Hợp tác đã duyệt',
        value: process.env.QA08_EO_APPROVED!
      }
    ];

    for (const kpi of expectedKpis) {

      const card = page.locator('.portal-stat')
        .filter({ hasText: kpi.title });

      await expect(card).toBeVisible();

      await expect(
        card.locator('strong')
      ).toHaveText(kpi.value);
    }

    // Verify the total record distribution.
    await expect(
      page.locator('.overview-total b')
    ).toHaveText(process.env.QA08_EO_TOTAL!);

    // Verify actual pending tasks.
    const tasks = page.locator(
      '.portal-dashboard-tasks tbody tr'
    );

    await expect(tasks).toHaveCount(
      Number(process.env.QA08_EO_TASKS)
    );

    // Verify shortcut availability.
    await expect(
      page.getByRole('button', {
        name: 'Gửi yêu cầu hợp tác',
        exact: true
      })
    ).toBeVisible();

    await expect(
      page.getByRole('button', {
        name: 'Xem ứng viên được đề xuất',
        exact: true
      })
    ).toBeVisible();

    await expect(
      page.getByRole('button', {
        name: 'Thực tập và bàn giao',
        exact: true
      })
    ).toBeVisible();

    // Capture real acceptance evidence.
    await page.screenshot({
      path: testInfo.outputPath(
        'qa08-enterprise-overview.png'
      ),
      fullPage: true,
      animations: 'disabled'
    });

    // Check navigation from a pending cooperation task.
    const revisionTask = tasks.filter({
      hasText: 'QA08 EO06 revision'
    });

    await expect(revisionTask).toHaveCount(1);

    await revisionTask.getByRole('button', {
      name: 'Xem hồ sơ',
      exact: true
    }).click();

    await expect(page).toHaveURL(
      /\/enterprise\/cooperations(?:\?|$)/
    );
});