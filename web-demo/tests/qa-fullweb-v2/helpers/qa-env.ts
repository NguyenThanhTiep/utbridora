import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export interface QaAccounts {
  baseURL: string;
  adminEmail: string;
  adminPassword: string;
  schoolEmail: string;
  enterpriseEmail: string;
  studentEmail: string;
  pendingRepEmail: string;
  demoPassword: string;
}

export interface AuthMeMembership {
  organizationId: string;
  organizationName?: string;
  organizationType?: string;
  role?: string;
}

export interface AuthMePayload {
  userId: string;
  email: string;
  memberships?: AuthMeMembership[];
  [key: string]: unknown;
}

export interface ApiSession {
  request: APIRequestContext;
  csrfHeader: string;
  csrfToken: string;
  me: AuthMePayload;
  primaryOrgId: string;
  refreshCsrf: () => Promise<{ headerName: string; token: string }>;
  dispose: () => Promise<void>;
}

export interface RuntimeMonitor {
  pageErrors: string[];
  server5xx: string[];
  clear: () => void;
  assertHealthy: (contextLabel: string, allowed5xxSubstrings?: string[]) => void;
}

export interface UiSession {
  context: BrowserContext;
  page: Page;
  monitor: RuntimeMonitor;
  me: AuthMePayload;
  primaryOrgId: string;
  close: () => Promise<void>;
}

/**
 * Prevents live QA specs from executing inside CorePlatformIT / mock Vite runs.
 * Automatically enabled by `playwright.qa-fullweb.config.ts` (`npm run test:qa-fullweb`).
 */
export function requireLiveQaSuite(): void {
  test.skip(
    process.env.QA_FULLWEB_LIVE !== 'true',
    'Live Full-Web QA v2 suite requires QA_FULLWEB_LIVE=true (run `npm run test:qa-fullweb`)'
  );
}

function parseLoginPrivateFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const map: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      if (key && val) {
        map[key] = val;
      }
    }
  }
  return map;
}

let cachedAccounts: QaAccounts | null = null;

/**
 * Loads QA accounts from environment variables or local `.local-data` private file.
 * Never hardcodes passwords or tokens in source code.
 */
export function loadQaAccounts(): QaAccounts {
  if (cachedAccounts) {
    return cachedAccounts;
  }
  const baseURL = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
  const defaultLoginFile = path.resolve(
    process.cwd(),
    '..',
    '.local-data',
    'utbridora-partner-docker-20261130',
    'LOGIN.private.txt'
  );
  const loginFile = process.env.QA_LOGIN_FILE || defaultLoginFile;
  const parsed = parseLoginPrivateFile(loginFile);

  const adminEmail = process.env.QA_ADMIN_EMAIL || parsed['Admin'] || '';
  const adminPassword = process.env.QA_ADMIN_PASSWORD || parsed['Admin password'] || '';
  const schoolEmail =
    process.env.QA_SCHOOL_EMAIL || parsed['Verified school representative'] || '';
  const enterpriseEmail =
    process.env.QA_ENTERPRISE_EMAIL || parsed['Verified enterprise representative'] || '';
  const studentEmail = process.env.QA_STUDENT_EMAIL || parsed['Discovery student'] || '';
  const pendingRepEmail =
    process.env.QA_PENDING_REP_EMAIL || parsed['Pending representative'] || '';
  const demoPassword =
    process.env.QA_DEMO_PASSWORD || parsed['Password for dataset accounts'] || '';

  if (!adminEmail || !adminPassword || !schoolEmail || !enterpriseEmail || !studentEmail || !demoPassword) {
    throw new Error(
      `Missing QA credentials. Provide QA_* env vars or ensure ${loginFile} exists locally.`
    );
  }

  cachedAccounts = {
    baseURL,
    adminEmail,
    adminPassword,
    schoolEmail,
    enterpriseEmail,
    studentEmail,
    pendingRepEmail,
    demoPassword,
  };
  return cachedAccounts;
}

export async function createAnonymousApi(): Promise<APIRequestContext> {
  const { baseURL } = loadQaAccounts();
  return playwrightRequest.newContext({ baseURL });
}

export async function createApiSession(email: string, password: string): Promise<ApiSession> {
  const { baseURL } = loadQaAccounts();
  const req = await playwrightRequest.newContext({ baseURL });

  const csrfRes = await req.get('/api/v1/auth/csrf');
  expect(csrfRes.status(), 'GET /api/v1/auth/csrf before login').toBe(200);
  const csrfJson = (await csrfRes.json()) as { headerName: string; token: string };

  const loginRes = await req.post('/api/v1/auth/login', {
    data: { email, password },
    headers: { [csrfJson.headerName]: csrfJson.token },
  });
  expect(loginRes.status(), `POST /api/v1/auth/login for ${email}`).toBe(200);

  const refreshCsrf = async () => {
    const r = await req.get('/api/v1/auth/csrf');
    expect(r.status()).toBe(200);
    return (await r.json()) as { headerName: string; token: string };
  };

  const postLoginCsrf = await refreshCsrf();
  const meRes = await req.get('/api/v1/auth/me');
  expect(meRes.status(), `GET /api/v1/auth/me for ${email}`).toBe(200);
  const me = (await meRes.json()) as AuthMePayload;
  const primaryOrgId = me.memberships?.[0]?.organizationId || '';

  return {
    request: req,
    csrfHeader: postLoginCsrf.headerName,
    csrfToken: postLoginCsrf.token,
    me,
    primaryOrgId,
    refreshCsrf,
    dispose: async () => {
      await req.dispose();
    },
  };
}

export function attachRuntimeMonitor(page: Page): RuntimeMonitor {
  const pageErrors: string[] = [];
  const server5xx: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  page.on('response', (res) => {
    const status = res.status();
    if (status >= 500) {
      server5xx.push(`${status} ${res.request().method()} ${res.url()}`);
    }
  });

  return {
    pageErrors,
    server5xx,
    clear: () => {
      pageErrors.length = 0;
      server5xx.length = 0;
    },
    assertHealthy: (contextLabel: string, allowed5xxSubstrings: string[] = []) => {
      const unexpected5xx = server5xx.filter(
        (entry) => !allowed5xxSubstrings.some((allow) => entry.includes(allow))
      );
      expect(pageErrors, `Uncaught JS pageerror on ${contextLabel}`).toEqual([]);
      expect(unexpected5xx, `Unexpected HTTP 5xx on ${contextLabel}`).toEqual([]);
    },
  };
}

export async function uiLogin(
  browser: Browser,
  email: string,
  password: string
): Promise<UiSession> {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const monitor = attachRuntimeMonitor(page);

  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);

  const loginResponsePromise = page.waitForResponse(
    (r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const loginRes = await loginResponsePromise;
  expect(loginRes.status(), `Browser login status for ${email}`).toBe(200);

  let me: AuthMePayload = { userId: '', email };
  await expect
    .poll(async () => {
      const meRes = await page.request.get('/api/v1/auth/me');
      if (meRes.status() === 200) {
        me = (await meRes.json()) as AuthMePayload;
      }
      return meRes.status();
    })
    .toBe(200);

  return {
    context,
    page,
    monitor,
    me,
    primaryOrgId: me.memberships?.[0]?.organizationId || '',
    close: async () => {
      await context.close();
    },
  };
}

export async function visitAndAssertHealthy(
  session: UiSession,
  routePath: string,
  allowed5xxSubstrings: string[] = []
): Promise<void> {
  session.monitor.clear();
  const response = await session.page.goto(routePath, { waitUntil: 'domcontentloaded' });
  expect(response?.status() ?? 200, `Document HTTP status for ${routePath}`).toBeLessThan(500);
  await expect(session.page.locator('body')).toBeVisible();
  await session.page.waitForTimeout(350);
  session.monitor.assertHealthy(routePath, allowed5xxSubstrings);
}

export async function maybeSaveEvidenceScreenshot(page: Page, name: string): Promise<void> {
  if (process.env.QA_CAPTURE_EVIDENCE !== 'true') {
    return;
  }
  const evidenceDir = path.resolve(
    process.cwd(),
    '..',
    'docs',
    'testing',
    'qa04-week5',
    'evidence'
  );
  fs.mkdirSync(evidenceDir, { recursive: true });
  await page.screenshot({
    path: path.join(evidenceDir, `${name}.png`),
    animations: 'disabled',
  });
}

/**
 * Recursively checks that a JSON payload contains zero student PII keys.
 */
export function assertZeroPiiKeys(payload: unknown, pathLabel = 'root'): void {
  const forbiddenKeys = new Set([
    'studentid',
    'studentuserid',
    'userid',
    'email',
    'fullname',
    'displayname',
    'mssv',
    'studentcode',
    'phone',
    'phonenumber',
    'nationalid',
  ]);
  if (Array.isArray(payload)) {
    payload.forEach((item, i) => assertZeroPiiKeys(item, `${pathLabel}[${i}]`));
    return;
  }
  if (payload && typeof payload === 'object') {
    for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
      expect(
        forbiddenKeys.has(k.toLowerCase()),
        `Forbidden PII key "${k}" exposed at ${pathLabel}.${k}`
      ).toBe(false);
      assertZeroPiiKeys(v, `${pathLabel}.${k}`);
    }
  }
}

const ATOMIC_TC_RE = /^TC-M(0[1-9]|1[0-2])-\d{2}$/;

/**
 * Attaches atomic TC-Mxx-yy annotations to the running Playwright test so
 * `scripts/qa/build_qa04_matrix.py` can derive the 266-TC matrix directly from JSON results.
 * Never allows range strings such as "TC-M01-01..04".
 */
export function annotateTc(...tcIds: string[]): void {
  const info = test.info();
  for (const id of tcIds) {
    if (!ATOMIC_TC_RE.test(id)) {
      throw new Error(`Invalid atomic TC ID "${id}". Must match TC-Mxx-yy without ranges.`);
    }
    info.annotations.push({ type: 'tc', description: id });
  }
}
