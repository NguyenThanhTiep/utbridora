import { actor } from 'codeceptjs';
import { config } from '../codecept.conf.js';

export default function () {
  return actor({
    async openLogin() {
      await this.usePlaywrightTo('install local anonymous API fixtures', async ({ browserContext }) => {
        await browserContext.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.origin !== config.helpers.Playwright.url) {
            return route.abort('blockedbyclient');
          }
          if (!url.pathname.startsWith('/api/')) return route.continue();

          if (route.request().method() !== 'GET') {
            return route.fulfill({ status: 405, json: { error: 'SMOKE_TEST_IS_READ_ONLY' } });
          }
          switch (url.pathname) {
            case '/api/v1/auth/me':
              return route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
            case '/api/v1/auth/csrf':
              return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'codecept-fixture-csrf' } });
            case '/api/v1/auth/me/permissions':
              return route.fulfill({ json: [] });
            default:
              return route.fulfill({ status: 404, json: { error: 'RESOURCE_NOT_FOUND' } });
          }
        });
      });
      await this.amOnPage('/dang-nhap');
      await this.waitForVisible('.auth-form-login');
    },
  });
}
