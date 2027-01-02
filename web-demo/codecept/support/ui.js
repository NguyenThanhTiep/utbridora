import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { config } from '../../codecept.conf.js';

export { expect };
export const email = 'tester@example.test';
export const password = 'Test-Password-2026';
export const token = 'v'.repeat(43);
export const viewer = { userId: 'test-user', email, displayName: 'Người kiểm thử', memberships: [] };
export const endpoints = {
  login: '/auth/login', forgot: '/auth/password/forgot', reset: '/auth/password/reset',
  activate: '/auth/invitations/accept', register: '/onboarding/registrations', verify: '/onboarding/email-verifications/accept',
};

/** Every API is fulfilled in the browser; writes require an explicit fixture per scenario. */
export async function ui(I, options, check) {
  await I.usePlaywrightTo('check the functional UI with isolated API fixtures', async ({ page, browserContext }) => {
    let signedIn = options.signedIn ?? false;
    const routes = new Map(), requests = [], unexpectedWrites = [], external = [], releases = [];
    const api = {
      respond(path, reply = { status: 204 }) { routes.set(path, reply); },
      calls(path) { return requests.filter(r => r.path === path && r.method === 'POST'); },
      hold(path, reply = { status: 204 }) {
        let release; const wait = new Promise(resolve => { release = resolve; });
        releases.push(release); routes.set(path, { ...reply, wait }); return release;
      },
      expectBody(path, body) {
        assert.equal(this.calls(path).length, 1, `one POST to ${path}`);
        assert.deepEqual(this.calls(path)[0].body, body);
        assert.equal(this.calls(path)[0].headers['x-csrf-token'], 'functional-fixture-csrf');
      },
      set signedIn(value) { signedIn = value; },
    };
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await browserContext.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== config.helpers.Playwright.url) {
        external.push(url.origin); return route.abort('blockedbyclient');
      }
      if (!url.pathname.startsWith('/api/')) return route.continue();
      const path = url.pathname.replace('/api/v1', ''), method = request.method();
      const body = request.postData() ? request.postDataJSON() : undefined;
      requests.push({ path, method, body, headers: request.headers() });
      let reply = routes.get(path);
      if (typeof reply === 'function') reply = reply({ path, method, body, api });
      if (reply) {
        if (reply.wait) await reply.wait;
        return route.fulfill({ status: reply.status ?? 200, ...(reply.status === 204 ? {} : { json: reply.json ?? {} }), headers: reply.headers });
      }
      if (path === '/auth/activity' && ['GET', 'POST'].includes(method)) {
        return route.fulfill({ json: { idleTimeoutSeconds: 1800, lastActivityAt: new Date().toISOString() } });
      }
      if (method !== 'GET') {
        unexpectedWrites.push(`${method} ${path}`); return route.fulfill({ status: 405, json: { error: 'UNEXPECTED_TEST_WRITE' } });
      }
      if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'functional-fixture-csrf' } });
      if (path === '/auth/me') return signedIn ? route.fulfill({ json: viewer }) : route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
      if (path === '/auth/me/permissions') return route.fulfill({ json: [] });
      // Empty personal-workspace read models. No organization or administrative authority is invented.
      if (path === '/onboarding/status') return route.fulfill({ json: { emailVerified: false, hasActiveApplication: false } });
      return route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 } });
    });
    try {
      await options.setup?.(api);
      await page.goto(new URL(options.path ?? '/dang-nhap', config.helpers.Playwright.url).href);
      await expect(page.locator('.auth-form, .org-form, .workspace, main h1, .auth-title').first()).toBeVisible();
      await check({ page, api, context: browserContext });
      assert.deepEqual(unexpectedWrites, [], 'every API mutation needs an explicit mock');
      assert.deepEqual(external, [], 'requests must stay inside the owned local fixture server');
    } finally { releases.forEach(release => release()); }
  });
}
export const field = (page, name) => page.getByLabel(name, { exact: true });
export const authSubmit = page => page.locator('.auth-submit');
export const orgSubmit = page => page.locator('.org-registration-submit');
export async function fillLogin(page) {
  await field(page, 'Email').fill(email); await field(page, 'Mật khẩu').fill(password);
}
export async function fillToken(page, value = password, activate = false) {
  if (activate) await field(page, 'Họ và tên').fill('Người kiểm thử');
  await field(page, 'Mật khẩu mới').fill(value); await field(page, 'Xác nhận mật khẩu').fill(value);
}
export async function fillVerification(page, value = password) {
  await field(page, 'Họ tên').fill('Người kiểm thử'); await field(page, 'Mật khẩu').fill(value);
  await field(page, 'Xác nhận mật khẩu').fill(value);
}
export async function expectNoPost(api, path) { assert.equal(api.calls(path).length, 0); }
export async function expectPrivateToken(page) {
  expect(page.url()).not.toContain(token);
  const values = await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)]);
  expect(values.some(value => value.includes(token))).toBe(false);
}
export async function clickLogout(page) {
  await page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
}
