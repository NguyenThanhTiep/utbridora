import type { Page } from '@playwright/test';

export async function fillMeetingTime(page: Page, start: string, end: string) {
  await page.getByLabel('Ngày họp', { exact: true }).fill(start.slice(0, 10));
  await page.getByLabel('Giờ bắt đầu', { exact: true }).fill(start.slice(11, 16));
  await page.getByLabel('Giờ kết thúc', { exact: true }).fill(end.slice(11, 16));
}
