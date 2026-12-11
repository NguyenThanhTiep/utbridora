import { expect, test } from '@playwright/test';
import {
  annotateTc,
  createAnonymousApi,
  createApiSession,
  loadQaAccounts,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M10 — Group Collaboration Chat & Online Meetings (V50–V54)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M10-01 & TC-M10-08: Anonymous denied /api/v1/collaboration/groups (401); Collaboration status & /trao-doi UI contract', async ({
    browser,
  }) => {
    annotateTc('TC-M10-01');
    const accounts = loadQaAccounts();

    const anon = await createAnonymousApi();
    try {
      const anonGroups = await anon.get('/api/v1/collaboration/groups');
      expect(anonGroups.status()).toBe(401);
    } finally {
      await anon.dispose();
    }

    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      const statusRes = await studentUi.page.request.get('/api/v1/collaboration/status');
      expect(statusRes.status()).toBe(200);
      const statusBody = (await statusRes.json()) as {
        enabled: boolean;
        features?: string[];
      };
      expect(typeof statusBody.enabled).toBe('boolean');
      expect(Array.isArray(statusBody.features)).toBe(true);

      // /trao-doi route must render gracefully without uncaught JS/5xx errors in both flag states
      await visitAndAssertHealthy(studentUi, '/trao-doi');

      if (statusBody.enabled) {
        expect((await studentUi.page.request.get('/api/v1/collaboration/groups')).status()).toBe(
          200
        );
        expect((await studentUi.page.request.get('/api/v1/notifications')).status()).toBe(200);
        expect(
          (await studentUi.page.request.get('/api/v1/notifications/preferences')).status()
        ).toBe(200);
      } else {
        // When app.collaboration.enabled=false, conditional endpoints return 404 (not 500)
        expect(
          (await studentUi.page.request.get('/api/v1/collaboration/groups')).status()
        ).toBe(404);
      }
    } finally {
      await studentUi.close();
    }
  });

  test('TC-M10-10..16: Online Meetings status contract & webhook signature guard', async () => {
    annotateTc('TC-M10-10', 'TC-M10-14');
    const accounts = loadQaAccounts();
    const anon = await createAnonymousApi();
    const studentUiApi = await createAnonymousApi();
    void studentUiApi;

    try {
      // Forged/unsigned LiveKit webhook without valid Authorization JWT must return 403
      const forgedWebhook = await anon.post('/api/v1/meetings/webhooks/livekit', {
        data: { event: 'room_started', room: { name: 'forged-room' } },
        headers: { Authorization: 'Bearer invalid.forged.token' },
      });
      expect(forgedWebhook.status()).toBe(403);
    } finally {
      await anon.dispose();
    }

    const student = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    try {
      const meetStatusRes = await student.request.get('/api/v1/meetings/status');
      expect(meetStatusRes.status()).toBe(200);
      const meetStatus = (await meetStatusRes.json()) as {
        enabled: boolean;
        features?: string[];
      };
      expect(typeof meetStatus.enabled).toBe('boolean');
      expect(Array.isArray(meetStatus.features)).toBe(true);
    } finally {
      await student.dispose();
    }
  });
});
