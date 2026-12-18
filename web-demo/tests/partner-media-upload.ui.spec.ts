import { expect, Page, test } from '@playwright/test';

const orgId = '00000000-0000-4000-8000-000000000101';
const userId = '00000000-0000-4000-8000-000000000201';
const profileId = '00000000-0000-4000-8000-000000000301';

const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

async function setupPartnerManageMock(page: Page, options: { rejectUploadsWith422?: boolean } = {}) {
  const uploaded: Array<{ id: string; rawMultipart: Buffer }> = [];

  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data });

    if (path === '/auth/csrf') return json({ headerName: 'X-CSRF-TOKEN', token: 'csrf-media-test' });
    if (path === '/auth/me') {
      return json({
        userId,
        email: 'rep@example.test',
        displayName: 'Đại diện doanh nghiệp',
        memberships: [],
      });
    }
    if (path === '/auth/me/permissions') {
      return json([]);
    }
    if (path === '/organization-mandates') {
      return json({
        content: [{
          id: '00000000-0000-4000-8000-000000000401',
          organizationId: orgId,
          state: 'ACTIVE',
          permissionCeiling: ['partner:profile:manage', 'partner:profile:read'],
          effective: true,
        }],
        totalPages: 1,
      });
    }
    if (path === '/onboarding/organizations') {
      return json([{ id: orgId, name: 'Công ty Thử nghiệm Logo', type: 'ENTERPRISE', status: 'VERIFIED' }]);
    }
    if (path === '/partner-references' || path.endsWith('/references')) {
      return json({
        items: [{ namespace: 'LOC', code: 'HN', label: 'Hà Nội', kind: 'LOCATION', source: 'REFERENCE' }],
        content: [{ namespace: 'LOC', code: 'HN', label: 'Hà Nội', kind: 'LOCATION', source: 'REFERENCE' }],
      });
    }
    if (path === '/files' && method === 'POST') {
      if (options.rejectUploadsWith422) {
        return json({
          errorCode: 'BUSINESS_VALIDATION',
          message: 'Server rejected media payload',
          traceId: 'trace-media-422',
        }, 422);
      }
      const id = `00000000-0000-4000-8000-00000000090${uploaded.length + 1}`;
      const rawMultipart = request.postDataBuffer() || Buffer.alloc(0);
      uploaded.push({ id, rawMultipart });
      return json({
        fileId: id,
        resource: { resourceType: 'PARTNER_PROFILE', resourceId: profileId },
        purpose: 'PARTNER_MEDIA',
        originalName: `${id}.png`,
        contentType: 'image/png',
        sizeBytes: rawMultipart.byteLength,
        sha256: 'a'.repeat(64),
        scanStatus: 'CLEAN',
        createdAt: '2026-11-30T08:00:00Z',
        deletedAt: null,
      }, 202);
    }
    if (path.startsWith('/files/') && path.endsWith('/metadata')) {
      const id = path.split('/')[2];
      return json({
        fileId: id,
        resource: { resourceType: 'PARTNER_PROFILE', resourceId: profileId },
        purpose: 'PARTNER_MEDIA',
        originalName: `${id}.png`,
        contentType: 'image/png',
        sizeBytes: tinyPng.byteLength,
        sha256: 'a'.repeat(64),
        scanStatus: 'CLEAN',
        createdAt: '2026-11-30T08:00:00Z',
        deletedAt: null,
      });
    }
    if (path.startsWith('/files/') && path.endsWith('/content')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng });
    }
    if (path.endsWith('/partner-profile/audiences') || path.endsWith('/partner-profile')) {
      return json({
        profileId,
        organizationId: orgId,
        draftVersion: 1,
        draft: {
          summary: 'Giới thiệu ngắn gọn doanh nghiệp',
          description: '',
          conditions: '',
          locationCodes: ['HN'],
          sectorRefs: [],
          periods: [],
          workItems: [],
          mentorSupport: null,
          expectedPlaces: null,
          website: null,
          contacts: [],
          acceptingConnections: true,
          logoFileId: null,
          coverFileId: null,
        },
        publishedVersion: null,
        publishedAt: null,
        releaseVersion: 1,
        organizationVersion: 1,
        releases: [],
        readiness: {
          canManageProfile: true,
          canReceiveNewConnections: false,
          fullVisible: false,
          discoveryVisible: false,
          blockers: [],
        },
      });
    }
    return json({ items: [], content: [], totalPages: 0 });
  });

  await page.goto('/partners/manage?workspace=' + orgId);
  await expect(page.getByRole('region', { name: 'Logo tùy chọn', exact: true })).toBeVisible();
  return uploaded;
}

async function generateBrowserImage(
  page: Page,
  width: number,
  height: number,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  transparentCorners = false,
): Promise<Buffer> {
  const bytes = await page.evaluate(async ({ w, h, m, alpha }) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    if (!alpha) {
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(Math.floor(w * 0.15), Math.floor(h * 0.15), Math.floor(w * 0.7), Math.floor(h * 0.7));
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!), m, 0.92));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, { w: width, h: height, m: mime, alpha: transparentCorners });
  return Buffer.from(bytes);
}

test('auto-normalizes oversized PNG, WebP, and disguised extension before upload and rejects fake SVG clearly', async ({ page }) => {
  const uploaded = await setupPartnerManageMock(page);

  // 1. Disguised SVG uploaded as logo.png fails cleanly in browser without hitting /files
  const logoRegion = page.getByRole('region', { name: 'Logo tùy chọn', exact: true });
  await logoRegion.locator('input[type="file"]').setInputFiles({
    name: 'fake-logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"></svg>'),
  });
  await expect(logoRegion.getByRole('alert')).toContainText(/SVG|không phải ảnh/i);
  expect(uploaded).toHaveLength(0);

  // 2. Oversized 2400x2400 transparent PNG logo auto-scales <= 1600px, keeps PNG magic & < 2 MiB
  const hugeTransparentLogo = await generateBrowserImage(page, 2400, 2400, 'image/png', true);
  await logoRegion.locator('input[type="file"]').setInputFiles({
    name: 'huge-brand-logo.png',
    mimeType: 'image/png',
    buffer: hugeTransparentLogo,
  });
  await expect.poll(() => uploaded.length).toBe(1);
  expect(uploaded[0].rawMultipart.byteLength).toBeLessThan(2 * 1024 * 1024);
  expect(uploaded[0].rawMultipart.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
  await expect(logoRegion).toContainText('Đã kiểm tra an toàn');
  await expect(page.locator('.partner-brand-preview'))
    .toContainText('Logo riêng đã kiểm tra an toàn');

  // 3. WebP banner uploaded cleanly to cover slot as normalized JPEG/PNG
  const coverRegion = page.getByRole('region', { name: 'Ảnh bìa tùy chọn', exact: true });
  const webpBanner = await generateBrowserImage(page, 2400, 800, 'image/webp', false);
  await coverRegion.locator('input[type="file"]').setInputFiles({
    name: 'company-cover.webp',
    mimeType: 'image/webp',
    buffer: webpBanner,
  });
  await expect.poll(() => uploaded.length).toBe(2);
  expect(uploaded[1].rawMultipart.byteLength).toBeLessThan(2 * 1024 * 1024);
  expect(uploaded[1].rawMultipart.toString('utf8')).toContain('company-cover.jpg');
  await expect(coverRegion).toContainText('Đã kiểm tra an toàn');

  // 4. Logo preview uses object-fit: contain so wide or tall free-aspect logos never crop
  const previewLogo = page.locator('.partner-brand-preview-body img.partner-logo');
  await expect(previewLogo).toBeVisible();
  expect(await previewLogo.evaluate(el => getComputedStyle(el).objectFit)).toBe('contain');
});

test('shows actionable guidance instead of generic error text when backend returns 422 BUSINESS_VALIDATION', async ({ page }) => {
  await setupPartnerManageMock(page, { rejectUploadsWith422: true });
  const logoRegion = page.getByRole('region', { name: 'Logo tùy chọn', exact: true });
  await logoRegion.locator('input[type="file"]').setInputFiles({
    name: 'small-logo.png',
    mimeType: 'image/png',
    buffer: tinyPng,
  });
  await expect(logoRegion.getByRole('alert')).toContainText('Định dạng, kích thước ảnh hoặc nội dung tệp chưa đạt chuẩn máy chủ');
  await expect(logoRegion.getByRole('alert')).not.toContainText('Không thể xử lý yêu cầu. Vui lòng thử lại sau.');
});
