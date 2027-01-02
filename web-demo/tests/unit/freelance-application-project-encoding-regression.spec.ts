import { expect, test } from '@playwright/test';
import { findAccessibleApplication } from '../../src/modules/freelance/freelance-links';

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test.describe('UCCT-436: findAccessibleApplication project.id percent-encoding', () => {
  test('encodes reserved URL characters in project.id before calling /projects/:id/applications', async () => {
    const seenUrls: string[] = [];
    const restore = mockFetch((url) => {
      seenUrls.push(url);
      if (url.includes('/me/applications')) {
        return new Response(JSON.stringify({ content: [], nextCursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/me/projects')) {
        return new Response(JSON.stringify({
          content: [{ id: 'proj/1?evil=1#frag' }, { id: 'proj-valid-2' }],
          nextCursor: null,
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('proj%2F1%3Fevil%3D1%23frag')) {
        return new Response(JSON.stringify({ content: [], nextCursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ content: [{ id: 'app-target' }], nextCursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      const found = await findAccessibleApplication('app-target', () => true);
      expect(found?.id).toBe('app-target');
      expect(seenUrls).toContain('/api/v1/freelance/projects/proj%2F1%3Fevil%3D1%23frag/applications');
      expect(seenUrls).toContain('/api/v1/freelance/projects/proj-valid-2/applications');
    } finally {
      restore();
    }
  });

  test('returns own application directly without querying project lists as control', async () => {
    const seenUrls: string[] = [];
    const restore = mockFetch((url) => {
      seenUrls.push(url);
      return new Response(JSON.stringify({ content: [{ id: 'own-app-1' }], nextCursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      const found = await findAccessibleApplication('own-app-1', () => true);
      expect(found?.id).toBe('own-app-1');
      expect(seenUrls).toEqual(['/api/v1/freelance/me/applications']);
    } finally {
      restore();
    }
  });
});
