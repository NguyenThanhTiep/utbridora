import { expect, type Page } from '@playwright/test';

export async function expectSignedIn(page: Page) {
  await expect(page.locator('.workspace')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính', includeHidden: true })).toHaveCount(1);
}

/** Follow the current grouped menu; captions stay independent of scope hints. */
export async function openWorkspacePage(page: Page, title: string) {
  if (title === 'Thông tin chung') title = 'Thông tin và kỹ năng';
  if (title === 'Thực tập') title = 'Không gian thực tập';
  await expectSignedIn(page);
  if (title === 'Thống kê Matching') {
    await openWorkspacePage(page, 'Nhật ký hệ thống');
    await page.getByRole('button', { name: title, exact: true }).click();
    return;
  }
  const hrActions: Record<string, string> = {
    'Đợt thực tập': 'Quản lý đợt thực tập',
    'Nhóm thực tập': 'Phân nhóm thực tập',
    'Người hướng dẫn': 'Mời người hướng dẫn',
    'Theo dõi Case': 'Theo dõi hồ sơ thực tập',
  };
  if (hrActions[title]) {
    await openWorkspacePage(page, 'Tổng quan HR');
    await page.getByRole('navigation', { name: 'Thao tác nhanh', exact: true })
      .getByRole('button', { name: hrActions[title], exact: true }).click();
    return;
  }
  if (title === 'Thông báo') {
    const channels = page.getByRole('button', { name: 'Mở thông báo', exact: true });
    if (await channels.getAttribute('aria-expanded') !== 'true') await channels.click();
    await page.getByRole('region', { name: 'Trung tâm thông báo', exact: true }).getByRole('button', {
      name: /^Thông báo\s*Theo không gian và phạm vi nghiệp vụ$/,
    }).click();
    return;
  }
  if (title === 'Tài khoản của tôi') {
    const closeDrawer = page.locator('.sidebar.is-open').getByRole('button', { name: 'Đóng menu điều hướng', exact: true });
    if (await closeDrawer.isVisible()) await closeDrawer.click();
    const account = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
    if (await account.getAttribute('aria-expanded') !== 'true') await account.click();
    const personal = page.locator('.role-menu-popover, #account-menu').getByRole('button', { name: title, exact: true });
    await expect(personal).toBeVisible();
    await personal.click();
    return;
  }
  const toggle = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true });
  if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  const expandRail = page.getByRole('button', { name: 'Mở rộng thanh điều hướng', exact: true });
  if (await expandRail.isVisible()) await expandRail.click();
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính', includeHidden: true });
  await expect(navigation.getByTestId('workspace-navigation')).toHaveCount(1);
  await expect(page.locator('.navigation-scope-status [role="status"]')).toHaveCount(0);
  // Once HR/Mentor has a selected assignment the selector is represented by
  // the role's overview entry. Follow that entry instead of inventing authority.
  const captions = title === 'Không gian thực tập' ? ['Không gian thực tập', 'Tổng quan HR', 'Nhóm được giao', 'Chọn phân công HR / Mentor', 'Kiểm tra phân công']
    : title === 'Quản lý thực tập' ? ['Quản lý thực tập', 'Theo dõi thực tập']
    : title === 'Đánh giá thực tập' ? ['Đánh giá thực tập', 'Quyền hiển thị kết quả'] : [title];
  const caption = new RegExp('^(?:' + captions.map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')$');
  // A group and its destination may share a caption after modules are combined.
  // Expand groups below, then choose the actual destination rather than its toggle.
  const entry = navigation.locator('.workspace-nav-item, .workspace-nav-toggle:not([aria-controls])')
    .filter({ has: page.getByText(caption) });
  // Children are mounted only for the expanded group. Opening a group does not
  // navigate or change the organization, role, delegation or assignment.
  let personalEntry=false;
  await expect.poll(async()=>{
  if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  if(!await navigation.isVisible())return false;
  const controls = await navigation.locator('.workspace-nav-toggle[aria-controls]')
    .evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-controls')!));
  for (const control of controls) {
    if (await entry.count()) break;
    const expand = navigation.locator('.workspace-nav-toggle[aria-controls=' + JSON.stringify(control) + ']');
    const expanded = await expand.evaluateAll(nodes => nodes[0]?.getAttribute('aria-expanded') ?? null);
    if (expanded === null) continue;
    if (expanded !== 'true') {
      // A scope response can remove this group while Playwright is waiting for
      // its click. Continue only when the group actually disappeared; retain
      // click failures for a group that is still present.
      try { await expand.click({ timeout: 2000 }); }
      catch (error) { if (await expand.count()) throw error; }
      await expect.poll(() => expand.evaluateAll(nodes => nodes[0]?.getAttribute('aria-expanded') ?? 'removed'))
        .toMatch(/^(true|removed)$/);
    }
  }
  if (await entry.count() === 0) {
    const closeDrawer = page.locator('.sidebar.is-open').getByRole('button', { name: 'Đóng menu điều hướng', exact: true });
    if (await closeDrawer.isVisible()) await closeDrawer.click();
    const account = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
    if (await account.isVisible()) {
      if (await account.getAttribute('aria-expanded') !== 'true') await account.click();
      await expect(page.locator('.role-menu-popover, #account-menu')).toBeVisible();
      for (const section of await page.locator('.role-menu-popover details, #account-menu details').all()) {
        if (await section.getAttribute('open') === null) await section.locator('summary').click();
      }
      const personal = page.locator('.role-menu-popover, #account-menu').getByRole('button').filter({ has: page.getByText(caption) });
      if (await personal.count() === 1) {
        await expect(personal).toBeVisible();
        await expect(personal).toBeEnabled();
        personalEntry=true;
        return true;
      }
      if(await account.getAttribute('aria-expanded')==='true')await account.click();
    }
  }
  return await entry.count()===1;
  }).toBe(true);
  if(personalEntry){await page.locator('.role-menu-popover, #account-menu').getByRole('button').filter({has:page.getByText(caption)}).click();return;}
  await expect(entry).toHaveCount(1);
  await expect(entry).toBeVisible();
  await expect(entry).toBeEnabled();
  await entry.click();
}

export async function signOutFromAccountMenu(page: Page) {
  const trigger = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
  await expect(trigger).toBeVisible();
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  await page.locator('.role-menu-popover, #account-menu').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
}

export async function selectWorkspaceOrganization(page: Page, label: string, organizationId: string) {
  const field = page.getByLabel(label, { exact: true });
  await expect(field).toBeVisible();
  const picker = field.and(page.locator('select'));
  if (await picker.count()) {
    await picker.selectOption(organizationId);
    await expect(picker).toHaveValue(organizationId);
  } else {
    await expect(field.and(page.locator('output'))).toBeVisible();
  }
}
