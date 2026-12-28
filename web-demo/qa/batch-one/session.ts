import { expect, type Page } from '@playwright/test';

export function fixture(): Record<string, string> {
  const data = process.env.QA_BATCH_FIXTURE;
  if (!data) throw new Error('Start this suite through the isolated MySQL harness.');
  return JSON.parse(data);
}

export async function signIn(page: Page, email: string) {
  const password = process.env.QA_BATCH_PASSWORD;
  if (!email || !password) throw new Error('Missing synthetic fixture account');
  const token = await page.request.get('/api/v1/auth/csrf');
  expect(token.status()).toBe(200);
  const { headerName, token: value } = await token.json();
  const login = await page.request.post('/api/v1/auth/login', {
    headers: { [headerName]: value },
    data: { email, password },
  });
  expect(login.status()).toBe(200);
}
