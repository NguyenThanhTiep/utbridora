import { test, expect } from '@playwright/test';
import { loadWorkspaceLogo } from '../../src/modules/cooperation/portal/workspaceLogo';
import { childDestinations, groupTitles, placements } from '../../src/navigation/placements';

test.describe('workspaceLogo loader and navigation placements catalog invariants', () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;

  test.afterEach(() => {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
  });

  test('loadWorkspaceLogo encodes orgId, sends workspace header, and accepts PNG/JPEG/WEBP blobs', async () => {
    const seenUrls: string[] = [];
    const seenOrgHeaders: Array<string | null> = [];
    let createdCount = 0;

    URL.createObjectURL = (() => {
      createdCount += 1;
      return `blob:mock-${createdCount}`;
    }) as typeof URL.createObjectURL;

    for (const mime of ['image/png', 'image/jpeg', 'image/webp']) {
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        seenUrls.push(String(input));
        seenOrgHeaders.push(new Headers(init?.headers).get('X-Organization-Id'));
        return new Response(new Blob(['img'], { type: mime }), {
          status: 200,
          headers: { 'content-type': mime },
        });
      }) as typeof fetch;

      const controller = new AbortController();
      const url = await loadWorkspaceLogo('org/1?x=2', controller.signal);
      expect(url).toMatch(/^blob:mock-\d+$/);
    }

    expect(seenUrls).toEqual([
      '/api/v1/partner-media/workspace/org%2F1%3Fx%3D2/logo',
      '/api/v1/partner-media/workspace/org%2F1%3Fx%3D2/logo',
      '/api/v1/partner-media/workspace/org%2F1%3Fx%3D2/logo',
    ]);
    expect(seenOrgHeaders).toEqual(['org/1?x=2', 'org/1?x=2', 'org/1?x=2']);
  });

  test('loadWorkspaceLogo returns empty string for non-raster MIME types like SVG or PDF', async () => {
    let createCalled = false;
    URL.createObjectURL = (() => {
      createCalled = true;
      return 'blob:should-not-create';
    }) as typeof URL.createObjectURL;

    for (const badMime of ['image/svg+xml', 'application/pdf', 'text/html']) {
      globalThis.fetch = (async () =>
        new Response(new Blob(['x'], { type: badMime }), {
          status: 200,
          headers: { 'content-type': badMime },
        })) as typeof fetch;

      const controller = new AbortController();
      const url = await loadWorkspaceLogo('org-1', controller.signal);
      expect(url).toBe('');
    }
    expect(createCalled).toBe(false);
  });

  test('placements entries map to valid groupTitles and non-empty audience sets', () => {
    const entries = Object.entries(placements);
    expect(entries.length).toBeGreaterThanOrEqual(40);
    for (const [screenId, placement] of entries) {
      expect(groupTitles[placement.group], `missing groupTitle for ${screenId}`).toBeTruthy();
      expect(placement.audiences.length, `empty audiences for ${screenId}`).toBeGreaterThan(0);
    }
    expect(placements.school.surface).toBe('container');
    expect(placements.demands.surface).toBe('container');
    expect(placements.internship.surface).toBe('container');
  });

  test('childDestinations carry valid unique ids, leading-slash hrefs, and known parent screens', () => {
    const ids = new Set<string>();
    for (const child of childDestinations) {
      expect(ids.has(child.id), `duplicate child id ${child.id}`).toBe(false);
      ids.add(child.id);
      expect(child.href.startsWith('/')).toBe(true);
      expect(placements[child.screen]).toBeDefined();
      expect(child.placement.audiences.length).toBeGreaterThan(0);
    }
    expect(childDestinations.some((c) => c.id === 'school:overview')).toBe(true);
    expect(childDestinations.some((c) => c.id === 'enterprise:demands')).toBe(true);
    expect(childDestinations.some((c) => c.id === 'internship:overview')).toBe(true);
  });
});
