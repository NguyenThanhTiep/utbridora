import { expect, test } from '@playwright/test';
import { cohort, grants, group, hr, ids, me, mentor, mockContextLabels } from './fixtures/internship';

for (const author of [false, true]) for (const width of [1552, 1024, 768, 390, 320]) {
  test(`HR header contains its labels and scope with demand permission ${author} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });
    const pageOf = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });
    await page.route('**/api/v1/**', route => route.fulfill({ json: pageOf([]) }));
    await mockContextLabels(page);
    await page.route('**/api/v1/auth/activity', route => route.request().method() === 'GET'
      ? route.fulfill({ json: { idleTimeoutSeconds: 1800 } }) : route.fallback());
    await page.route('**/api/v1/enterprise/demand-references/terms?*', route => route.fulfill({json:pageOf([{
      termId:ids.term,termCode:'utb-synth-20261128-v1-2026-2027',startDate:'2026-08-20',endDate:'2027-04-07',
    }])}));
    await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
    await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ ...grants[0],
      permissions: author ? [...grants[0].permissions, 'cooperation:enterprise:create'] : grants[0].permissions }] }));
    let hasHr = true;
    await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: hasHr ? [hr, mentor] : [mentor] }));
    await page.route('**/api/v1/partner-media/workspace/'+ids.enterprise+'/logo',route=>{
      expect(route.request().headers()['x-organization-id']).toBe(ids.enterprise);
      return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWVQAAAAASUVORK5CYII=','base64')});
    });
    await page.route('**/api/v1/t3/cohorts?*', route => route.fulfill({ json: pageOf([cohort]) }));
    await page.route('**/api/v1/t3/cohorts/*/groups?*', route => route.fulfill({ json: pageOf([group]) }));
    await page.route('**/api/v1/t3/groups/*/members', route => route.fulfill({ json: {
      groupId: group.groupId, groupVersion: group.version,
      members: [{ caseId: ids.case, studentName: 'Nguyễn Minh An', state: 'IN_PROGRESS' }],
      unassigned: [{ caseId: ids.other, studentName: 'Trần Ngọc Lan', state: 'WAITING_START' }],
    } }));
    await page.goto('/workspace/internship/overview');
    await page.getByLabel('Phân công đang làm việc', { exact: true }).selectOption(ids.hr);
    const header = page.locator('.t3-topbar');
    const label = header.locator('label[for="internship-assignment"]');
    const account = header.getByRole('button', { name: /Mở menu tài khoản$/ });
    const checkFrame = async () => {
      await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
      await expect.poll(() => page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const frame = box('.t3-topbar'), scope = box('.t3-context-bar'), text = box('label[for="internship-assignment"]');
        const sections = ['#main-content > .page-header', '.hr-workspace .t3-scope-toolbar', '.hr-workspace .hr-kpi-grid',
          '.hr-workspace .internship-group-grid', '.hr-workspace .t3-group-rows', '.hr-workspace .t3-case-tracker', '.hr-workspace .t3-overview-columns'];
        const aligned = sections.filter(selector => document.querySelector(selector)).every(selector => {
          const section = box(selector);
          return Math.abs(section.left - frame.left) < 2 && Math.abs(section.right - frame.right) < 2;
        });
        return {
          scopeFits: scope.top >= frame.top - 1 && scope.bottom <= frame.bottom + 1,
          labelFits: text.top >= frame.top && text.bottom <= frame.bottom,
          contentBelow: box('#main-content').top >= frame.bottom - 1,
          aligned, noOverflow: document.documentElement.scrollWidth <= innerWidth,
        };
      })).toEqual({scopeFits:true,labelFits:true,contentBelow:true,aligned:true,noOverflow:true});
    };
    await expect(label).toBeVisible();
    await expect(account).toBeVisible();
    const logo = header.locator('.portal-organization-logo');
    await expect.poll(()=>logo.evaluate((image: HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
    await expect(header.locator('.t3-context-value').last()).toHaveText('Kỳ thực tập 2026–2027');
    const cards = page.locator('.t3-overview-columns > *');
    await expect(cards).toHaveCount(2);
    const [left, right] = await cards.evaluateAll(nodes => nodes.map(node => {
      const { width, height, top, bottom } = node.getBoundingClientRect();
      return { width, height, top, bottom };
    }));
    expect(Math.abs(left.width - right.width)).toBeLessThan(2);
    if (width >= 1179) {
      expect(Math.abs(left.top - right.top)).toBeLessThan(2);
      expect(Math.abs(left.height - right.height)).toBeLessThan(2);
    } else {
      expect(right.top).toBeGreaterThan(left.bottom);
    }
    await expect(page.locator('#internship-cohort option').last()).toHaveText(cohort.name);
    await checkFrame();
    await expect(header.getByRole('button', { name: 'Tải lại phân công', exact: true })).toHaveCount(0);
    const collapse = header.getByRole('button', { name: 'Thu gọn thanh phạm vi' });
    const toggleBox = await collapse.boundingBox();
    await collapse.click();
    await expect(label).toBeHidden();
    const expand = header.getByRole('button', { name: 'Mở rộng thanh phạm vi' });
    expect(await expand.boundingBox()).toEqual(toggleBox);
    await expand.click();
    await expect(label).toBeVisible();
    await expect(header.locator('.t3-context-details')).toHaveCount(0);
    await account.click();
    await expect(header.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
    await account.click();
    await page.evaluate(() => { document.body.style.minHeight = '1800px'; window.scrollTo(0, 160); });
    await expect(header).toHaveClass(/is-condensed/);
    if (width <= 600) await expect.poll(async () => (await header.boundingBox())!.height).toBeLessThan(100);
    else await expect(label).toBeVisible();
    await expect(account).toBeVisible();
    if (!author && (width === 1552 || width === 390)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await expect(header).not.toHaveClass(/is-condensed/);
      await expect(page.locator('#main-content > .page-header')).toHaveCount(0);
      const heading = header.locator('.t3-chrome-head');
      const originalHeight = (await heading.boundingBox())!.height;
      for (const route of ['groups', 'mentors', 'cases']) {
        await page.goto('/workspace/internship/' + route);
        await page.getByLabel('Phân công đang làm việc', { exact: true }).selectOption(ids.hr);
        await expect(page.locator('.hr-workspace .t3-scope-toolbar')).toBeVisible();
        await expect(page.locator(route === 'cases' ? '.t3-case-tracker' : '.internship-group-count')).toBeVisible();
        await checkFrame();
        expect(Math.abs((await heading.boundingBox())!.height - originalHeight)).toBeLessThan(2);
        if (route === 'groups') {
          await expect(page.locator('#internship-cohort option:checked')).toHaveText(cohort.name);
          await expect(page.locator('.t3-group-list-heading').getByRole('heading')).toHaveText(cohort.name);
          const row = page.locator('.t3-group-rows .internship-group-card').first();
          await row.click({ position: { x: 18, y: 18 } });
          await page.getByRole('tab',{name:'Thành viên',exact:true}).click();
          const records=page.getByRole('region',{name:'Danh sách sinh viên trong nhóm'});
          await expect(records.getByRole('rowheader')).toHaveText('Nguyễn Minh An');
          await expect(records.getByRole('columnheader',{name:'Nhóm',exact:true})).toHaveCount(0);
          await expect(page.getByLabel('Sinh viên chưa xếp nhóm',{exact:true})).toBeHidden();
          await page.getByText('Thêm sinh viên vào nhóm',{exact:true}).click();
          await expect(page.getByLabel('Sinh viên chưa xếp nhóm',{exact:true})).toBeVisible();
          await checkFrame();
        }
      }
    }
    if (width === 1552) {
      await page.getByLabel('Phân công đang làm việc', { exact: true }).selectOption(ids.mentor);
      await expect.poll(()=>logo.evaluate((image: HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
    }
    if (!author && width === 1552) {
      const secondCohort = {...cohort,cohortId:ids.other,name:'Đợt thực tập thứ hai'};
      await page.route('**/api/v1/t3/cohorts?*', route => route.fulfill({json:pageOf([cohort,secondCohort])}));
      await page.goto('/workspace/internship/overview');
      const assignment = page.getByLabel('Phân công đang làm việc', {exact:true});
      await expect(assignment).toHaveValue(ids.mentor);
      await assignment.selectOption(ids.hr);
      const cohortSelect=page.locator('#internship-cohort');
      await cohortSelect.selectOption(secondCohort.cohortId);
      await page.reload();
      await expect(assignment).toHaveValue(ids.hr);
      await expect(cohortSelect).toHaveValue(secondCohort.cohortId);
      hasHr = false;
      await page.reload();
      await expect(assignment).toHaveValue(ids.mentor);
      await expect(assignment.locator(`option[value="${ids.hr}"]`)).toHaveCount(0);
      await expect(cohortSelect).toHaveValue(cohort.cohortId);
    }
  });
}
